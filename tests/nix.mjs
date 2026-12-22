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
  const snap=id=>page.screenshot({path:'.tests/landings/nix-'+id+'.jpg',quality:94})
  const press=key=>page.keyboard.press(key)
  await page.goto('http://127.0.0.1:5173/')
  await page.waitForFunction(()=>window.sim?.flight.site.ready,null,{timeout:180000})
  await page.waitForSelector('#loading',{state:'detached',timeout:120000})
  await page.evaluate(()=>{
    const f=sim.flight
    f.world=2;f.selected=-1;f.p.set(0,0,24);f.v.setScalar(0)
  })
  const approach=async()=>{
    await press('j')
    await page.evaluate(()=>{
      const f=sim.flight,empty=new Set()
      for(let i=0;i<6000&&f.auto;i++)f.step(1/120,empty)
      if(f.auto)throw Error('Approach failed')
    })
    await page.waitForTimeout(800)
  }
  await approach()
  await press('r')
  await page.evaluate(()=>{
    const f=sim.flight,empty=new Set()
    for(let i=0;i<4400&&f.defense.phase!=='saved';i++){
      if(f.defense.warn&&f.defense.ready)f.scan()
      f.step(1/120,empty)
    }
    if(f.target.id!=='ice'||f.auto)throw Error('No passive lock')
  })
  await page.waitForTimeout(300)
  console.log(await page.locator('#navReadout').innerText())
  await approach()
  await snap('orbit')
  await press('l')
  await page.waitForFunction(()=>sim.flight.onNix)
  await page.waitForTimeout(1300)
  await snap('pad')
  await page.evaluate(()=>{
    window.intervals=[]
    let last=0
    function sample(now){
      if(last)window.intervals.push(now-last)
      last=now
      if(sim.flight.nix.range>300)requestAnimationFrame(sample)
    }
    requestAnimationFrame(sample)
  })
  await page.keyboard.down('w')
  await page.waitForFunction(()=>sim.flight.nix.range<2900)
  await snap('vent')
  await page.waitForFunction(()=>sim.flight.nix.range<200)
  await page.keyboard.up('w')
  await page.waitForTimeout(940)
  await snap('source')
  console.log(await page.evaluate(()=>({
    p50:intervals.sort((a,b)=>a-b)[Math.floor(intervals.length*.5)],p95:intervals[Math.floor(intervals.length*.95)],frames:intervals.length,
    range:sim.flight.nix.range,scale:sim.view.scale,tiles:sim.flight.site.tiles,
    hint:document.getElementById('navReadout').innerText
  })))
  await press('r')
  await page.waitForTimeout(200)
  await snap('received')
  await press('p')
  assert.match(await page.locator('#entries').textContent(),/Kepler/)
  await press('p')
  await press('l')
  await page.waitForFunction(()=>!sim.flight.landing)
  // Probe independent approaches at local noon and midnight.
  for(const sign of [-1,1]){
    await page.evaluate(sign=>{
      sim.reset()
      const f=sim.flight
      f.world=2
      f.selectSite(0)
      f.p.copy(f.target.p).normalize().multiplyScalar(sign*6).add(f.target.p)
      f.v.setScalar(0)
      if(!f.toggleLanding())throw Error('Independent landing failed')
      const empty=new Set()
      for(let i=0;i<740;i++)f.step(1/120,empty)
    },sign)
    await page.waitForTimeout(1700)
    await snap(sign>0?'night':'day')
  }
  assert.deepEqual(errors,[])
  console.log('Nix OK')
}finally{
  if(errors.length)console.error(errors)
  await browser.close()
}
