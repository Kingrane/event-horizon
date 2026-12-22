import {chromium} from 'playwright-core'
import assert from 'node:assert/strict'
import {mkdir} from 'node:fs/promises'
const browser=await chromium.launch({channel:'chrome'})
const errors=[]
try{
  const page=await browser.newPage({viewport:{width:1920,height:1080}})
  page.on('pageerror',e=>errors.push(String(e)))
  page.on('console',e=>{if(e.type()==='error')errors.push(e.text().slice(-1100))})
  await mkdir('.tests/landings',{recursive:true})
  const snap=id=>page.screenshot({path:'.tests/landings/'+id+'.jpg',quality:94})
  const press=key=>page.keyboard.press(key)
  await page.goto('http://127.0.0.1:5173/')
  await page.waitForFunction(()=>window.sim?.flight.site.ready,null,{timeout:180000})
  await page.waitForSelector('#loading',{state:'detached',timeout:120000})
  await page.evaluate(()=>{
    const f=sim.flight
    f.world=2;f.selected=-1;f.p.set(0,0,24);f.v.setScalar(0)
  })
  await page.waitForFunction(()=>document.getElementById('navReadout').textContent.includes('SOS'))
  await press('j')
  await page.evaluate(()=>{
    const f=sim.flight,empty=new Set()
    for(let i=0;i<6000&&f.auto;i++)f.step(1/120,empty)
    if(f.target.id!=='beacon'||f.auto)throw Error('Approach failed')
  })
  await page.waitForTimeout(740)
  await press('r')
  await page.waitForFunction(()=>sim.flight.defense.phase==='pass')
  await page.evaluate(()=>{
    const samples=[]
    let last=0
    function sample(now){
      if(last)samples.push(now-last)
      last=now
      if(sim.flight.defense.active)requestAnimationFrame(sample)
    }
    window.intervals=samples
    requestAnimationFrame(sample)
  })
  await page.waitForTimeout(1130)
  await snap('ambush')
  await page.waitForFunction(()=>sim.flight.defense.phase==='charge')
  await snap('raiders')
  await press('h')
  await page.waitForTimeout(450)
  await snap('vesper-wings')
  await press('h')
  for(let i=0;i<3;i++){
    await page.waitForFunction(i=>sim.flight.defense.down===i&&sim.flight.defense.warn,i,{timeout:9000})
    await page.waitForTimeout(240)
    await press('r')
    if(!i){
      await page.waitForTimeout(280)
      await snap('shield')
    }
    await page.waitForFunction(i=>sim.flight.defense.down>i,i,{timeout:4000})
  }
  await page.waitForFunction(()=>sim.flight.defense.phase==='saved')
  console.log(await page.evaluate(()=>{
    const a=window.intervals.sort((a,b)=>a-b)
    return {frames:a.length,p50:a[Math.floor(a.length*.5)],p95:a[Math.floor(a.length*.95)],scale:sim.view.scale}
  }))
  await snap('saved')
  await press('p')
  assert.match(await page.locator('#entries').textContent(),/спасён|secure/)
  assert.deepEqual(errors,[])
  console.log('SOS, approach, reflections, rescue and log OK')
}finally{
  if(errors.length)console.error(errors)
  await browser.close()
}
