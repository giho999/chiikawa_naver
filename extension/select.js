// Match only visible schedule controls. Never advance past a time selection.
function inspectSchedule(root, visit) {
  const compact = str => str.replace(/\s+/g, ' ').trim();
  const blocked = el => el.closest('[disabled],[inert],[hidden],[aria-disabled="true"],[aria-hidden="true"],.disabled,.unselectable');
  const usable = el => el.getClientRects().length && getComputedStyle(el).visibility === 'visible' && !blocked(el);
  const label = el => compact(el.innerText || el.value || '');
  const active = '[aria-selected="true"],[aria-pressed="true"],[aria-checked="true"],.selected,.on';
  const selected = el => el.matches(active) || el.checked === true ||
    !!el.parentElement?.closest('li,td,[role="gridcell"]')?.matches(active);
  const controls = [...root.querySelectorAll('button,a[href],[role="button"],[role="radio"],[role="gridcell"],input[type="button"]')]
    .filter(el => usable(el) && !/마감|매진|예약\s*불가|선택\s*불가|잔여\s*0(?:석|매|명)/.test(label(el) + ' ' + (el.getAttribute('aria-label') || '')));
  const day = visit.day;
  const full = new RegExp('^(?:2026\\s*년\\s*12\\s*월\\s*' + day + '\\s*일|2026[-./]\\s*12[-./]\\s*' + day + '\\.?)(?:\\s*(?:[월화수목금토일](?:요일)?|\\([월화수목금토일](?:요일)?\\)|선택됨|예약 가능))*$');
  const numeric = new RegExp('^' + day + '(?:일)?$');
  function isDay(el) {
    const aria = el.getAttribute('aria-label') || '';
    if ([aria, label(el), el.getAttribute('title') || ''].some(s => full.test(compact(s)))) return true;
    if (!numeric.test(label(el))) return false;
    // A bare day is meaningful only under a single, explicit month heading.
    const cal = el.closest('table,[role="grid"],[class*="calendar" i]');
    if (!cal) return false;
    const headings = [...cal.querySelectorAll('caption,h2,h3,h4,[role="heading"]')]
      .map(label).filter(s => /\d{4}\s*[년./-]/.test(s));
    return headings.length === 1 && /^2026\s*(?:년|[./-])\s*12\s*(?:월|\.)?$/.test(headings[0]);
  }
  const hour = Number(visit.time.split(':')[0]);
  const korean = (hour < 12 ? '오전' : '오후') + ' ' + (hour % 12 || 12) + visit.time.slice(-3);
  const timePattern = new RegExp('^(?:' + visit.time + '|' + korean + ')(?:\\s*\\(?(?:잔여|잔여석|남은 수량)\\s*[1-9]\\d*\\s*(?:석|명|매)?\\)?)?$');
  const leaves = list => list.filter(parent => !list.some(child => child !== parent && parent.contains(child)));
  const days = leaves(controls.filter(isDay));
  const times = leaves(controls.filter(el => timePattern.test(label(el)) || timePattern.test(compact(el.getAttribute('aria-label') || ''))));
  return {days, times, selected};
}

function assistVisit(visit, practice = false) {
  const base = '/booking/12/bizes/1595334';
  const host = document.createElement('aside');
  const shadow = host.attachShadow({mode: 'closed'});
  const style = document.createElement('style');
  style.textContent = ':host{all:initial;position:fixed;top:8px;right:8px;max-width:min(320px,82vw);z-index:2147483647}div{background:#fffaf1;color:#392e2a;border:1px solid #cbb5a7;border-radius:10px;padding:9px 12px;font:14px/1.45 system-ui;box-shadow:0 2px 10px #0002}button{float:right;cursor:pointer;margin-left:8px}b{display:block}';
  const box = document.createElement('div');
  const title = document.createElement('b');
  title.textContent = (practice ? '연습 · ' : '') + '12월 ' + visit.day + '일 · ' + visit.time + ' · 1명';
  const note = document.createElement('span');
  note.setAttribute('role', 'status');
  const close = document.createElement('button');
  close.textContent = '끄기';
  box.append(close, title, note); shadow.append(style, box); document.documentElement.append(host);
  let dayClicked = false;
  let previousTimes = [];
  let linkClicked = false;
  let finished = false;
  let pending;
  let observer;
  const stop = () => { finished = true; clearTimeout(pending); observer?.disconnect(); };
  close.onclick = () => { stop(); host.remove(); chrome.runtime.sendMessage('stop'); };
  function say(msg) { if (note.textContent !== msg) note.textContent = msg; }
  function check() {
    if (finished) return;
    const path = location.pathname.replace(/\/$/, '');
    if (!practice && path !== base && !/^\/booking\/12\/bizes\/1595334\/items\/\d+$/.test(path)) {
      say('이 화면에서 예약 내용과 상태를 직접 확인하세요.'); return;
    }
    const page = document.body?.innerText || '';
    if (/나의 대기 순서|대기열에|차례대로 입장|접속 대기 중|자동입력 방지|보안문자/.test(page)) {
      say('대기 또는 인증 화면입니다. 페이지 안내를 따라주세요.'); return;
    }
    if (/예약이 확정되었습니다|예약자 정보|결제 수단/.test(page)) {
      say('네이버 화면에서 예약 내역과 상태를 확인하세요.'); stop(); return;
    }
    if (path === base && !practice) {
      const links = [...document.querySelectorAll('a[href]')].filter(a => {
        const u = new URL(a.href, location.href);
        return a.getClientRects().length && !a.closest('[aria-disabled="true"],[hidden],[inert]') &&
          u.origin === location.origin && /^\/booking\/12\/bizes\/1595334\/items\/\d+\/?$/.test(u.pathname) &&
          /치이카와|치이카와샵/.test(a.innerText) && !/마감|매진|예약불가/.test(a.innerText);
      });
      if (!linkClicked && links.length === 1 && links[0].target !== '_blank') {
        linkClicked = true; say('용산점 예약 상품을 여는 중입니다.'); links[0].click(); return;
      }
      say('예약 상품을 선택하세요. 별도 사이트나 새 탭이 열리면 그 화면에서 이어가세요.');
      return;
    }
    const {days, times, selected} = inspectSchedule(document, visit);
    if (days.length !== 1) { say('달력에서 희망 날짜를 확인해 주세요. 날짜를 식별할 수 없어 기다리는 중입니다.'); return; }
    if (!selected(days[0])) {
      if (dayClicked) { say('날짜 선택 표시를 확인해 주세요. 필요하면 회차를 직접 선택하세요.'); return; }
      previousTimes = times; dayClicked = true; say('날짜를 선택했습니다. 화면이 바뀔 때까지 기다립니다.'); days[0].click(); return;
    }
    if (times.length !== 1) { say('희망 회차 버튼을 찾는 중입니다. 매진 또는 다른 화면이면 직접 진행하세요.'); return; }
    if (previousTimes.includes(times[0])) {
      say('날짜 변경 전과 같은 회차 버튼입니다. 표시된 일정을 확인하고 직접 선택하세요.'); return;
    }
    stop();
    if (!selected(times[0])) times[0].click();
    say('희망 회차 버튼을 확인했습니다. 화면에서 날짜·시간·수량 1매를 확인한 뒤 직접 예약을 확정하세요.');
  }
  // Local DOM changes only. Queue transitions never trigger a network refresh.
  observer = new MutationObserver(() => {
    if (pending || finished) return;
    pending = setTimeout(() => { pending = null; check(); }, 120);
  });
  observer.observe(document.documentElement, {subtree:true, childList:true, attributes:true, characterData:true});
  check();
}
