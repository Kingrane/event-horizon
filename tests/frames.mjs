import {chromium} from 'playwright-core'
import {mkdir} from 'node:fs/promises'
import {MASS} from '../src/scale.ts'
const browser=await chromium.launch({channel:'chrome',headless:true})
const page=await browser.newPage({viewport:{width:1480,height:860}})
const failures=[]
page.on('pageerror',err=>failures.push(err.message))
page.on('console',e=>{if(e.type()==='error')failures.push(e.text().slice(0,1200))})
try {
  await mkdir('.tests',{recursive:true})
  await page.goto('http://127.0.0.1:5173/')
  await page.waitForFunction(()=>window.sim!==undefined,null,{timeout:60000})
  await page.waitForTimeout(500)
  // Allow the full-resolution stellar atlas to replace the startup preview.
  await page.evaluate(async()=>{for(let i=0;i<24;i++)await new Promise(requestAnimationFrame)})
  for(const name of process.argv.slice(2)){
    await page.evaluate(({name,r})=>{
      const {view,reset}=sim
      reset()
      const f=sim.flight,v=view.rig
      const scalar=Number(name.replace(/[^0-9.]/g,''))||0
      view.setView(name.startsWith('alt')?2:1)
      if(['eos','nereid','cirrus','valkyrie','rime','ochre'].includes(name)){
        f.selected=['eos','nereid','cirrus','valkyrie','rime','ochre'].indexOf(name)+5
        const dir=f.target.p.clone().sub(f.p).normalize()
        f.p.copy(f.target.p).addScaledVector(dir,-f.target.stop)
        f.escort=f.selected
        f.rot.setFromUnitVectors(f.v.clone().set(0,0,-1),dir)
      }
      if(name.startsWith('land')){
        f.selected=9
        f.autopilot()
        for(let i=0;i<4200&&f.auto;i++)f.step(1/120,new Set())
        if(!f.toggleLanding())throw Error('Landing refused')
        for(let i=0;i<scalar*120;i++)f.step(1/120,new Set())
      }
      if(name==='rimeDay'){
        f.selected=9
        const dir=f.target.p.clone().sub(f.system.bodies[5].p).normalize()
        dir.y+=.62
        dir.normalize()
        f.p.copy(f.target.p).addScaledVector(dir,-f.target.stop)
        f.escort=9
        f.rot.setFromUnitVectors(f.v.clone().set(0,0,-1),dir)
      }
      if(name.startsWith('shadow')){
        f.selected=1
        const radial=f.target.p.clone().normalize()
        const tangent=radial.clone().cross(f.v.clone().set(0,1,0)).normalize()
        f.p.copy(f.target.p).addScaledVector(radial,55).addScaledVector(tangent,scalar)
        f.escort=1
        f.rot.setFromUnitVectors(f.v.clone().set(0,0,-1),radial.negate())
      }
      if(name.startsWith('lyra')){
        f.selected=1
        const dir=f.v.clone().set(.32,name==='lyraBelow'?.51:-.9,-1).normalize()
        f.p.copy(f.target.p).addScaledVector(dir,-94)
        f.escort=1
        f.rot.setFromUnitVectors(f.v.clone().set(0,0,-1),dir)
      }
      if(name==='supernova'){
        f.world=1;f.selected=5;f.p.copy(f.target.p);f.step(1/120,new Set())
        f.transit=f.crossing;f.step(1/120,new Set())
        if(f.world!==6)throw Error('Supernova entrance failed')
      }
      if(name.startsWith('quasar')){
        f.world=1;f.selected=4;f.p.copy(f.target.p);f.step(1/120,new Set())
        f.transit=f.crossing;f.step(1/120,new Set())
        if(f.world!==5)throw Error('Quasar entrance failed')
        if(name==='quasarDust')f.p.set(-176,30,69)
        if(name==='quasarJet')f.p.set(8,62,-4)
        if(name==='quasarLow')f.p.set(9,12,53)
        if(name!=='quasar')f.rot.setFromUnitVectors(f.v.clone().set(0,0,-1),f.p.clone().normalize().negate())
      }
      if(name==='quasarBack')f.rot.setFromUnitVectors(f.v.clone().set(0,0,-1),f.p.clone().normalize())
      if(name==='galaxy')f.rot.setFromAxisAngle(f.v.clone().set(0,1,0),-1.08)
      if(/^(ref|alt|dive)/.test(name))f.p.set(0,0,r*scalar)
      if(name.startsWith('skim')||name.startsWith('under')||name.startsWith('above')){
        const h=name.startsWith('above')?2.45:name.startsWith('under')?-.31:.095
        f.p.set(0,(h-scalar*.042)*r,scalar*r)
        f.rot.setFromAxisAngle(f.v.clone().set(1,0,0),-.043-(h>1?.32:0))
      }
      if(/^(w|tunnel|out|new)/.test(name)){
        const key=new Set(['KeyB'])
        for(let i=0;i<4000&&!f.transit;i++)f.step(1/120,key)
        if(name.startsWith('tunnel'))f.transit=scalar
        else{
          f.transit=f.crossing;f.step(1/120,new Set())
          f.w=scalar-1
          if(name.startsWith('weave')){
            view.setQuality(3)
            f.rot.setFromUnitVectors(f.v.clone().set(0,0,-1),f.v.clone().set(-.68,.37,-1).normalize())
          }
          if(name.startsWith('walk'))f.p.set(0,0,-5)
          if(name.startsWith('wing')){
            f.p.set(1,-.5,-3)
            f.rot.setFromAxisAngle(f.v.clone().set(0,1,0),.75)
          }
          if(name.startsWith('out')){
            f.p.copy(f.target.p);f.step(1/120,new Set());f.transit=scalar
          }
          if(name.startsWith('new')){
            f.world=2;f.selected=-1
            f.p.set(0,0,scalar||24)
            if(name==='newPole')f.p.set(4.4,10,3.6)
            if(name==='newEdge')f.p.set(0,-4.32,12)
            f.rot.setFromUnitVectors(f.v.clone().set(0,0,-1),f.p.clone().normalize().negate())
          }
        }
      }
      f.v.setScalar(0)
      v.follow.copy(f.rot)
    },{name,r:MASS})
    await page.keyboard.press('h')
    await page.waitForTimeout(940)
    if(name==='shadowFlight'){
      await page.evaluate(()=>{sim.flight.thrustIndex=5;sim.view.setQuality(3)})
      await page.keyboard.down('d')
      const flight=await page.evaluate(async()=>{
        const f=sim.flight,start=f.p.clone(),begin=performance.now()
        let frames=0
        while(performance.now()-begin<4900){
          await new Promise(requestAnimationFrame)
          frames++
        }
        return {distance:start.distanceTo(f.p),fps:1000*frames/(performance.now()-begin)}
      })
      await page.keyboard.up('d')
      console.log(flight)
      if(flight.distance<45)throw Error('Failed to cross Lyra shadow')
    }
    if(name.startsWith('weave')){
      await page.keyboard.down('w')
      await page.keyboard.down('x')
      const run=await page.evaluate(async()=>{
        const f=sim.flight,start=f.p.clone(),w=f.w
        const frame=()=>new Promise(requestAnimationFrame)
        const begin=await frame()
        let t=begin,count=0
        while(t-begin<3100){t=await frame();count++}
        return {fps:1000*count/(t-begin),travel:start.distanceTo(f.p),w:[w,f.w],world:f.world}
      })
      await page.keyboard.up('x')
      await page.keyboard.up('w')
      console.log(run)
      if(run.world!==1||run.travel<1||run.w[1]<=run.w[0])throw Error('Continuum input failed')
    }
    if(name==='quasarFly'){
      await page.keyboard.down('w')
      const run=await page.evaluate(async()=>{
        const f=sim.flight,start=f.p.clone(),frames=[]
        let last=await new Promise(requestAnimationFrame)
        const begin=last
        while(last-begin<2400){
          const now=await new Promise(requestAnimationFrame)
          frames.push(now-last);last=now
        }
        frames.sort((a,b)=>a-b)
        return {travel:f.p.distanceTo(start),world:f.world,count:frames.length,p50:frames[Math.floor(frames.length*.5)],p95:frames[Math.floor(frames.length*.95)]}
      })
      await page.keyboard.up('w')
      console.log(run)
      if(run.world!==5||!(run.travel>0))throw Error('Quasar flight failed')
    }
    await page.screenshot({path:'.tests/'+name+'.jpg',quality:94})
    if(failures.length)throw Error(failures[0])
  }
}finally{await browser.close();if(failures.length)console.log(failures[0])}
