// Run with Vite on the Selen worktree port: node tests/selen-flight.mjs
// Captures orbital day/terminator/night/pole, descent, landing, low flight,
// cruise, dusk and night frames into .tests/selen/.
import {chromium} from 'playwright-core'
import assert from 'node:assert/strict'
import {mkdir} from 'node:fs/promises'

const url=process.env.SELEN_URL||'http://127.0.0.1:5186/'
const browser=await chromium.launch({channel:'chrome'})
try{
  const page=await browser.newPage({viewport:{width:1920,height:1080}})
  const errors=[]
  page.setDefaultTimeout(120000)
  page.on('pageerror',e=>errors.push(String(e)))
  page.on('console',e=>{
    if(e.type()==='error'){
      console.error(e.text().slice(-800))
      errors.push(e.text().slice(-800))
    }
  })
  await mkdir('.tests/selen',{recursive:true})
  await page.goto(url)
  await page.waitForFunction(()=>window.sim?.flight.site.ready)
  await page.waitForSelector('#loading',{state:'detached'})
  const snap=async name=>page.screenshot({path:'.tests/selen/'+name+'.jpg',quality:92})

  // Orbital approach and lighting views around Selen.
  const orbit=await page.evaluate(()=>{
    sim.reset()
    const f=sim.flight
    f.selectSite(f.signals.findIndex(s=>s.id==='nereidMoon'))
    f.autopilot()
    for(let i=0;i<7000&&f.auto;i++)f.step(1/120,new Set())
    if(f.auto||!f.target||f.target.id!=='nereidMoon')throw Error('Approach failed')
    return {p:f.p.toArray(),rot:f.rot.toArray(),target:f.target.p.toArray()}
  })
  await page.waitForTimeout(700)
  await snap('orbit-approach')

  const pose=async(cz,name)=>{
    await page.evaluate(({cz})=>{
      const f=sim.flight
      const target=f.target.p
      const sun=f.system.bodies[5].p.clone().sub(target).normalize()
      let tangent=f.p.clone().sub(target).normalize()
      tangent.addScaledVector(sun,-tangent.dot(sun))
      if(tangent.lengthSq()<1e-4)tangent.set(0,1,0).addScaledVector(sun,-sun.y)
      tangent.normalize()
      const r=sun.clone().multiplyScalar(cz).addScaledVector(tangent,Math.sqrt(Math.max(0,1-cz*cz))).normalize()
      const d=f.p.distanceTo(target)
      f.p.copy(target).addScaledVector(r,d)
      f.v.set(0,0,0)
      const fwd=f.p.clone().set(0,0,-1)
      f.rot.setFromUnitVectors(fwd,r.clone().negate())
    },{cz})
    await page.waitForTimeout(500)
    await snap(name)
  }
  await pose(.78,'orbit-day')
  await pose(-.015,'orbit-terminator')
  await pose(-.82,'orbit-night')
  await page.evaluate(()=>{
    const f=sim.flight
    const target=f.target.p
    const nx=f.p.clone().set(.94,.18,.29).normalize()
    const nz=nx.clone().cross(f.p.clone().set(-.12,1,.21)).normalize()
    const pole=nx.clone().cross(nz).normalize()
    const sun=f.system.bodies[5].p.clone().sub(target).normalize()
    const r=pole.addScaledVector(sun,.42).normalize()
    const d=f.p.distanceTo(target)
    f.p.copy(target).addScaledVector(r,d)
    f.v.set(0,0,0)
    const fwd=f.p.clone().set(0,0,-1)
    f.rot.setFromUnitVectors(fwd,r.clone().negate())
  })
  await page.waitForTimeout(500)
  await snap('orbit-pole')
  void orbit

  // Descent, landing, low flight, cruise, dusk and night.
  await page.evaluate(()=>sim.reset())
  await page.waitForTimeout(200)
  await page.evaluate(()=>{
    const f=sim.flight
    f.selectSite(f.signals.findIndex(s=>s.id==='nereidMoon'))
    f.autopilot()
    for(let i=0;i<7000&&f.auto;i++)f.step(1/120,new Set())
    if(f.auto||!f.target||f.target.id!=='nereidMoon')throw Error('Approach failed')
    if(!f.toggleLanding())throw Error('Missing landing')
    for(let i=0;i<560;i++)f.step(1/120,new Set())
  })
  await page.waitForTimeout(350)
  await snap('descent')
  await page.evaluate(()=>{
    const f=sim.flight
    for(let i=0;i<240;i++)f.step(1/120,new Set())
  })
  await page.waitForFunction(()=>sim.flight.site.tiles>0&&sim.flight.onGround)
  await page.waitForTimeout(1000)
  await snap('landing')
  await page.evaluate(()=>sim.view.rig.change(5))
  await page.waitForTimeout(350)
  await snap('landing-cockpit')
  await page.evaluate(()=>sim.view.rig.change(0))
  await page.mouse.wheel(0,-120)
  await page.waitForFunction(()=>sim.flight.surfaceMultiplier===1.5)
  await page.keyboard.down('w')
  await page.keyboard.down('Shift')
  await page.waitForTimeout(4200)
  const perf=await page.evaluate(async()=>{
    const f=sim.flight,arr=[]
    let then=performance.now()
    for(let i=0;i<70;i++){
      const now=await new Promise(requestAnimationFrame)
      if(i>4)arr.push(now-then)
      then=now
    }
    arr.sort((a,b)=>a-b)
    return {p50:arr[Math.floor(arr.length*.5)],p95:arr[Math.floor(arr.length*.95)],tiles:f.site.tiles,
      clearance:f.surface.clearance,scale:sim.view.scale,pos:f.surface.position.toArray()}
  })
  console.log('low flight',perf)
  await snap('low-flight')
  await page.waitForTimeout(2200)
  await snap('low-flight-far')
  await page.keyboard.up('Shift')
  await page.keyboard.up('w')
  await page.keyboard.down('b')
  await page.waitForFunction(()=>sim.flight.surface.cruise===1)
  await page.waitForTimeout(400)
  await snap('high-cruise')
  await page.keyboard.up('b')
  await page.waitForFunction(()=>sim.flight.surface.cruise===0&&sim.flight.site.tiles>0)
  await page.waitForTimeout(600)
  await snap('return')
  for(const [name,limit] of [['dusk',.05],['night',-.34]]){
    const elevation=await page.evaluate(limit=>{
      const f=sim.flight,go=new Set(['KeyB']),stop=new Set()
      const sun=()=>f.system.bodies[5].p.clone().sub(f.p).normalize()
        .dot(f.p.clone().sub(f.target.p).normalize())
      for(let i=0;i<120*90;i++){
        f.step(1/120,go)
        if(i>360&&sun()<=limit+.08)break
      }
      for(let i=0;i<380;i++)f.step(1/120,stop)
      f.surface.position.y=333
      return sun()
    },limit)
    console.log(name,'cos zenith',elevation)
    await page.waitForTimeout(1400)
    await snap('surface-'+name)
  }
  await page.keyboard.press('l')
  await page.evaluate(()=>{
    const f=sim.flight,keys=new Set()
    for(let i=0;i<510;i++)f.step(1/120,keys)
    if(f.landing)throw Error('Launch failed')
  })
  await page.waitForTimeout(400)
  await snap('launch')
  assert.deepEqual(errors,[])
}finally{await browser.close()}
