const BIZ = '/booking/12/bizes/1595334';
const compact = s => (s || '').replace(/\s+/g, ' ').trim();
const label = el => compact(el.innerText || el.value || el.getAttribute('aria-label'));
const visible = el => !!el.getClientRects().length && getComputedStyle(el).visibility === 'visible' &&
    !el.closest('[hidden],[aria-hidden="true"],[inert]');
const blocked = el => !visible(el) || el.matches(':disabled') ||
    !!el.closest('[disabled],[aria-disabled="true"],.disabled,.unselectable') ||
    /매진|마감|예약\s*불가|선택\s*불가|잔여\s*0(?:석|매|명)/.test(
        label(el) + ' ' + (el.getAttribute('aria-label') || ''));
const selected = el => {
  const sel = '[aria-selected="true"],[aria-pressed="true"],[aria-checked="true"],.on,.selected';
  const naverSelected = [...el.classList].some(name => /^(?:MonthCalendar|GridSlotPicker)__selected__/.test(name));
  return naverSelected || el.matches(sel) || !!el.parentElement?.closest('td,li,[role="gridcell"]')?.matches(sel);
};
const unique = items => items.length === 1 ? items[0] : null;
const leaves = items => items.filter(el => !items.some(other => el !== other && el.contains(other)));
const venue = /치이카와(?:샵|\s*샵)?\s*(?:아이파크몰\s*)?용산점/;
const queueText =
    /나의\s*대기\s*순서|대기열|차례대로\s*입장|접속\s*대기|대기\s*인원|예상\s*대기\s*시간/;
const holdText =
    /자동입력\s*방지|보안\s*문자|비정상적인\s*접근|접속이\s*제한|요청이\s*너무\s*많|too many requests|captcha/i;
const noSlots =
    /예약\s*가능한\s*(?:회차|시간대?|일정)(?:이|가)?\s*없|모든\s*회차(?:가)?\s*(?:매진|마감)/;
