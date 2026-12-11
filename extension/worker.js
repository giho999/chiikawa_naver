importScripts('booking-clock.js');
const liveKey = 'yongsan-live';
const receiptKey = 'yongsan-receipt';
const demoKey = id => 'demo-' + id;
const get = async (area, key) => (await area.get(key))[key];
const session = chrome.storage.session;
const local = chrome.storage.local;
const extensionOrigin = chrome.runtime.getURL('');
let queue = Promise.resolve();

async function handle(msg, sender) {
  const id = sender.tab?.id;
  if (id == null) return null;
  if (msg.type === 'probe-read' || msg.type === 'probe-write' || msg.type === 'probe-sync') {
    const probe = await get(session, 'openingProbe');
    if (!probe || probe.owner !== id || sender.url?.split('?')[0] !== probe.url || probe.done) return null;
    if (msg.type === 'probe-sync') {
      if (!probe.syncedNearOpening) {
        probe.clock = await measureBookingClock(probe.url);
        probe.syncedNearOpening = true;
        await session.set({openingProbe:probe});
      }
    }
    if (msg.type === 'probe-write') {
      Object.assign(probe, msg.patch);
      if (msg.event) probe.events.push(msg.event);
      await session.set({openingProbe:probe});
    }
    return probe;
  }
  const setup = sender.url === extensionOrigin + 'prepare.html';
  const demo = sender.url === extensionOrigin + 'practice.html' || (setup && msg.demo);
  const key = demo ? demoKey(id) : liveKey;
  let run = await get(session, key);
  if (msg.type === 'begin' && (setup || demo)) {
    if (!demo) {
      const receipt = await get(local, receiptKey);
      if (receipt)
        return {
          error: receipt.confirmed ? '이미 예약 확정을 기록했습니다.' :
                                     '이미 제출을 시도했습니다. 네이버 내 예약에서 결과를 확인하세요.'
        };
      if (run && run.owner !== id) return {error: '다른 탭에서 예약을 진행 중입니다.'};
    }
    run = {owner: id, phase: 'entry', revision: 0, opened: false, demo: !!demo, queueSeen: false};
    await session.set({[key]: run});
    return run;
  }
  if (msg.type === 'status' && setup) return await get(local, receiptKey) || null;
  if (!demo && msg.type === 'read' && run && run.owner === sender.tab.openerTabId) {
    const target = new URL(sender.url);
    const official = ['booking.naver.com', 'm.booking.naver.com'].includes(target.hostname);
    const item = /^\/booking\/12\/bizes\/1595334(?:\/|$)/.test(target.pathname);
    if (official && ((item && run.opened) || run.phase === 'submitted')) {
      run = {...run, owner: id, revision: run.revision + 1};
      await session.set({[key]: run});
    }
  }
  if (!run || run.owner !== id) return null;
  if (msg.type === 'read') return {...run, clock: await get(session, 'bookingClock')};
  if (msg.type === 'stop') {
    await session.remove(key);
    return true;
  }
  if (msg.type === 'update' && run.revision === msg.revision) {
    const patch = msg.patch;
    // Persist the one-shot submission marker before allowing the page click.
    if (!demo && patch.phase === 'submitted') {
      if (await get(local, receiptKey)) return null;
      await local.set({[receiptKey]: {day: run.day, time: run.time, attemptedAt: Date.now()}});
    }
    if (!demo && patch.phase === 'recover' && run.phase === 'submitted') {
      // Release the marker only after an explicit failed reservation + sold-out message.
      await local.remove(receiptKey);
    }
    if (!demo && patch.phase === 'confirmed' && run.phase === 'submitted') {
      const receipt = await get(local, receiptKey);
      await local.set({[receiptKey]: {...receipt, confirmed: true, confirmedAt: Date.now()}});
    }
    run = {...run, ...patch, revision: run.revision + 1};
    await session.set({[key]: run});
    return run;
  }
  return null;
}
function serialize(fn) {
  const result = queue.then(fn);
  queue = result.catch(() => {});
  return result;
}
chrome.runtime.onMessage.addListener((msg, sender, respond) => {
  serialize(() => handle(msg, sender)).then(respond, () => respond(null));
  return true;
});
chrome.action.onClicked.addListener(async () => {
  const run = await get(session, liveKey);
  if (run) {
    try {
      const tab = await chrome.tabs.update(run.owner, {active: true});
      await chrome.windows.update(tab.windowId, {focused: true});
      return;
    } catch { /* A closed tab can be replaced by a new preparation tab. */
    }
  }
  await chrome.tabs.create({url: extensionOrigin + 'prepare.html'});
});
chrome.tabs.onRemoved.addListener(id => serialize(async () => {
                                    await session.remove(demoKey(id));
                                    if ((await get(session, liveKey))?.owner === id)
                                      await session.remove(liveKey);
                                  }));
