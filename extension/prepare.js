const OPEN = Date.parse('2026-12-14T15:00:00+09:00');
const END = Date.parse('2026-12-25T21:00:00+09:00');
const URL_BOOK = 'https://booking.naver.com/booking/12/bizes/1595334';
const el = id => document.getElementById(id);
const form = el('form');
let armed = false;
let tabKey;
for (let day = 18; day <= 25; day++) {
  const week = '금토일월화수목금'[day - 18];
  el('day').add(new Option('12월 ' + day + '일 (' + week + ')', day));
}
for (let i = 0; i < 22; i++) {
  const time = Math.floor((630 + i * 30) / 60) + ':' + (i % 2 ? '00' : '30');
  el('slot').add(new Option((i + 1) + '회 · ' + time, time));
}
function controls() {
  el('choices').disabled = armed;
  el('arm').disabled = armed || Date.now() >= END;
  el('demo').disabled = armed;
  el('cancel').hidden = !armed;
}
function tick() {
  const now = Date.now();
  const diff = Math.max(0, Math.ceil((OPEN - now) / 1000));
  const digits = n => String(n).padStart(2, '0');
  const timer = [Math.floor(diff / 3600), Math.floor(diff / 60) % 60, diff % 60].map(digits).join(':');
  el('clock').textContent = now >= END ? '입장 기간 종료' : diff ? '오픈까지 ' + timer : '오픈 시각이 지났습니다.';
  el('arm').textContent = diff ? '오픈 대기 시작' : '공식 예약 페이지 열기';
  if (armed && now >= OPEN && now < END) {
    armed = false;
    location.replace(URL_BOOK);
  }
  if (now >= END) { armed = false; controls(); }
}
async function init() {
  tabKey = 'visit-' + (await chrome.tabs.getCurrent()).id;
  const {preferred} = await chrome.storage.local.get('preferred');
  if (preferred) { el('day').value = preferred.day; el('slot').value = preferred.time; }
  const saved = (await chrome.storage.session.get(tabKey))[tabKey];
  if (saved) {
    el('day').value = saved.day; el('slot').value = saved.time;
    armed = !saved.demo;
    if (armed) el('status').textContent = '대기 중입니다. 이 탭을 열어 두세요.';
  }
  controls(); tick(); setInterval(tick, 120);
}
async function start(demo) {
  if (!tabKey || armed || !form.reportValidity()) return;
  const visit = {day: el('day').value, time: el('slot').value, demo};
  if (!demo && Date.now() >= Date.parse('2026-12-' + visit.day + 'T' + visit.time + ':00+09:00')) {
    el('status').textContent = '이미 지난 회차입니다. 다른 일정을 선택하세요.'; return;
  }
  await chrome.storage.local.set({preferred: visit});
  await chrome.storage.session.set({[tabKey]: visit});
  if (demo) { location.href = 'practice.html'; return; }
  armed = true; controls(); el('status').textContent = '대기 중입니다. 이 탭을 열어 두세요.'; tick();
}
form.onsubmit = e => { e.preventDefault(); start(false); };
el('demo').onclick = () => start(true);
el('cancel').onclick = async () => {
  armed = false; controls(); await chrome.storage.session.remove(tabKey); el('status').textContent = '대기를 해제했습니다.';
};
init();