const dayLabel = day => '12월 ' + day + '일';
const stamp = (day, time) => Date.parse('2026-12-' + day + 'T' + time + ':00+09:00');
function lastEntry(day) {
  if (day === 18) return '17:00';
  if (day >= 20 && day <= 25) return '21:00';
  return null;
}
function eligibleSlot(day, time) {
  const last = lastEntry(day);
  return last !== null && time >= '10:30' && time <= last;
}
function controls() {
  return [
    ...document.querySelectorAll(
        'button,a[href],[role="button"],[role="radio"],[role="gridcell"],input[type="button"],input[type="submit"]')
  ].filter(visible);
}
function dayNumber(el) {
  for (const s of [el.getAttribute('aria-label'), el.getAttribute('title'), label(el)]) {
    const m = compact(s).match(
        /^2026\s*(?:년|[-./])\s*12\s*(?:월|[-./])\s*(1[89]|2[0-5])(?:\s*일|\.)?(?:\s*(?:\(?[일월화수목금토](?:요일)?\)?|예약 가능|선택됨|마감|매진))*$/);
    if (m) return Number(m[1]);
  }
  const hint = compact(el.getAttribute('aria-label') || el.getAttribute('title'));
  if (/\d{4}\s*(?:년|[./-])/.test(hint)) return null;
  const numeral = el.querySelector('[class*="MonthCalendar__num__"]');
  const day = label(numeral && visible(numeral) ? numeral : el).match(/^(1[89]|2[0-5])일?$/);
  if (!day) return null;
  for (let cal = el.parentElement; cal && cal !== document.body; cal = cal.parentElement) {
    if (!cal.matches('table,[role="grid"],[class*="calendar" i]')) continue;
    const headings =
        [...cal.querySelectorAll(
             'caption,h2,h3,h4,[role="heading"],[class*="calendar-title" i],[class*="calendar_title" i]')]
            .filter(visible)
            .map(label)
            .filter(s => /\d{4}/.test(s));
    if (headings.length)
      return headings.every(s => /^2026\s*(?:년|[./-])\s*12\s*(?:월|\.)?$/.test(s)) ? Number(day[1]) : null;
  }
  return null;
}
function clockTime(period, hour, minute) {
  let h = Number(hour);
  if (period) {
    if (h < 1 || h > 12) return null;
    h = h % 12 + (period === '오후' ? 12 : 0);
  }
  const m = h * 60 + Number(minute);
  return m >= 630 && m <= 1260 && m % 30 === 0 ? h + ':' + minute : null;
}
function slotTime(el) {
  for (const s of [label(el), compact(el.getAttribute('aria-label'))]) {
    const m = s.match(
        /^(?:\d{1,2}회(?:차)?\s*)?(?:(오전|오후)\s*)?(\d{1,2}):(00|30)(?:\s*\(?\s*(?:잔여(?:석)?|남은 수량)\s*\d+\s*(?:석|매|명)?\s*\)?|\s*(?:매진|마감))?$/);
    if (!m) continue;
    const heading = el.closest('ul,ol,[role="list"]')?.previousElementSibling;
    const period = heading?.matches('[class*="GridSlotPicker__time_title__"]') && visible(heading) ? label(heading) : '';
    const time = clockTime(m[1] || (/^(오전|오후)$/.test(period) ? period : ''), m[2], m[3]);
    if (time) return time;
  }
  return null;
}
// Read the actual checkout/receipt summary, including Korean AM/PM and compact Naver dates.
function summaryMatches(text, run, needQuantity) {
  if (!venue.test(text)) return false;
  const dates = [
    ...text.matchAll(
        /(?<![\d.])(?:(\d{4}|\d{2})\s*(?:년|[./-])\s*)?(1[0-2]|0?[1-9])\s*(?:월|[./-])\s*(3[01]|[12]\d|0?[1-9])(?:\s*일|\.)?(?!\d)/g)
  ];
  const times = [...text.matchAll(/(?:(오전|오후)\s*)?(?<!\d)(\d{1,2}):(\d{2})(?!\d)/g)];
  if (!dates.length ||
      !dates.every(([, y, m, d]) => (!y || y === '26' || y === '2026') && +m === 12 && +d === run.day))
    return false;
  if (!times.length || !times.every(([, p, h, m]) => clockTime(p, h, m) === run.time)) return false;
  if (!needQuantity) return true;
  const counts = [...text.matchAll(/(?:\b|(?<!\d))(\d+)\s*(?:매|명|인(?!증))/g)];
  return counts.length > 0 && counts.every(m => +m[1] === 1);
}
function summaryFor(anchor, run, needQuantity) {
  // Only trust a summary on the same visible form/card as the action or status.
  for (let node = anchor.parentElement; node; node = node.parentElement) {
    if (summaryMatches(node.innerText, run, needQuantity)) return true;
    if (node === document.body) break;
  }
  return false;
}
function quantityPlus(all) {
  const plus = buttonNamed(all, /^(?:\+|수량\s*(?:추가|증가|늘리기)|인원\s*추가)$/);
  if (!plus) return null;
  const row = plus.closest('li,fieldset,[role="group"],section') || plus.parentElement;
  const text = row.innerText;
  if (!/입장권|입장\s*인원|예약\s*수량|예약\s*인원/.test(text)) return null;
  const counters = [...row.querySelectorAll('input,output,[role="spinbutton"]')].filter(visible);
  const count = unique(counters);
  const zero = count ? String(count.value ?? count.getAttribute('aria-valuenow') ?? label(count)) === '0' :
                       /(?:수량|인원)\s*0(?:\s*[매명])?(?!\d)/.test(text);
  return zero ? plus : null;
}
function buttonNamed(all, pattern) {
  return unique(leaves(all.filter(
      el => !blocked(el) && [label(el), compact(el.getAttribute('aria-label'))].some(s => pattern.test(s)))));
}
function receiptDetail(url) {
  const target = new URL(url, location.href);
  return target.protocol === 'https:' && ['booking.naver.com','m.booking.naver.com'].includes(target.hostname) &&
    /^\/my\/(?:bookings?|reservations?)\/\d+\/?$/.test(target.pathname);
}
function nextOpeningReload(since, opening, interval) {
  return Math.min(since + interval, since < opening ? opening : Infinity);
}
function panel(run, heading) {
  const host = document.createElement('aside');
  const shadow = host.attachShadow({mode: 'closed'});
  const style = document.createElement('style');
  style.textContent =
      ':host{all:initial;position:fixed;top:8px;right:8px;max-width:min(340px,85vw);z-index:2147483647}div{font:14px/1.5 system-ui;color:#392e2a;background:#fffaf3;border:1px solid #c9b7aa;padding:10px 12px;border-radius:9px}button{float:right;margin-left:8px}strong{display:block}';
  const box = document.createElement('div'), title = document.createElement('strong'),
        note = document.createElement('span'), close = document.createElement('button');
  title.textContent = heading || (run.demo ? '연습 · 용산점 1매' : '용산점 자동 예약 · 1매');
  close.textContent = '중지';
  note.setAttribute('role', 'status');
  box.append(close, title, note);
  shadow.append(style, box);
  document.documentElement.append(host);
  return {
    close,
    show: s => {
      if (note.textContent !== s) note.textContent = s;
    }
  };
}

