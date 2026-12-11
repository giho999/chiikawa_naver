// HTTP Date is whole seconds. For each fresh response, bound the server offset by
// the full request/response interval, then intersect consistent sample intervals.
async function measureBookingClock(url) {
  const samples = [];
  let low = -Infinity, high = Infinity;
  try {
    for (let i = 0; i < 3; i++) {
      if (i) await new Promise(resolve => setTimeout(resolve, 1150));
      const start = Date.now();
      const monotonic = performance.now();
      const response = await fetch(url, {method: 'HEAD', cache: 'no-store', credentials: 'omit',
        redirect: 'error', signal: AbortSignal.timeout(2200)});
      const end = Date.now();
      const rtt = Math.round(performance.now() - monotonic);
      const server = Date.parse(response.headers.get('Date') || '');
      if (!response.ok || !Number.isFinite(server) || Number(response.headers.get('Age')) > 0 ||
          Math.abs(end - start - rtt) > 100) break;
      samples.push({date: new Date(server).toISOString(), rttMs: rtt});
      low = Math.max(low, server - end);
      high = Math.min(high, server + 1000 - start);
    }
  } catch { /* A missing Date header or a network failure leaves the local clock available. */ }
  if (samples.length < 2 || low > high)
    return {source: 'device', offset: 0, samples, measuredAt: Date.now()};
  return {source: 'naver-http-date', offset: Math.round((low + high) / 2),
    uncertaintyMs: Math.ceil((high - low) / 2), samples, measuredAt: Date.now()};
}
function clockDescription(clock) {
  if (clock?.source !== 'naver-http-date') return '기기 시각 기준';
  return '네이버 응답 시각 기준 · 측정 범위 ±' + clock.uncertaintyMs + 'ms';
}
