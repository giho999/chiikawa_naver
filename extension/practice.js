async function practice() {
  const visit = await chrome.runtime.sendMessage('visit');
  if (!visit?.demo) return;
  for (let d = 18; d <= 25; d++) {
    const b = document.createElement('button');
    b.textContent = d;
    b.setAttribute('aria-label', '2026년 12월 ' + d + '일');
    b.onclick = () => {
      for (const other of b.parentElement.children) other.setAttribute('aria-pressed', String(other === b));
      const times = document.querySelector('#times');
      times.replaceChildren();
      for (let m = 630; m <= 1260; m += 30) {
        const time = Math.floor(m/60) + ':' + String(m%60).padStart(2,'0');
        const slot = document.createElement('button');
        slot.textContent = time;
        slot.onclick = () => { document.querySelector('#result').textContent = '연습 결과 · 12월 ' + d + '일 ' + time + ' 선택'; };
        times.append(slot);
      }
    };
    document.querySelector('#days').append(b);
  }
  assistVisit(visit, true);
}
practice();
