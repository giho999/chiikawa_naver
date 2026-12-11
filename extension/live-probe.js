// Opt-in integration test on one public item. Only month navigation and the target
// day are clickable here; the booking flow and its submission handler are never armed.
(async () => {
  const send = msg => chrome.runtime.sendMessage(msg);
  let run = await send({type:'probe-read'});
  if (!run || location.origin + location.pathname !== run.url) return;
  const [year, month, day] = run.targetDate.split('-').map(Number);
  const ui = panel(run, '실제 오픈 시험 · A101');
  const loadedAt = Date.now();
  let timer, busy = false, stopped = false, monthAdvanced = false, observed = false;
  const now = () => Date.now() + run.clock.offset;
  const syncInfo = () => run.clock.source === 'naver-http-date' ? '네이버 응답 시각' : '기기 시각';
  async function record(kind, details = {}, patch = {}) {
    const event = {kind, localMs:Date.now(), estimatedServerMs:now(), ...details};
    const updated = await send({type:'probe-write', patch, event});
    if (!updated) { stopped=true;clearInterval(timer);return false; }
    run = updated;
    return true;
  }
  async function finish(kind, message) {
    stopped = true; clearInterval(timer);
    await record(kind, {}, {done:true});
    ui.show(message);
  }
  ui.close.onclick = () => finish('stopped','시험을 중지했습니다.');
  function targetControl() {
    const title = [...document.querySelectorAll('[class*="MonthCalendar__calendar_title__"]')].filter(visible);
    if (title.length !== 1) return null;
    const monthLabel = label(title[0]).match(/^(\d{4})\s*\.\s*(\d{1,2})$/);
    if (!monthLabel) return null;
    const delta = (year-Number(monthLabel[1]))*12 + month-Number(monthLabel[2]);
    if (delta === 1 && !monthAdvanced) {
      const next = buttonNamed(controls(), /^다음달$/);
      if (next) {monthAdvanced = true; next.click();}
    }
    if (delta !== 0) return null;
    const buttons = [...document.querySelectorAll('table button')].filter(visible);
    return unique(buttons.filter(el => Number(label(el).split(/\D/)[0]) === day));
  }
  async function refresh(reason) {
    if (await record('reload', {reason}, {lastReload:now()})) {
      stopped = true; clearInterval(timer); location.reload();
    }
  }
  async function step() {
    if (stopped || busy) return;
    busy = true;
    try {
      const t = now(), diff = t - run.midnight;
      if (diff > 65000) {
        await finish('timed-out','관찰 시간이 끝났습니다. 날짜 선택 성공은 확인되지 않았습니다.');return;
      }
      if (diff < -45000 && observed) return;
      const page = document.body?.innerText || '';
      if (queueText.test(page) || holdText.test(page) || performance.getEntriesByType('navigation')[0]?.responseStatus >= 400) {
        await finish('held','대기·인증·접속 제한 또는 오류 화면을 감지해 새로고침을 중지했습니다.');return;
      }
      if (!run.syncedNearOpening && diff >= -45000 && diff < -15000) {
        run = await send({type:'probe-sync'});
        if (!run) { stopped=true; clearInterval(timer);return; }
        await record('clock-refreshed', {source:run.clock.source,offset:run.clock.offset,uncertaintyMs:run.clock.uncertaintyMs});
        return;
      }
      const target = targetControl();
      if (target) {
        const enabled = !blocked(target);
        if (!observed) {
          observed = true;
          const patch = (diff < 0 && run.baseline === null) ? {baseline:enabled} : {};
          await record('observed', {label:label(target),enabled}, patch);
          ui.show(run.targetDate + ' · ' + (enabled?'선택 가능':'선택 불가') + ' · '+syncInfo()+' 기준 자정 대기');
        }
        if (diff >= 0 && run.baseline === false && enabled && !run.clicked) {
          if (await record('became-available', {label:label(target)}, {clicked:true}) &&
              target.isConnected && !blocked(target)) target.click();
          return;
        }
        if (run.clicked && selected(target)) {
          await finish('selected',run.targetDate+' 신규 날짜 선택 확인 · 실측 종료');return;
        }
      }
      if (run.clicked || diff < -5000) return;
      if (!page.includes('옳은휴식하루') || document.readyState !== 'complete') return;
      if (!run.lastReload) { await refresh('five-seconds-before');return; }
      const earliest = nextOpeningReload(run.lastReload,run.midnight,diff < 20000 ? 2500 : 10000);
      if (t >= earliest && (observed || diff < 0 || Date.now()-loadedAt>3500)) await refresh(diff >= 0?'at-or-after-open':'before-open');
    } catch { await finish('interrupted','시험이 중단됐습니다. 현재 화면을 확인해 주세요.'); }
    finally { busy = false; }
  }
  await record('loaded', {source:run.clock.source,offset:run.clock.offset});
  ui.show('실제 예약 달력을 확인 중입니다.');
  timer = setInterval(step,125);step();
})();
