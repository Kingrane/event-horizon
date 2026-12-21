// Run with Vite on port 5185: node tests/ochre-flight.mjs
import {chromium} from 'playwright-core'
import assert from 'node:assert/strict'
import {mkdir} from 'node:fs/promises'
const browser=await chromium.launch({channel:'chrome'})
try{
  const page=await browser.newPage({viewport:{width:1920,height:1080}})
  const errors=[]
  page.setDefaultTimeout(120000)
  page.on('pageerror',e=>errors.push(String(e)))
  page.on('console',e=>{if(e.type()==='error')errors.push(e.text().slice(-1200))})
  await mkdir('.tests/ochre',{recursive:true})
  await page.goto('http://127.0.0.1:5185/')
  await page.waitForFunction(()=>window.sim?.flight.site.ready)
  await page.waitForSelector('#loading',{state:'detached'})
  await page.evaluate(()=>sim.view.setQuality(3))
  const snap=name=>page.screenshot({path:`.tests/ochre/${name}.jpg`,quality:90})
  const frames=async label=>{
    const r=await page.evaluate(async()=>{
      const f=sim.flight,arr=[]
      let then=performance.now()
      for(let i=0;i<70;i++){
        const now=await new Promise(requestAnimationFrame)
        if(i>2)arr.push(now-then)
        then=now
      }
      arr.sort((a,b)=>a-b)
      return [arr[Math.floor(arr.length*.5)],arr[Math.floor(arr.length*.95)],sim.view.scale,f.site.tiles]
    })
    console.log(label,'p50/p95/scale/tiles',r)
  }
  await page.evaluate(()=>{
    sim.reset()
    const f=sim.flight
    f.selectSite(f.signals.findIndex(s=>s.id==='ochre'))
    f.autopilot()
    for(let i=0;i<7000&&f.auto;i++)f.step(1/120,new Set())
    if(f.auto||f.target?.id!=='ochre')throw Error('Approach failed')
  })
  await page.waitForTimeout(700)
  await snap('orbit')
  await page.evaluate(()=>{
    const f=sim.flight
    if(!f.toggleLanding())throw Error('Landing refused')
    for(let i=0;i<180;i++)f.step(1/120,new Set())
  })
  await page.waitForTimeout(250)
  await snap('descent')
  await page.evaluate(()=>{
    const f=sim.flight
    for(let i=0;i<700;i++)f.step(1/120,new Set())
    const keys=new Set(['KeyW'])
    for(let i=0;i<2;i++)f.step(1/120,keys)
    f.surface.velocity.set(0,0,0)
  })
  await page.waitForFunction(()=>sim.flight.landing?.pilot&&sim.flight.site.tiles>0)
  await page.waitForTimeout(900)
  await snap('landed')
  await frames('low')
  await page.keyboard.down('w')
  await page.waitForTimeout(1800)
  await snap('low-fly')
  await frames('low-fly')
  await page.keyboard.up('w')
  await page.waitForTimeout(400)
  // Mid altitude across the storm front.
  await page.evaluate(()=>{const s=sim.flight.surface;s.position.y=1300;s.velocity.setScalar(0)})
  await page.waitForTimeout(700)
  await snap('mid')
  await page.evaluate(()=>{const s=sim.flight.surface;s.position.y=2500;s.velocity.setScalar(0)})
  await page.waitForTimeout(700)
  await snap('between')
  // Above the two decks.
  await page.evaluate(()=>{const s=sim.flight.surface;s.position.y=4200;s.velocity.setScalar(0)})
  await page.waitForTimeout(700)
  await snap('high')
  await frames('high')
  // Cockpit overhead.
  await page.evaluate(()=>{const s=sim.flight.surface;s.position.y=420;s.velocity.setScalar(0);sim.view.rig.change(5)})
  await page.waitForTimeout(700)
  await snap('cockpit')
  await page.evaluate(()=>sim.view.rig.change(0))
  await page.waitForTimeout(300)
  // Orbit camera over the deck.
  await page.evaluate(()=>{const s=sim.flight.surface;s.position.y=2600;s.velocity.setScalar(0);sim.view.rig.change(1)})
  await page.waitForTimeout(700)
  await snap('orbital-cam')
  await page.evaluate(()=>sim.view.rig.change(0))
  await page.waitForTimeout(300)
  // Terminator and night on the deck.
  for(const [name,limit] of [['dusk',.025],['night',-.34]]){
    const elevation=await page.evaluate(limit=>{
      const f=sim.flight,go=new Set(['KeyB']),stop=new Set()
      const sun=()=>f.system.bodies[5].p.clone().sub(f.p).normalize()
        .dot(f.p.clone().sub(f.target.p).normalize())
      for(let i=0;i<120*90;i++){
        f.step(1/120,go)
        if(i>360&&sun()<=limit+.08)break
      }
      for(let i=0;i<380;i++)f.step(1/120,stop)
      f.surface.position.y=1000
      return sun()
    },limit)
    console.log(name,'cos zenith',elevation)
    await page.waitForTimeout(1200)
    await snap(name)
    await page.evaluate(()=>{const s=sim.flight.surface;s.position.y=1200})
    await page.waitForTimeout(400)
    await snap(name+'-mid')
  }
  // Launch back to space above the day side.
  await page.evaluate(()=>{
    sim.reset()
    const f=sim.flight
    f.selectSite(f.signals.findIndex(s=>s.id==='ochre'))
    f.autopilot()
    for(let i=0;i<7000&&f.auto;i++)f.step(1/120,new Set())
    if(!f.toggleLanding())throw Error('Landing refused')
    for(let i=0;i<880;i++)f.step(1/120,new Set())
    const keys=new Set(['KeyW'])
    for(let i=0;i<2;i++)f.step(1/120,keys)
    f.surface.velocity.set(0,0,0)
  })
  await page.waitForFunction(()=>sim.flight.landing?.pilot&&sim.flight.site.tiles>0)
  await page.waitForTimeout(400)
  await page.keyboard.press('l')
  await page.evaluate(()=>{
    const f=sim.flight,keys=new Set()
    for(let i=0;i<540;i++)f.step(1/120,keys)
    if(f.landing)throw Error('Launch failed')
  })
  await page.waitForTimeout(900)
  await snap('orbit-day')
  const place=(kind)=>{
    return page.evaluate(kind=>{
      const f=sim.flight,b=f.system.bodies[f.selected],star=f.system.bodies[5]
      const dir=b.p.clone().sub(star.p).normalize()
      const perp=dir.clone().cross(f.p.clone().set(0,1,0)).normalize()
      const off=kind==='day'?dir.clone().negate():kind==='night'?dir:perp
      f.p.copy(b.p).addScaledVector(off,b.radius*(kind==='term'?3.4:3.8))
      f.v.set(0,0,0);f.auto=false;f.tracking=false;f.stabilised=true;f.orbit=false
      const fwd=f.p.clone().set(0,0,-1).applyQuaternion(f.rot)
      const look=b.p.clone().sub(f.p).normalize()
      f.rot.premultiply(f.rot.clone().setFromUnitVectors(fwd,look))
    },kind)
  }
  for(const kind of ['day','term','night']){
    await place(kind)
    await page.waitForTimeout(450)
    await snap('space-'+kind)
  }
  const stormDot=await page.evaluate(()=>{
    const f=sim.flight,b=f.system.bodies[f.selected],star=f.system.bodies[5]
    const sunW=star.p.clone().sub(b.p).normalize()
    const cs=[[.86,-.30,.42],[-.52,.26,.81],[-.20,-.42,-.88],[.30,.47,-.83]]
    let best=null,bd=-2
    for(const c of cs){
      const l=Math.hypot(c[0],c[1],c[2]),x=c[0]/l,y=c[1]/l,z=c[2]/l
      const a=f.clock*.013,ca=Math.cos(a),sa=Math.sin(a)
      const n=b.p.clone().set(ca*x+sa*z,y,-sa*x+ca*z)
      const d=n.dot(sunW)
      if(d>bd){bd=d;best=n.clone()}
    }
    f.p.copy(b.p).addScaledVector(best,b.radius*3.0)
    f.v.set(0,0,0);f.auto=false;f.tracking=false;f.stabilised=true;f.orbit=false
    const fwd=f.p.clone().set(0,0,-1).applyQuaternion(f.rot)
    const look=b.p.clone().sub(f.p).normalize()
    f.rot.premultiply(f.rot.clone().setFromUnitVectors(fwd,look))
    return bd
  })
  console.log('storm sun dot',stormDot)
  await page.waitForTimeout(450)
  await snap('space-storm')
  assert.deepEqual(errors,[])
  console.log('errors: none')
}finally{await browser.close()}
