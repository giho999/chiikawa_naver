const BOOK = 'https://booking.naver.com/booking/12/bizes/1595334';
const START = Date.parse('2026-12-14T14:59:55+09:00');
const END = Date.parse('2026-12-25T21:00:00+09:00');
const el = id => document.getElementById(id);
const send = msg => chrome.runtime.sendMessage(msg);
let armed = false, moving = false, busy = true, receipt;
function tick() {
  const remaining = Math.max(0, Math.ceil((START - Date.now()) / 1000));
  el('clock').textContent = remaining ? '첫 확인까지 ' +
          [Math.floor(remaining / 3600), Math.floor(remaining / 60) % 60, remaining % 60]
              .map(n => String(n).padStart(2, '0'))
              .join(':') :
                                        '첫 확인 시각이 지났습니다.';
  el('arm').disabled = armed || busy || !!receipt || Date.now() >= END;
  el('demo').disabled = busy || armed;
  el('cancel').hidden = !armed;
  if (armed && !moving && !remaining && Date.now() < END) {
    moving = true;
    location.replace(BOOK);
  }
}
async function begin(demo) {
  if (busy || armed) return;
  busy = true;
  tick();
  try {
    const run = await send({type: 'begin', demo});
    if (!run || run.error) {
      el('status').textContent = run?.error || '실행 상태를 확인하지 못했습니다.';
      return;
    }
    if (demo) {
      location.href = 'practice.html';
      return;
    }
    armed = true;
    el('status').textContent = '대기 중입니다. 컴퓨터의 절전을 해제하고 탭을 유지하세요.';
  } finally {
    busy = false;
    tick();
  }
}
el('arm').onclick = () => begin(false);
el('demo').onclick = () => begin(true);
el('cancel').onclick = async () => {
  armed = false;
  busy = true;
  tick();
  await send({type: 'stop'});
  busy = false;
  el('status').textContent = '대기를 해제했습니다.';
  tick();
};
(async () => {
  receipt = await send({type: 'status'});
  if (receipt)
    el('status').textContent = '12월 ' + receipt.day + '일 ' + receipt.time +
        (receipt.confirmed ? ' 예약 확정 기록이 있습니다.' :
                             ' 제출 기록이 있습니다. 네이버 내 예약을 확인하세요.');
  const saved = await send({type: 'read'});
  armed = saved?.phase === 'entry' && !receipt;
  busy = false;
  tick();
  setInterval(tick, 120);
})();
