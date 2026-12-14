// Run with Playwright installed and CHROME_BIN pointing to Chrome for Testing.
const {chromium} = require('playwright');
const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs');
const os = require('node:os');
const base = 'https://booking.naver.com/booking/12/bizes/1595334';
const gate = 'https://waiting.booking.naver.com/bizes/1595334/items/8311623/waiting?bookingReturnUrl=https%3A%2F%2Fbooking.naver.com';
const item = base+'/items/123';
const store = '치이카와샵 용산점';
const casePage = (scenario) => `<!doctype html><meta charset="utf-8">
<h1>${store}</h1><main id="calendar"><h2>2026년 12월</h2>
<button aria-label="2026년 12월 20일" onclick="choose(this,20)">20</button>
<button aria-label="2026년 12월 19일" onclick="choose(this,19)">19</button>
<button aria-label="2026년 12월 18일" onclick="choose(this,18)">18</button><div id="slots"></div></main>
<script>
const mode=${JSON.stringify(scenario)};
function choose(date,day) {
  document.querySelectorAll('[aria-pressed]').forEach(el=>el.removeAttribute('aria-pressed'));
  if (mode==='cutoff') date.className='MonthCalendar__calendar_date__fixture MonthCalendar__selected__fixture';
  else date.setAttribute('aria-pressed','true');
  sessionStorage.visited=JSON.stringify([...JSON.parse(sessionStorage.visited || '[]'),day]);
  slots.replaceChildren();
  for (const time of ['17:30','17:00','11:30','11:00','10:30']) {
    const b=document.createElement('button');
    b.textContent=time;
    b.disabled=day===18 && ((mode==='nextday' && time<='17:00') || (mode==='cutoff' && time<'17:00') || (mode==='fallback' && time==='10:30'));
    b.onclick=()=>{sessionStorage.setItem('choice',JSON.stringify({day,time}));location.href='${item}/review';};
    if (mode==='cutoff' && time.startsWith('17:')) {
      const group=document.createElement('ul'), row=document.createElement('li'), title=document.createElement('div');
      title.className='GridSlotPicker__time_title__fixture';title.textContent='오후';
      b.textContent=time.replace('17:','5:');
      row.append(b);group.append(row);slots.append(title,group);
    } else slots.append(b);
  }
}
</script>`;
async function main() {
  // Anchor the isolated content-script world to event day as well as the preparation page.
  const dir = fs.mkdtempSync(path.join(os.tmpdir(),'yongsan-mock-'));
  fs.cpSync(path.resolve(__dirname,'../extension'),dir,{recursive:true});
  const manifest = JSON.parse(fs.readFileSync(path.join(dir,'manifest.json'),'utf8'));
  manifest.content_scripts[0].js.unshift('test-clock.js');
  fs.writeFileSync(path.join(dir,'manifest.json'),JSON.stringify(manifest));
  fs.writeFileSync(path.join(dir,'test-clock.js'),"const realNow=Date.now.bind(Date); const offset=Date.parse('2026-12-14T15:00:00+09:00')-Number(sessionStorage.testEpoch || (sessionStorage.testEpoch=realNow())); Date.now=()=>realNow()+offset;");
  const context=await chromium.launchPersistentContext('',{
    ...(process.env.CHROME_BIN ? {executablePath:process.env.CHROME_BIN} : {channel:'chromium'}),
    headless:true,ignoreDefaultArgs:['--disable-extensions'],
    args:['--host-resolver-rules=MAP * ~NOTFOUND','--disable-extensions-except='+dir,'--load-extension='+dir]
  });
  try {
    context.setDefaultTimeout(10000);
    context.setDefaultNavigationTimeout(10000);
    const worker=context.serviceWorkers()[0] || await context.waitForEvent('serviceworker');
    const prepare='chrome-extension://'+new URL(worker.url()).host+'/prepare.html';
    let scenario='fallback',baseLoads=0,submits=0,detailLoads=0,gateLoads=0;
    await context.route(/^https?:/,async route=>{
      if (route.request().method()==='HEAD') return route.fulfill({status:405});
      const u=route.request().url();
      let body;
      if (u===gate) {
        if (scenario!=='waiting') return route.fulfill({contentType:'text/html',body:'<script>location.replace('+JSON.stringify(base)+')</script>'});
        ++gateLoads;
        const closed = gateLoads < 3;
        body=`<h1>${store}</h1><section class="section_open">
          ${closed ? '<div>예약신청이 곧 시작됩니다.</div>' : ''}
          <button class="btn_booking" style="background:${closed?'#c9c9c9':'green'}"
            onclick="sessionStorage.clicks=Number(sessionStorage.clicks||0)+1;document.querySelector('section').innerText='나의 대기 순서 384'">예약하기</button>
          </section>`;
      } else if (u===base) {
        ++baseLoads;
        body='<h1>'+store+'</h1>' + (baseLoads===1 ? '<button disabled>예약하기</button>' :
          '<p id="queue">나의 대기 순서 1</p><a href="'+item+'">예약하기</a>');
      } else if (u===item) body=casePage(scenario);
      else if (u===item+'/review') body=`<main><h1><button>예약하기</button></h1><h2>${store}</h2><section><h2>예약 내용 확인</h2><p id="info"></p><button onclick="location.href='/commit'">동의하고 예약하기</button></section></main>
      <script>const {day,time}=JSON.parse(sessionStorage.choice);info.textContent='12월 '+day+'일 '+time+' · '+(${JSON.stringify(scenario)}==='wrong'?'2':'1')+'매';</script>`;
      else if (u==='https://booking.naver.com/commit') {
        submits++;
        let target='https://booking.naver.com/receipt';
        if (scenario==='race' && submits===1) target=item+'/unsuccessful';
        if (scenario==='detail') target='https://booking.naver.com/my/bookings/987';
        body='<script>location.replace('+JSON.stringify(target)+')</script>';
      } else if (u===item+'/unsuccessful') body='<h1>예약 실패</h1><p>선택한 회차는 매진되었습니다</p><a href="'+item+'">다른 회차 선택</a>';
      else if (u==='https://booking.naver.com/receipt' || u==='https://booking.naver.com/my/bookings/987') {
        const status=scenario==='detail' && ++detailLoads>1 ? '예약 확정' : '예약 확인중';
        body=`<main><h1>${status}</h1><p>${store}</p><p id="info"></p></main><script>
          const {day,time}=JSON.parse(sessionStorage.choice);info.textContent='12. '+day+'. '+time+' · 1매';</script>`;
      } else return route.abort();
      await route.fulfill({contentType:'text/html; charset=utf-8',body:'<!doctype html><meta charset="utf-8">'+body});
    });
    const page=await context.newPage();
    const errors=[];page.on('pageerror',e=>errors.push(e.message));
    await page.goto(prepare);await page.click('#demo');
    await page.selectOption('#scenario','fallback');await page.click('#start');
    await page.waitForFunction(()=>document.querySelector('h2')?.textContent==='예약이 확정되었습니다');
    await page.waitForFunction(async()=>{
      const {id}=await chrome.tabs.getCurrent();
      return (await chrome.storage.session.get('demo-'+id))['demo-'+id]?.phase==='confirmed';
    });
    assert.equal((await worker.evaluate(()=>chrome.storage.local.get('yongsan-receipt')))['yongsan-receipt'],undefined);
    console.log('PASS rehearsal: sold-out 10:30, 11:00 fallback, confirmation, no live receipt');

    const receipt=()=>worker.evaluate(async()=>(await chrome.storage.local.get('yongsan-receipt'))['yongsan-receipt']);
    for (scenario of ['waiting','wrong','first','fallback','cutoff','nextday','race','detail']) {
      await worker.evaluate(async()=>{await chrome.storage.session.clear();await chrome.storage.local.clear();});
      baseLoads=0;submits=0;
      await page.goto(prepare);
      await page.clock.install({time:new Date('2026-12-14T14:59:50+09:00')});
      await page.click('#arm');await page.click('#cancel');await page.clock.fastForward(5500);
      assert.equal(page.url(),prepare);
      await page.clock.setSystemTime(new Date('2026-12-14T14:59:50+09:00'));
      await page.click('#arm');await page.clock.fastForward(3500);assert.equal(page.url(),prepare);
      await page.clock.fastForward(1700);
      if (scenario==='waiting') {
        await page.waitForURL(gate);
        await page.getByText('나의 대기 순서 384').waitFor();
        await page.waitForTimeout(2800);
        assert.equal(gateLoads,3);
        assert.equal(await page.evaluate(()=>sessionStorage.clicks),'1');
        await page.goto(item);
      } else {
        await page.waitForURL(base);
        await page.waitForSelector('#queue');
        await page.waitForTimeout(2800);assert.equal(baseLoads,2);
        await page.locator('#queue').evaluate(el=>el.remove());
      }
      if (scenario==='wrong') {
        await page.waitForURL(item+'/review');
        await page.waitForTimeout(800);
        assert.equal(submits,0);assert.equal(await receipt(),undefined);
        console.log('PASS refused mismatched quantity');continue;
      }
      if (scenario==='detail') {
        await page.waitForURL('**/my/bookings/987');
        await page.getByRole('heading',{name:'예약 확정'}).waitFor({timeout:22000});
        const until=Date.now()+3000;
        while (!(await receipt())?.confirmed && Date.now()<until) await new Promise(r=>setTimeout(r,100));
        assert.ok((await receipt()).confirmed);assert.equal(submits,1);assert.equal(detailLoads,2);
        console.log('PASS pending receipt re-opened with GET and confirmed without resubmission');
        continue;
      }
      await page.waitForURL('https://booking.naver.com/receipt');
      const expected={day:scenario==='nextday'?20:18,time:scenario==='cutoff'?'17:00':['fallback','race'].includes(scenario)?'11:00':'10:30'};
      assert.ok(!(await page.evaluate(()=>JSON.parse(sessionStorage.visited))).includes(19));
      const chosen=await page.evaluate(()=>JSON.parse(sessionStorage.choice));
      assert.deepEqual(chosen,expected);assert.ok(!(await receipt()).confirmed);
      await page.reload();
      await page.evaluate(()=>{document.querySelector('h1').textContent='예약 확정';document.querySelector('#info').textContent='12. 25. 21:00';});
      await page.waitForTimeout(400);assert.ok(!(await receipt()).confirmed);
      await page.evaluate(({day,time})=>{document.querySelector('#info').textContent='12. '+day+'. '+time;},expected);
      const until=Date.now()+4000;
      while (!(await receipt()).confirmed && Date.now()<until) await new Promise(r=>setTimeout(r,100));
      assert.ok((await receipt()).confirmed);assert.equal(submits,scenario==='race'?2:1);
      const other=await context.newPage();await other.goto(prepare);await other.waitForSelector('#status:not(:empty)');
      assert.ok(await other.locator('#arm').isDisabled());await other.close();
      console.log('PASS',scenario,chosen,'confirmed only for matching receipt, duplicate run suppressed');
    }
    assert.deepEqual(errors,[]);
  } finally {await context.close();fs.rmSync(dir,{recursive:true,force:true});}
}
main().catch(e=>{console.error(e);process.exitCode=1;});
