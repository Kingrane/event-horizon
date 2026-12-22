// Run with Vite. Advance cruise and descent on the simulation clock, then let
// the real worker, input loop and GPU take over for each landing.
import {chromium} from 'playwright-core'
import assert from 'node:assert/strict'
import {mkdir} from 'node:fs/promises'
const browser=await chromium.launch({channel:'chrome'})
try{
  const page=await browser.newPage({viewport:{width:1920,height:1080}})
  const errors=[]
  page.on('pageerror',e=>errors.push(String(e)))
  page.on('console',e=>{if(e.type()==='error')errors.push(e.text().slice(-800))})
  await mkdir('.tests/landings',{recursive:true})
  await page.goto('http://127.0.0.1:5173/')
  await page.waitForFunction(()=>window.sim?.flight.site.ready,null,{timeout:120000})
  await page.waitForSelector('#loading',{state:'detached',timeout:120000})
  const snap=id=>page.screenshot({path:'.tests/landings/'+id+'.jpg',quality:92})
  const weather=process.argv.includes('--weather')
  const ids=process.argv.includes('--profiles')?['vela','rime','ochre','nereidMoon','prism']:weather&&!process.argv.includes('--all')?['nereid']:['prism','ice','lyraMoon1','lyraMoon2','lyraMoon3','nereidMoon','nereid']
  for(const id of ids){
    const explore=weather&&id==='nereid'
    await page.evaluate(id=>{
      sim.reset()
      const f=sim.flight
      f.world=['prism','ice'].includes(id)?2:0
      if(f.world===2)f.p.set(0,0,24)
      f.selectSite(f.signals.findIndex(s=>s.id===id))
      f.autopilot()
      const keys=new Set()
      for(let i=0;i<7200&&f.auto;i++)f.step(1/120,keys)
      if(f.auto||!f.target||f.target.id!==id)throw Error('Approach failed '+id)
    },id)
    await page.waitForTimeout(500)
    await snap(id+'-orbit')
    await page.keyboard.press('l')
    await page.evaluate(()=>{
      const f=sim.flight
      if(!f.landing)throw Error('Missing landing')
      const keys=new Set()
      for(let i=0;i<760;i++)f.step(1/120,keys)
    })
    await page.waitForFunction(()=>sim.flight.site.tiles>0&&sim.flight.onGround)
    await page.waitForTimeout(800)
    await snap(id)
    await page.mouse.wheel(0,-120)
    await page.waitForFunction(()=>sim.flight.surfaceMultiplier===1.5)
    if(id==='prism'||id==='vela'||explore){
      await page.evaluate(()=>sim.view.rig.change(5))
      await page.waitForTimeout(300)
      await snap(id+'-cockpit')
      await page.evaluate(()=>sim.view.rig.change(0))
    }
    await page.keyboard.down('w')
    if(explore)await page.keyboard.down('Space')
    const data=await page.evaluate(async weather=>{
      const f=sim.flight,arr=[]
      let then=performance.now()
      for(let i=0;i<(weather?180:32);i++){
        const now=await new Promise(requestAnimationFrame)
        if(i>4)arr.push(now-then)
        then=now
      }
      arr.sort((a,b)=>a-b)
      return [f.site.tiles,f.surface.clearance,sim.view.scale,arr[Math.floor(arr.length*.5)],arr[Math.floor(arr.length*.95)]]
    },explore||id==='lyraMoon2')
    console.log(id,'tiles / clearance / scale / p50 / p95',data)
    assert.ok(data[0]>0&&data[0]<=25&&data[1]>=0)
    await page.keyboard.up('w')
    if(explore){
      await page.keyboard.up('Space')
      for(const [name,y] of [['sea',420],['cloud',2100],['above',4400]]){
        await page.evaluate(y=>{const p=sim.flight.surface;p.position.y=y;p.velocity.setScalar(0)},y)
        await page.waitForTimeout(520)
        await snap(id+'-'+name)
      }
      await page.keyboard.down('b')
      await page.waitForFunction(()=>sim.flight.surface.cruise===1)
      await snap(id+'-high')
      await page.keyboard.up('b')
      await page.waitForFunction(()=>sim.flight.surface.cruise===0)
      await snap(id+'-return')
      // Advance the same cruise mode to the next terminator and the dark side.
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
        console.log(name,'cosine of zenith angle',elevation)
        await page.waitForTimeout(1400)
        await snap(id+'-'+name)
      }
    }
    await page.keyboard.press('l')
    await page.evaluate(()=>{
      const f=sim.flight,keys=new Set()
      for(let i=0;i<510;i++)f.step(1/120,keys)
      if(f.landing)throw Error('Launch failed')
    })
    assert.deepEqual(errors,[])
  }
}finally{await browser.close()}
