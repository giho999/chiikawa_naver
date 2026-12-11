chrome.action.onClicked.addListener(async () => {
  const url = chrome.runtime.getURL('prepare.html');
  const [existing] = await chrome.tabs.query({url});
  if (existing) {
    await chrome.tabs.update(existing.id, {active: true});
    await chrome.windows.update(existing.windowId, {focused: true});
  } else {
    await chrome.tabs.create({url});
  }
});

chrome.runtime.onMessage.addListener((msg, sender, respond) => {
  const id = sender.tab?.id;
  if (id == null) return;
  const key = 'visit-' + id;
  if (msg === 'visit') {
    chrome.storage.session.get(key).then(data => respond(data[key] || null));
    return true;
  }
  if (msg === 'stop') chrome.storage.session.remove(key);
});
chrome.tabs.onRemoved.addListener(id => chrome.storage.session.remove('visit-' + id));
