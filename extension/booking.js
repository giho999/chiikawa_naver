chrome.runtime.sendMessage({type: 'read'}).then(run => {
  if (run && !run.demo) assistVisit(run);
});
