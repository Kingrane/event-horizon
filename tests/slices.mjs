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
  await page.evaluate(()=>{
    const f=sim.flight,b=new Set(['KeyB'])
    while(!f.transit&&f.clock<30)f.step(1/120,b)
    sim.view.rig.beginPassage()
    f.transit=6.9
  })
  await measure('weave',6000)
  await page.waitForFunction(()=>sim.flight.world===7)
  await page.keyboard.press('j')
  await page.waitForFunction(()=>sim.flight.world===1)
  await page.keyboard.down('w')
  await page.keyboard.down('x')
  await measure('continuum',3100)
  await page.keyboard.up('x')
  await page.keyboard.up('w')
  await page.screenshot({path:'.tests/timeslice.jpg',quality:94})
  await measure('static slice',3500)
  await page.keyboard.press('j')
  await page.waitForFunction(()=>sim.flight.transit>0)
  await measure('exit',5600)
  await page.waitForFunction(()=>sim.flight.world===2)
  assert.deepEqual(errors,[])
  await writeFile('tests/timing-slices.json', JSON.stringify({hardware,browser:browser.version(),results},null,2))
}finally{
  console.log(errors)
  await browser.close()
}
