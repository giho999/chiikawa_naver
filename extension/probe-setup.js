const probeURL = 'https://booking.naver.com/booking/6/bizes/229366/items/3033474';
document.getElementById('start').onclick = async () => {
  document.getElementById('start').disabled = true;
  document.getElementById('status').textContent = '네이버 예약 응답의 Date 시각 측정 중';
  const clock = await measureBookingClock(probeURL);
  const now = Date.now() + clock.offset;
  const kst = 9*3600000, oneDay = 86400000;
  const midnight = Math.floor((now + kst) / oneDay + 1)*oneDay - kst;
  const targetDate = new Date(midnight + 30*oneDay + kst).toISOString().slice(0,10);
  const {id} = await chrome.tabs.getCurrent();
  const run = {owner:id, url:probeURL, midnight, targetDate, clock, events:[], baseline:null, done:false};
  await chrome.storage.session.set({openingProbe:run});
  location.replace(probeURL);
};
