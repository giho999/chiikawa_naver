(() => {
  const el = id => document.getElementById(id);
  const stage = el('stage');
  const inExtension = location.protocol === 'chrome-extension:';
  let offlineRun;

  // The file version keeps only this rehearsal's state in memory.
  async function send(msg) {
    let reply;
    if (inExtension) {
      reply = await chrome.runtime.sendMessage(msg);
    } else if (msg.type === 'begin') {
      offlineRun = {phase: 'entry', revision: 0, demo: true};
      reply = offlineRun;
    } else if (msg.type === 'update' && offlineRun?.revision === msg.revision) {
      offlineRun = {...offlineRun, ...msg.patch, revision: offlineRun.revision + 1};
      reply = offlineRun;
    } else if (msg.type === 'stop') {
      offlineRun = null;
      reply = true;
    }
    if (msg.type === 'update' && reply?.phase === 'confirmed') {
      el('result').textContent = '연습 결과 · 12월 ' + reply.day + '일 ' + reply.time + ' 입장 1매 확정';
      log('예약 내역의 날짜와 시간, 확정 표시 확인');
    }
    return reply;
  }
  function log(text) {
    const entry = document.createElement('li');
    entry.textContent = text;
    el('events').append(entry);
  }
  function button(parent, text) {
    const b = document.createElement('button');
    b.textContent = text;
    parent.append(b);
    return b;
  }
  function receipt(day, time) {
    log('모의 예약 1매 제출');
    stage.innerHTML = '<h2>예약 확인중</h2><p></p>';
    stage.querySelector('p').textContent = '치이카와샵 용산점 · 12월 ' + day + '일 ' + time + ' · 1매';
    setTimeout(() => { stage.querySelector('h2').textContent = '예약이 확정되었습니다'; }, 750);
  }
  function review(day, time) {
    log('12월 ' + day + '일 ' + time + ' 선택');
    stage.innerHTML = '<h2>예약 내용 확인</h2><p></p>';
    stage.querySelector('p').textContent = '치이카와샵 용산점 · 12월 ' + day + '일 ' + time + ' · 1매';
    button(stage, '예약하기').onclick = () => receipt(day, time);
  }
  function hasSeat(scenario, day, time) {
    if (day !== 18) return true;
    if (scenario === 'fallback') return time !== '10:30';
    if (scenario === 'cutoff') return time === '17:00' || time === '17:30';
    if (scenario === 'later') return time === '17:30';
    return true;
  }
  function calendar(scenario) {
    stage.innerHTML = '<h2>2026년 12월</h2><div class="actions" id="days"></div><h3>입장 회차</h3><div class="actions" id="slots"></div>';
    for (let day = 18; day <= 25; day++) {
      const date = button(el('days'), String(day));
      date.setAttribute('aria-label', '2026년 12월 ' + day + '일');
      date.onclick = () => {
        log('12월 ' + day + '일 잔여 회차 확인');
        for (const d of el('days').children) d.setAttribute('aria-pressed', String(d === date));
        el('slots').replaceChildren();
        for (const time of ['10:30', '11:00', '11:30', '17:00', '17:30']) {
          const slot = button(el('slots'), time);
          slot.disabled = !hasSeat(scenario, day, time);
          slot.onclick = () => review(day, time);
        }
      };
    }
  }
  if (inExtension) el('back').hidden = false;
  else el('back').remove();
  el('again').onclick = () => location.reload();
  el('start').onclick = async () => {
    el('start').disabled = true;
    const run = await send({type:'begin', demo:true});
    if (!run?.demo) {
      el('result').textContent = '연습을 시작할 수 없습니다. 페이지를 다시 열어 주세요.';
      el('again').hidden = false;
      return;
    }
    const scenario = el('scenario').value;
    el('setup').hidden = true;
    stage.hidden = false;
    el('history').hidden = false;
    el('again').hidden = false;
    const entry = button(stage, '예약하기');
    entry.disabled = true;
    log('예약 버튼 활성화 대기');
    entry.onclick = () => {
      log('예약 버튼 클릭 · 입장 순서 대기');
      stage.textContent = '나의 대기 순서 1';
      setTimeout(() => calendar(scenario), 650);
    };
    assistVisit(run, send);
    setTimeout(() => { entry.disabled = false; }, 450);
  };
})();
