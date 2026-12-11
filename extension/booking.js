chrome.runtime.sendMessage('visit').then(visit => {
  if (visit && !visit.demo) assistVisit(visit);
});