function assistVisit(initial, send = msg => chrome.runtime.sendMessage(msg)) {
  let run = initial, busy = false, stopped = false, timer, observer;
  const bookingNow = () => Date.now() + (initial.clock?.offset || 0);
  let dayClick, previousSlots = [], enteredAt = bookingNow(), clickedNext = null, quantityClicked = false,
                pendingEntry = null;
  let priorSlotState, priorEmpty = false, sawLoading = false;
  const ui = panel(run);
  const opening = Date.parse('2026-12-14T15:00:00+09:00');
  function stop() {
    stopped = true;
    clearInterval(timer);
    observer?.disconnect();
  }
  ui.close.onclick = () => {
    stop();
    send({type: 'stop'});
    ui.show('자동 진행을 중지했습니다.');
  };
  async function update(patch) {
    const next = await send({type: 'update', revision: run.revision, patch});
    if (!next || stopped) {
      stop();
      return false;
    }
    run = next;
    return true;
  }
  const button = buttonNamed;
  function mayClick(el) {
    return !stopped && el?.isConnected && !blocked(el);
  }
  async function step() {
    const path = location.pathname.replace(/\/$/, '');
    const page = document.body?.innerText || '';
    const waiting = location.hostname === 'waiting.booking.naver.com';
    const lobby = waiting && path === '/bizes/1595334';
    const gate = waiting && path === '/bizes/1595334/items/8311623/waiting';
    const business = run.demo || lobby || gate || path === BIZ || path.startsWith(BIZ + '/');
    if (!business && run.phase !== 'submitted') {
      ui.show('공식 예약 화면으로 돌아오면 이어서 진행합니다.');
      return;
    }
    if (run.phase === 'confirmed') {
      ui.show(dayLabel(run.day) + ' ' + run.time + ' 예약 확정');
      stop();
      return;
    }
    const responseStatus = performance.getEntriesByType('navigation')[0]?.responseStatus;
    if (responseStatus >= 400 || queueText.test(page) || holdText.test(page)) {
      if (!run.queueSeen) await update({queueSeen: true});
      ui.show('대기·인증 화면입니다. 안내에 따라 기다리거나 인증해 주세요.');
      return;
    }
    if (run.phase === 'submitted') {
      const evidence = [
        ...document.querySelectorAll('h1,h2,h3,h4,strong,b,p,span,div,dt,dd,[role="status"],[role="alert"]')
      ].filter(visible);
      const confirmed = evidence.some(
          el => /^(?:예약이\s*확정되었습니다|예약\s*확정)(?:[.!])?$/.test(label(el)) &&
              summaryFor(el, run, false));
      const failed = evidence.some(
          el => /^(?:예약(?:에|이)?\s*(?:실패했습니다|실패하였습니다)|예약\s*실패)[.!]?$/
                    .test(label(el)));
      if (!confirmed && failed && business &&
          /선택(?:하신|한)\s*(?:회차|시간)[^\n]{0,25}(?:매진|마감)/.test(page) &&
          !/예약\s*확인\s*중/.test(page)) {
        await update({phase: 'recover', skipped: [...(run.skipped || []), run.day + ' ' + run.time]});
        return;
      }
      if (confirmed && !/예약\s*확인\s*중|예약\s*취소(?:됨|되었습니다)/.test(page)) {
        if (await update({phase: 'confirmed'})) {
          ui.show(dayLabel(run.day) + ' ' + run.time + ' 예약 확정');
          stop();
        }
      } else {
        const pending = evidence.some(el => /^예약\s*확인\s*중$/.test(label(el)) && summaryFor(el,run,false));
        if (pending && !run.demo) {
          const detailLink = unique([...document.querySelectorAll('a[href]')].filter(el =>
            !blocked(el) && /^(?:예약 상세(?: 보기)?|예약 내역 보기|내 예약 보기)$/.test(label(el)) && receiptDetail(el.href)));
          const target = receiptDetail(location.href) ? location.href : detailLink?.href;
          const since = bookingNow() - enteredAt;
          if (target && since >= 15000 && (run.detailChecks || 0) < 8 &&
              await update({detailChecks:(run.detailChecks || 0)+1})) {
            stop();
            // Navigate with a GET to the displayed receipt. Never reload the submitting form.
            location.assign(target);
            return;
          }
        }
        ui.show(
            '제출을 시도했습니다. 네이버의 예약 확정 표시를 기다립니다. 응답이 끊기면 내 예약을 확인하세요.');
      }
      return;
    }
    const all = controls();
    if ((gate || lobby) && !all.some(el => dayNumber(el))) {
      if (run.queueSeen || run.gateClicked || run.phase !== 'entry') {
        ui.show('입장 대기 중입니다. 새로고침하지 마세요. 화면 안내를 확인하세요.');
        return;
      }
      if (!venue.test(page) || document.readyState !== 'complete') return;
      if (lobby) {
        const card = unique(all.filter(el => el.matches('a.item_desc') && venue.test(label(el)) &&
          /12\.\s*18/.test(label(el)) && /12\.\s*25/.test(label(el))));
        if (mayClick(card) && card !== pendingEntry) {
          pendingEntry = card;
          card.click();
        } else ui.show('용산점 12월 입장 상품을 확인해 주세요.');
        return;
      }
      const now = bookingNow();
      const enter = unique(all.filter(el => el.matches('button.btn_booking') && label(el) === '예약하기'));
      if (!enter) {
        ui.show('예약하기 버튼을 기다립니다. 대기 순번이 보이면 그대로 두세요.');
        return;
      }
      // Before opening Naver renders a gray button without a disabled attribute.
      const gray = getComputedStyle(enter).backgroundColor === 'rgb(201, 201, 201)';
      const soon = /예약\s*신청이\s*곧\s*시작/.test(page);
      if (now >= opening && mayClick(enter) && !gray && !soon) {
        if (await update({phase:'schedule', opened:true, gateClicked:true}) && mayClick(enter)) {
          ui.show('예약하기를 눌렀습니다. 순번을 기다려 주세요.');
          enter.click();
        }
        return;
      }
      if (!soon && !enter.closest('.section_open')) return;
      if (!run.entryStart) {
        await update({entryStart:now});
        return;
      }
      const elapsed = now - run.entryStart;
      if (elapsed > 300000) {
        ui.show('5분 동안 활성화를 확인하지 못했습니다. 직접 확인하세요.');
        return;
      }
      if (now >= nextOpeningReload(enteredAt, opening, elapsed < 60000 ? 2500 : 10000)) {
        stop();
        location.reload();
        return;
      }
      ui.show('용산점 오픈 전 · 예약하기 활성화를 확인 중입니다.');
      return;
    }
    if (run.phase === 'recover') {
      if (all.some(el => dayNumber(el))) {
        if (await update({phase: 'schedule'})) {
          dayClick = null;
          previousSlots = [];
          clickedNext = null;
          quantityClicked = false;
        }
      } else {
        const back =
            button(all, /^(?:다른 (?:회차|시간) 선택|일정 다시 선택|예약 일정 선택)$/);
        if (back && back !== clickedNext) {
          clickedNext = back;
          back.click();
        }
        ui.show('매진으로 예약이 실패했습니다. 일정 선택 화면에서 다음 회차를 찾습니다.');
      }
      return;
    }
    if (!all.some(el => dayNumber(el)) && (path === BIZ || (run.demo && run.phase === 'entry')) &&
        (run.phase === 'entry' || run.phase === 'schedule')) {
      const links = leaves(all.filter(el => {
        if (!el.href || blocked(el)) return false;
        const u = new URL(el.href, location.href);
        return ['booking.naver.com', 'm.booking.naver.com'].includes(u.hostname) &&
            /^\/booking\/12\/bizes\/1595334\/items\/\d+\/?$/.test(u.pathname) &&
            (venue.test(label(el)) || /^(?:예약|예약하기)$/.test(label(el)));
      }));
      const entry =
          unique(links) || (!links.length && venue.test(page) && button(all, /^(?:예약|예약하기)$/));
      if (entry) {
        if (pendingEntry !== entry && await update({phase: 'schedule', opened: true}) && mayClick(entry)) {
          pendingEntry = entry;
          entry.click();
        }
        ui.show('예약 화면에 입장하고 있습니다.');
        return;
      }
      if (run.demo) return;
      if (links.length > 1 || run.opened || run.queueSeen || !venue.test(page) ||
          document.readyState !== 'complete') {
        ui.show('예약 버튼을 확인하고 있습니다. 상품이 여러 개면 입장 상품을 선택하세요.');
        return;
      }
      const now = bookingNow();
      if (!run.entryStart) {
        await update({entryStart: now});
        return;
      }
      const elapsed = now - run.entryStart;
      if (elapsed > 300000) {
        ui.show('5분 동안 입장 버튼을 찾지 못했습니다. 이 탭에서 직접 확인하세요.');
        return;
      }
      const next =
          nextOpeningReload(enteredAt, opening, elapsed < 60000 ? 2500 : 10000);
      if (now >= next) {
        stop();
        location.reload();
        return;
      }
      ui.show('같은 탭에서 예약하기 활성화를 확인 중입니다.');
      return;
    }
    if (run.phase === 'entry' && business && !(await update({phase: 'schedule'}))) return;
    if (run.phase === 'checkout') {
      if (!eligibleSlot(run.day, run.time)) {
        await update({phase: 'schedule', fromDay: 18});
        ui.show('가능한 입장 일정이 변경되었습니다. 날짜 선택 화면에서 다시 진행하세요.');
        return;
      }
      const plus = quantityPlus(all);
      if (plus && !quantityClicked) {
        quantityClicked = true;
        plus.click();
        return;
      }
      const reject =
          /선택(?:하신|한)\s*(?:회차|시간)[^\n]{0,22}(?:매진|마감)|해당\s*회차[^\n]{0,15}(?:매진|마감)/
              .test(page);
      if (reject && all.some(el => dayNumber(el))) {
        if (await update({phase: 'schedule', skipped: [...(run.skipped || []), run.day + ' ' + run.time]}))
          clickedNext = null;
        return;
      }
      const final = button(
          all.filter(el => !el.closest('h1,h2,h3,h4,h5,h6,[role="heading"]')),
          /^(?:예약하기|예약\s*신청(?:하기)?|예약\s*확정(?:하기)?|동의하고\s*(?:예약|신청)(?:하기)?)$/);
      if (final && summaryFor(final, run, true)) {
        if (/(?:[1-9]\d*(?:,\d{3})*)\s*원|결제하기/.test(page)) {
          ui.show('금액이 표시되어 결제 내용을 직접 확인해야 합니다.');
          return;
        }
        if (document.querySelector(
                'input:required:invalid,select:required:invalid,textarea:required:invalid')) {
          ui.show('예약 양식의 필수 항목을 확인해 주세요.');
          return;
        }
        if (await update({phase: 'submitted'}) && mayClick(final) && summaryFor(final, run, true))
          final.click();
        return;
      }
      const next = button(all.filter(el => !el.closest('table,[role="grid"],[class*="calendar" i]')),
                          /^(?:다음(?:\s*단계)?|예약자\s*정보\s*입력)$/);
      if (next && clickedNext !== next) {
        clickedNext = next;
        next.click();
        return;
      }
      ui.show(dayLabel(run.day) + ' ' + run.time + ' · 최종 화면에서 매장·일시·1매를 확인 중입니다.');
      return;
    }
    const days = leaves(all.filter(el => dayNumber(el) && !blocked(el)));
    const floor = run.fromDay || 18;
    const day = days.map(dayNumber)
                    .filter(d => d >= floor && lastEntry(d) && (run.demo || stamp(d, lastEntry(d)) > Date.now()))
                    .sort((a, b) => a - b)[0];
    if (!day) {
      ui.show('예약 가능한 날짜를 기다립니다.');
      return;
    }
    const date = unique(days.filter(el => dayNumber(el) === day));
    if (!date) {
      ui.show('같은 날짜 버튼이 여러 개입니다. 달력을 확인해 주세요.');
      return;
    }
    const slots = leaves(all.filter(el => slotTime(el)));
    const state = slots.map(el => [slotTime(el), blocked(el)].join(':')).join(' ');
    const loading = [...document.querySelectorAll('[aria-busy="true"],[role="progressbar"]')].some(visible);
    if (!selected(date)) {
      if (dayClick !== date) {
        dayClick = date;
        previousSlots = slots;
        priorSlotState = state;
        priorEmpty = noSlots.test(page);
        sawLoading = false;
        date.click();
      }
      ui.show(dayLabel(day) + ' 회차를 불러오는 중입니다.');
      return;
    }
    if (loading) sawLoading = true;
    const staleSlots =
        previousSlots.length && state === priorSlotState && slots.some(el => previousSlots.includes(el));
    const staleEmpty = priorEmpty && !slots.length && noSlots.test(page);
    if (loading || (!sawLoading && (staleSlots || staleEmpty))) {
      ui.show('선택한 날짜의 회차 목록이 갱신되기를 기다립니다.');
      return;
    }
    const available = slots
                          .filter(
                              el => eligibleSlot(day, slotTime(el)) && !blocked(el) &&
                                  !(run.skipped || []).includes(day + ' ' + slotTime(el)) &&
                                  (run.demo || stamp(day, slotTime(el)) > Date.now()))
                          .sort((a, b) => slotTime(a).localeCompare(slotTime(b)));
    if (!available.length) {
      if (slots.length || noSlots.test(page)) {
        if (day === 25) {
          ui.show('방문 가능한 일정에 남은 회차가 없습니다.');
          return;
        }
        if (await update({fromDay: day + 1})) dayClick = null;
      } else
        ui.show('회차 목록이 표시되기를 기다립니다.');
      return;
    }
    const first = available[0], time = slotTime(first);
    if (available.filter(el => slotTime(el) === time).length !== 1) {
      ui.show('같은 시간 버튼이 여러 개입니다. 회차를 확인해 주세요.');
      return;
    }
    quantityClicked = false;
    clickedNext = null;
    if (await update({phase: 'checkout', day, time}) && mayClick(first) && !selected(first)) first.click();
  }
  async function check() {
    if (busy || stopped) return;
    busy = true;
    try {
      await step();
    } catch {
      stop();
      ui.show('자동 진행이 중단되었습니다. 현재 화면과 내 예약을 확인하세요.');
    } finally {
      busy = false;
    }
  }
  observer = new MutationObserver(check);
  observer.observe(
      document.documentElement, {childList: true, subtree: true, attributes: true, characterData: true});
  timer = setInterval(check, 250);
  check();
}
