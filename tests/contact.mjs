import {chromium} from 'playwright-core'
import assert from 'node:assert/strict'
import {mkdir} from 'node:fs/promises'
const browser=await chromium.launch({channel:'chrome'})
try{
  const page=await browser.newPage({viewport:{width:1920,height:1080}})
  const errors=[]
  page.on('pageerror',e=>errors.push(String(e)))
  page.on('console',e=>{if(e.type()==='error')errors.push(e.text().slice(-1100))})
  await mkdir('.tests/landings',{recursive:true})
  const snap=id=>page.screenshot({path:'.tests/landings/'+id+'.jpg',quality:94})
  const press=key=>page.keyboard.press(key)
  await page.goto('http://127.0.0.1:5173/')
  await page.waitForFunction(()=>window.sim?.flight.site.ready,null,{timeout:180000})
  await page.waitForSelector('#loading',{state:'detached',timeout:120000})
  await press('Tab')
  await page.locator('[data-id=vela] + button').click()
  const run=(n,...codes)=>page.evaluate(({n,codes})=>{
    const f=sim.flight,keys=new Set(codes)
    for(let i=0;i<n;i++)f.step(1/120,keys)
    return [f.contact.phase,f.contact.range,f.contact.link]
  },{n,codes})
  await run(5400)
  await press('l')
  await run(750)
  await page.waitForFunction(()=>sim.flight.site.tiles>0&&sim.flight.onVela)
  await page.waitForTimeout(1400)
  await page.waitForTimeout(1400)
  await snap('delta')
  await press('r')
  console.log(await run(360,'KeyW'))
  console.log(await run(120))
  await page.waitForTimeout(500)
  await snap('scout')
  await page.mouse.wheel(0,120)
  await page.waitForFunction(()=>sim.flight.surfaceMultiplier===.5)
  await press('r')
  assert.equal((await run(1))[0],'escort')
  await page.keyboard.down('w')
  const times=await page.evaluate(async()=>{
    const a=[]
    let last=await new Promise(requestAnimationFrame)
    for(let i=0;i<100;i++){
      const now=await new Promise(requestAnimationFrame)
      a.push(now-last);last=now
    }
    a.sort((a,b)=>a-b)
    return [sim.view.scale,a[50],a[95]]
  })
  console.log('scale p50 p95',times)
  await snap('escort')
  await press('h')
  await page.waitForTimeout(450)
  await snap('vela-flight')
  await press('h')
  const result=await run(840,'KeyW')
  await page.keyboard.up('w')
  console.log(result)
  await snap('packet')
  assert.equal(result[0],'received')
  await press('p')
  assert.match(await page.locator('#entries').textContent(),/Kestrel/)
  assert.deepEqual(errors,[])
}finally{await browser.close()}
