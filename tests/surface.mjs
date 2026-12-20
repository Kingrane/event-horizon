import {chromium} from 'playwright-core'
import assert from 'node:assert/strict'
import {mkdir} from 'node:fs/promises'
const browser=await chromium.launch({channel:'chrome'})
try{
  const page=await browser.newPage({viewport:{width:1366,height:768}})
  const errors=[]
  page.on('pageerror',err=>errors.push(err.message))
  page.on('console',e=>{if(e.type()==='error')errors.push(e.text().slice(0,400))})
  await mkdir('.tests',{recursive:true})
  await page.goto('http://127.0.0.1:5173/')
  await page.waitForFunction(()=>window.sim?.flight.site.ready,null,{timeout:100000})
  await page.evaluate(()=>{
    sim.reset()
    const f=sim.flight
    f.selectSite(9);f.autopilot()
    const keys=new Set()
    for(let i=0;i<3200&&f.auto;i++)f.step(1/120,keys)
    if(!f.toggleLanding())throw Error('Approach failed')
    for(let i=0;i<3100;i++)f.step(1/120,keys)
  })
  await page.waitForSelector('#loading',{state:'detached'})
  await page.mouse.move(640,350)
  await page.mouse.wheel(0,-100)
  await page.waitForFunction(()=>sim.flight.surfaceMultiplier===1.5)
  await page.keyboard.down('Space')
  await page.keyboard.down('w')
  await page.keyboard.down('Shift')
  await page.waitForFunction(()=>sim.flight.surface?.clearance>160)
  await page.keyboard.up('Space')
  await page.waitForFunction(()=>sim.flight.surface.position.z< -1800)
  await page.screenshot({path:'.tests/surface.jpg',quality:94})
  const result=await page.evaluate(()=>{
    const s=sim.flight.surface
    return {position:s.position.toArray(),speed:s.velocity.length(),clearance:s.clearance}
  })
  console.log(result)
  assert.ok(result.speed>1100&&result.clearance>=0)
  await page.keyboard.up('w')
  await page.keyboard.up('Shift')
  if(process.argv.includes('--stream')){
    const log=await page.evaluate(async()=>{
      const f=sim.flight, keys=new Set(['KeyW','ShiftLeft'])
      const samples=[]
      for(let leg=0;leg<12;leg++){
        for(let i=0;i<420;i++)f.step(1/120,keys)
        await new Promise(resolve=>requestAnimationFrame(resolve))
        const s=f.surface
        samples.push([s.position.z,s.clearance,f.site.tiles])
      }
      return samples
    })
    console.log('Stream',log.at(-1))
    assert.ok(log.at(-1)[0]<-60000&&log.every(([,height,count])=>height>=0&&count===25))
    await page.waitForTimeout(1200)
    await page.screenshot({path:'.tests/rime-stream.jpg',quality:94})
  }
  await page.keyboard.press('l')
  await page.waitForFunction(()=>sim.flight.landing?.rising)
  await page.evaluate(()=>{for(let i=0;i<2100;i++)sim.flight.step(1/120,new Set())})
  assert.equal(await page.evaluate(()=>sim.flight.landing),null)
  await page.waitForFunction(()=>sim.flight.site.tiles===0)
  if(process.argv.includes('--disk')){
    await page.evaluate(()=>sim.reset())
    await page.keyboard.press('h')
    // Sweep across the former hard cutoff |h0|=.09 at constant radius.
    for(const h of [.091,.089,.03,.004,-.004,-.03]){
      await page.evaluate(h=>{
        const f=sim.flight
        const n=f.p.clone().set(-.117,1,.042).normalize()
        const tangent=f.p.clone().set(0,0,1).projectOnPlane(n).normalize()
        f.p.copy(tangent).multiplyScalar(Math.sqrt(1-h*h)).addScaledVector(n,h).multiplyScalar(5*f.radiusUnit)
        f.v.setScalar(0)
      },h)
      await page.waitForTimeout(500)
      await page.screenshot({path:'.tests/disk-height-'+h+'.jpg',quality:90})
    }
  }
  assert.deepEqual(errors,[])
}finally{await browser.close()}
