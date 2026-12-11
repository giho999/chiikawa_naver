(async () => {
  const run = await chrome.runtime.sendMessage({type: 'read'});
  if (!run?.demo) return;
  const stage = document.querySelector('#stage');
  const entry = document.querySelector('#entry');
  const makeButton = (parent, text) => {
    const el = document.createElement('button');
    el.textContent = text;
    parent.append(el);
    return el;
  };
  function receipt(day, time) {
    stage.innerHTML = '<h2>예약 확인중</h2><p></p>';
    stage.querySelector('p').textContent = '치이카와샵 용산점 · 12월 ' + day + '일 ' + time + ' · 1매';
    setTimeout(() => {
      stage.querySelector('h2').textContent = '예약이 확정되었습니다';
    }, 700);
  }
  function review(day, time) {
    stage.innerHTML = '<h2>예약 내용 확인</h2><p></p>';
    stage.querySelector('p').textContent = '치이카와샵 용산점 · 12월 ' + day + '일 ' + time + ' · 1매';
    makeButton(stage, '예약하기').onclick = () => receipt(day, time);
  }
  function calendar() {
    stage.innerHTML =
        '<h2>2026년 12월</h2><div class="actions" id="days"></div><h3>입장 회차</h3><div class="actions" id="slots"></div>';
    const days = stage.querySelector('#days'), slots = stage.querySelector('#slots');
    for (let day = 18; day <= 25; day++) {
      const date = makeButton(days, String(day));
      date.setAttribute('aria-label', '2026년 12월 ' + day + '일');
      date.onclick = () => {
        for (const el of days.children) el.setAttribute('aria-pressed', String(el === date));
        slots.replaceChildren();
        for (const time of ['10:30', '11:00', '11:30']) {
          const slot = makeButton(slots, time);
          slot.disabled = day === 18 && time === '10:30';
          slot.onclick = () => review(day, time);
        }
      };
    }
  }
  entry.onclick = () => {
    stage.textContent = '나의 대기 순서 1';
    setTimeout(calendar, 600);
  };
  assistVisit(run);
  setTimeout(() => {
    entry.disabled = false;
  }, 400);
})();
