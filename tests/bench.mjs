import {chromium} from 'playwright-core'
import {writeFile} from 'node:fs/promises'
import assert from 'node:assert/strict'
const browser=await chromium.launch({channel:'chrome',headless:true})
const page=await browser.newPage({viewport:{width:1920,height:1080}})
const errors=[]
page.on('pageerror',e=>errors.push(String(e)))
page.on('console',e=>{if(e.type()==='error')errors.push(e.text())})
const results=[]
try{
  await page.goto('http://127.0.0.1:5173/')
  await page.waitForFunction(()=>window.sim!==undefined,null,{timeout:60000})
  await page.keyboard.press('g')
  const hardware=await page.evaluate(()=>{
    const gl=document.querySelector('canvas').getContext('webgl2')
    const info=gl.getExtension('WEBGL_debug_renderer_info')
    sim.view.setQuality(3)
    return info && gl.getParameter(info.UNMASKED_RENDERER_WEBGL)
  })
  console.log(hardware)
  assert.ok(hardware && !/swiftshader|llvmpipe|software|basic render/i.test(hardware),'Hardware acceleration required')
  await page.waitForTimeout(1400)
  async function measure(name,ms){
    const row=await page.evaluate(ms=>new Promise(resolve=>{
      const intervals=[],gpu=[]
      let start=0,previous=0
      function frame(t){
        if(!start)start=t
        if(previous)intervals.push(t-previous)
        previous=t
        const current=sim.view.diagnostics.snapshot
        if(current.gpu && current.gpu!=='n/a')gpu.push(parseFloat(current.gpu))
        if(t-start<ms){requestAnimationFrame(frame);return}
        intervals.sort((a,b)=>a-b)
        const pct=p=>+intervals[Math.floor(intervals.length*p)].toFixed(2)
        resolve({...current,mean:+((t-start)/intervals.length).toFixed(2),
          position:sim.flight.p.toArray(),velocity:sim.flight.v.length(),frames:intervals.length,fps:+(1000*intervals.length/(t-start)).toFixed(1),p50:pct(.50),p95:pct(.95),p99:pct(.99),
          gpuMedian:gpu.length?gpu.sort((a,b)=>a-b)[Math.floor(gpu.length/2)]:null})
      }
      requestAnimationFrame(frame)
    }),ms)
    console.log(name,JSON.stringify(row))
    results.push({name,ms,...row})
  }
  await page.keyboard.down('w')
  await measure('cruise',6000)
  await page.keyboard.up('w')
  await page.evaluate(()=>sim.reset())
  await page.keyboard.down('Shift')
  await measure('boost',3800)
  await page.keyboard.up('Shift')
  await page.keyboard.down('b')
  await measure('transfer',5800)
  await page.waitForFunction(()=>sim.flight.transit>0)
  await page.keyboard.up('b')
  await measure('horizon',7000)
  await measure('weave',6000)
  await page.waitForFunction(()=>sim.flight.world===7)
  await page.keyboard.press('j')
  await page.waitForFunction(()=>sim.flight.world===1)
  await page.keyboard.down('w')
  await page.keyboard.down('x')
  await measure('continuum',3100)
  await page.keyboard.up('x')
  await page.keyboard.up('w')
  assert.equal(await page.evaluate(()=>sim.flight.world),1)
  await page.keyboard.press('j')
  await page.waitForFunction(()=>sim.flight.world===2)
  await measure('pulsar',4000)
  for(const [world,name,key] of [[3,'inversion','z'],[4,'vault','x']]){
    // Fast-forward a real first crossing, then let normal input and RAF
    // take us through both gates. Keep first-use compilation out of flight.
    await page.evaluate(world=>{
      sim.reset()
      const f=sim.flight,b=new Set(['KeyB']),idle=new Set()
      while(f.world===0 && f.clock<30) f.step(1/120,f.transit?idle:b)
      if(f.world!==7)throw Error('Missing Tesseract')
      f.autopilot()
      for(let i=0;i<2400&&f.world===7;i++)f.step(1/120,idle)
      if(f.world!==1)throw Error('Missing Continuum')
      f.selected=world-1
    },world)
    await page.keyboard.down(key)
    await page.waitForFunction(()=>Math.abs(sim.flight.w)>.58)
    await page.keyboard.up(key)
    await page.keyboard.press('j')
    await page.waitForFunction(w=>sim.flight.world===w,world)
    await page.waitForTimeout(500)
    await page.screenshot({path:'.tests/'+name+'.jpg',quality:94})
    await page.keyboard.press('j')
    await measure(name,3200)
    await page.waitForFunction(()=>sim.flight.transit>0)
    await measure(name+' return',4200)
    await page.waitForFunction(()=>sim.flight.world===0)
  }
  for(const [name,index] of [['station',0],['rings',1],['magma',2],['rocks',3],['sable',4]]){
    await page.evaluate(index=>{
      sim.reset()
      const f=sim.flight
      f.selected=index
      const dir=f.target.p.clone().sub(f.p).normalize()
      f.p.copy(f.target.p).addScaledVector(dir,-f.target.stop)
      f.escort=index
      f.rot.setFromUnitVectors(f.p.clone().set(0,0,-1),dir)
      sim.view.rig.follow.copy(f.rot)
    },index)
    await page.waitForTimeout(380)
    await measure(name,3000)
  }
  await page.evaluate(()=>{
    sim.reset()
    sim.flight.p.set(0,0,9.5*sim.flight.radiusUnit)
    sim.view.rig.change(1)
    sim.view.rig.azimuth=.56
    sim.view.rig.altitude=.23
    sim.view.rig.zoom=.55
  })
  await page.waitForTimeout(550)
  await measure('close',5000)
  for(const height of [.09,-.09]){
    await page.evaluate(h=>{
      sim.reset()
      const f=sim.flight
      f.p.set(0,h-6*.042,6).multiplyScalar(f.radiusUnit)
      f.rot.setFromAxisAngle(f.v.clone().set(1,0,0),.042)
      if(h<0)f.rot.multiply(f.rot.clone().set(0,0,1,0))
      sim.view.rig.follow.copy(f.rot)
    },height)
    await page.keyboard.down('w')
    await measure(height>0?'skimming':'underside',3500)
    await page.keyboard.up('w')
  }
  await page.evaluate(()=>sim.reset())
  await page.evaluate(()=>{
    sim.view.rig.change(0)
    sim.flight.p.set(0,0,6*sim.flight.radiusUnit)
    sim.flight.toggleOrbit()
  })
  await measure('inner orbit',6500)
  await page.evaluate(()=>sim.view.setQuality(2))
  await measure('balanced orbit',5000)
  await page.evaluate(()=>sim.view.setQuality(1))
  await measure('performance orbit',5000)
  await page.evaluate(()=>sim.view.setQuality(0))
  await measure('adaptive orbit',Number(process.env.SOAK_SECONDS||75)*1000)
  assert.ok(await page.evaluate(()=>Math.abs(sim.flight.p.length()/sim.flight.radiusUnit-6)<.2))
  assert.deepEqual(errors,[])
  await writeFile('tests/benchmark.json', JSON.stringify({hardware,browser:browser.version(),results},null,2))
}finally{
  console.log(errors)
  await browser.close()
}
