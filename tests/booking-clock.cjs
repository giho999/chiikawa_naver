const assert = require('node:assert/strict');
const {readFileSync} = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

async function sample(options = {}) {
  let ms = Date.UTC(2026,11,11,14), calls = 0;
  const offset = 2450;
  class Clock extends Date { static now() { return ms; } }
  const measure = vm.runInNewContext(
    readFileSync(path.resolve(__dirname,'../extension/booking-clock.js'),'utf8')+'\nmeasureBookingClock;',
    {
      Date:Clock, performance:{now:()=>ms}, AbortSignal,
      setTimeout:(done,wait)=>{ms+=wait;done();},
      fetch:async (_url, request)=>{
        assert.equal(request.method,'HEAD');
        assert.equal(request.credentials,'omit');
        calls++;
        const transit=160;
        const stamp=ms+transit/2+offset+(options.jump && calls===2 ? 5000 : 0);
        ms+=transit;
        const headers=new Headers({Date:new Date(stamp).toUTCString(),Age:String(options.age || 0)});
        return {ok:!options.reject,headers};
      }
    });
  return {result:await measure('https://booking.naver.com/'),calls,offset};
}
(async()=>{
  const {result,calls,offset}=await sample();
  assert.equal(calls,3);
  assert.equal(result.source,'naver-http-date');
  assert.ok(Math.abs(result.offset-offset)<=result.uncertaintyMs);
  assert.ok(result.uncertaintyMs>0);
  for (const invalid of [{age:2},{jump:true},{reject:true}]) {
    const sampleResult=await sample(invalid);
    assert.equal(sampleResult.result.source,'device');
    if (!invalid.jump) assert.equal(sampleResult.calls,1);
  }
  console.log('PASS clock estimate, finite error interval, stale/denied/inconsistent response fallback');
})().catch(error=>{console.error(error);process.exitCode=1;});
