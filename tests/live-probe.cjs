// Offline regression for the extension's real-site test mode. No real site requests.
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const path=require('node:path');
const dir=path.resolve(__dirname,'../extension');
const url='https://booking.naver.com/booking/6/bizes/229366/items/3033474';
(async()=>{
  const context=await chromium.launchPersistentContext('',{
    ...(process.env.CHROME_BIN ? {executablePath:process.env.CHROME_BIN} : {channel:'chromium'}),
    headless:true,ignoreDefaultArgs:['--disable-extensions'],
    args:['--host-resolver-rules=MAP * ~NOTFOUND','--disable-extensions-except='+dir,'--load-extension='+dir]
  });
  try {
    const worker=context.serviceWorkers()[0] || await context.waitForEvent('serviceworker');
    const origin='chrome-extension://'+new URL(worker.url()).host;
    const page=await context.newPage();
    const report=await context.newPage();
    await report.goto(origin+'/probe.html#report');
    const read=()=>report.evaluate(async()=>(await chrome.storage.session.get('openingProbe')).openingProbe);
    for(const held of [false,true]) {
      let loads=0, otherRequests=0;
      const midnight=Date.now()+6500;
      await context.unrouteAll();
      await context.route(/^https?:/,async route=>{
        if (route.request().url()!==url) {otherRequests++;return route.abort();}
        loads++;
        const disabled=Date.now()<midnight ? 'disabled':'';
        const hold=held?'접속 대기 중':'';
        await route.fulfill({contentType:'text/html; charset=utf-8',body:`
          <h1>옳은휴식하루</h1><p>${hold}</p><div class="MonthCalendar__calendar_title__fixture">2026.12</div>
          <button onclick="document.querySelector('div').textContent='2027.1';document.querySelector('table').hidden=false">다음달</button>
          <table hidden><tr><td><button ${disabled} onclick="this.className='MonthCalendar__selected__fixture'">11</button></td></tr></table>
          <button onclick="location.href='/should-never-submit'">예약하기</button>`});
      });
      await page.goto(origin+'/probe.html');
      const owner=await page.evaluate(async()=>(await chrome.tabs.getCurrent()).id);
      await report.evaluate(run=>chrome.storage.session.set({openingProbe:run}),{
        owner,url,midnight,clock:{source:'device',offset:0},targetDate:'2027-01-11',events:[],baseline:null,done:false,syncedNearOpening:true
      });
      await page.goto(url);
      const deadline=Date.now()+17000;
      let state=await read();
      while(!state.done && Date.now()<deadline) {
        await new Promise(resolve=>setTimeout(resolve,100));
        state=await read();
      }
      assert.ok(state.done,JSON.stringify(state));
      if(held) {assert.equal(loads,1);assert.equal(state.events.at(-1).kind,'held');}
      else {
        assert.equal(state.baseline,false,JSON.stringify(state));
        assert.equal(state.events.at(-1).kind,'selected');
        assert.ok(state.events.some(e=>e.kind==='reload' && e.estimatedServerMs<midnight));
        assert.ok(state.events.some(e=>e.kind==='reload' && e.estimatedServerMs>=midnight));
        assert.equal(state.events.filter(e=>e.kind==='became-available').length,1);
      }
      assert.equal(otherRequests,0);
    }
    console.log('PASS extension dry run: disabled to available, real reload path, selected-state proof, queue stop, no submission');
  } finally { await context.close(); }
})().catch(error=>{console.error(error);process.exitCode=1;});
