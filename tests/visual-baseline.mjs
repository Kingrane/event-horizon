import {chromium} from 'playwright-core'
import {mkdir} from 'node:fs/promises'
import assert from 'node:assert/strict'
import {MASS} from '../src/scale.ts'
const browser=await chromium.launch({channel:'chrome'})
const page=await browser.newPage({viewport:{width:1920,height:1080}})
const failures=[]
page.on('pageerror',e=>failures.push(e.message))
page.on('console',e=>{if(e.type()==='error')failures.push(e.text().slice(0,2000))})
try{
  await mkdir('.tests/compare',{recursive:true})
  await page.goto('http://127.0.0.1:5173/')
  await page.waitForFunction(()=>window.sim!==undefined,null,{timeout:120000})
  console.log(await page.evaluate(()=>{
    const gl=document.querySelector('canvas').getContext('webgl2')
    const ext=gl.getExtension('WEBGL_debug_renderer_info')
    return ext?gl.getParameter(ext.UNMASKED_RENDERER_WEBGL):'Unknown GPU'
  }))
  const frames=n=>page.evaluate(async n=>{while(n--)await new Promise(requestAnimationFrame)},n)
  await frames(30)
  const shots=process.argv.slice(2)
  for(const name of shots.length?shots:['approach','lyra','skim','under','eos','rime','flight']){
    for(const mode of ['High','Ultra']){
      await page.evaluate(({name,r,mode})=>{
        sim.reset()
        const quality=document.getElementById('quality')
        quality.selectedIndex=mode==='Ultra'?4:3
        quality.dispatchEvent(new Event('change'))
        const f=sim.flight
        if(name==='skim'||name==='under')f.p.set(0,((name==='skim'?.095:-.31)-5*.042)*r,5*r)
        if(['lyra','eos','rime','flight'].includes(name)){
          f.selected=name==='eos'?5:name==='rime'?9:1
          const body=f.target,radial=body.p.clone().normalize()
          const dir=body.p.clone().sub(f.p).normalize()
          if(name==='flight'||name==='lyra'){
            const tangent=radial.clone().cross(f.v.clone().set(0,1,0)).normalize()
            f.p.copy(body.p).addScaledVector(radial,55).addScaledVector(tangent,name==='flight'?0:20)
            dir.copy(radial).negate()
          }else f.p.copy(body.p).addScaledVector(dir,-body.stop)
          f.escort=f.selected
          f.rot.setFromUnitVectors(f.v.clone().set(0,0,-1),dir)
        }
        f.thrustIndex=5
      },{name,r:MASS,mode})
      await page.keyboard.press('h')
      await frames(18)
      await page.waitForTimeout(1000)
      if(name==='flight'){
        await page.keyboard.down('d')
        console.log(mode,await page.evaluate(async()=>{
          const f=sim.flight,start=f.p.clone(),samples=[]
          let t=await new Promise(requestAnimationFrame),begin=t
          while(t-begin<4900){
            const now=await new Promise(requestAnimationFrame)
            samples.push(now-t);t=now
          }
          samples.sort((a,b)=>a-b)
          const pct=p=>samples[Math.floor(samples.length*p)].toFixed(2)
          return {fps:(1000*samples.length/(t-begin)).toFixed(1),median:pct(.5),p95:pct(.95),distance:start.distanceTo(f.p).toFixed(2),scale:sim.view.scale}
        }))
        await page.keyboard.up('d')
      }
      await page.screenshot({path:'.tests/compare/'+name+mode+'.jpg',quality:95})
      assert.deepEqual(failures,[])
    }
    console.log(name,'OK')
  }
}finally{await browser.close()}
