import {chromium} from 'playwright-core'
import assert from 'node:assert/strict'
import {mkdir} from 'node:fs/promises'

const browser=await chromium.launch({channel:'chrome'})
try{
  const page=await browser.newPage({viewport:{width:1920,height:1080}})
  const errors=[]
  page.setDefaultTimeout(120000)
  page.on('pageerror',err=>errors.push(err.message))
  page.on('console',e=>{
    if(e.type()==='error'){
      console.error(e.text().slice(-800))
      errors.push(e.text().slice(-800))
    }
  })
  await mkdir('.tests',{recursive:true})
  const baseline=process.argv.includes('--baseline')
  await page.goto('http://127.0.0.1:5173/')
  await page.waitForFunction(()=>window.sim?.flight.site.ready)
  await page.waitForSelector('#loading',{state:'detached'})
  const snap=async label=>page.screenshot({path:'.tests/globe-'+label+'.jpg',quality:92})
  const frames=async label=>{
    console.log(label,await page.evaluate(async()=>{
      const f=sim.flight,arr=[]
      let then=performance.now()
      for(let i=0;i<100;i++){
        const now=await new Promise(requestAnimationFrame)
        if(i>2)arr.push(now-then)
        then=now
      }
      arr.sort((a,b)=>a-b)
      return {p50:arr[48],p95:arr[92],max:arr.at(-1),scale:sim.view.scale,tiles:f.site.tiles}
    }))
  }
  await page.evaluate(()=>{
    sim.reset()
    const f=sim.flight,keys=new Set()
    f.selectSite(9);f.autopilot()
    for(let i=0;i<3200&&f.auto;i++)f.step(1/120,keys)
    if(!f.toggleLanding())throw Error('Approach failed')
    for(let i=0;i<800;i++)f.step(1/120,keys)
  })
  await page.waitForTimeout(1700)
  await page.keyboard.down('w')
  await page.keyboard.down('Shift')
  await frames('low')
  await snap(process.argv.includes('--baseline')?'baseline':'low')
  await page.keyboard.up('w')
  await page.keyboard.up('Shift')
  if(!baseline){
    await page.keyboard.down('b')
    await page.waitForFunction(()=>sim.flight.surface?.cruise===1)
    await frames('high')
    await snap('high')
    const result=await page.evaluate(async()=>{
      const f=sim.flight,keys=new Set(['KeyB'])
      const radial=()=>f.p.clone().sub(f.target.p).normalize()
      const origin=radial(),samples=[]
      const start=f.clock
      for(let i=1;i<=48;i++){
        while(f.clock<start+i*90/48)f.step(1/120,keys)
        await new Promise(requestAnimationFrame)
        samples.push([origin.dot(radial()),f.site.tiles])
      }
      return [samples[23],samples[47]]
    })
    console.log('antipode / lap',result)
    assert.ok(result[0][0]<-.999&&result[1][0]>.999&&result[1][1]===0)
    await page.evaluate(()=>{
      const f=sim.flight,keys=new Set(['KeyB'])
      for(let i=0;i<120*31;i++)f.step(1/120,keys)
    })
    await snap('night')
    await page.keyboard.up('b')
    await page.waitForFunction(()=>sim.flight.surface?.cruise===0&&sim.flight.site.tiles>0)
    await page.waitForTimeout(700)
    await snap('return')
    await page.keyboard.press('l')
    await page.waitForFunction(()=>!sim.flight.landing)
    await snap('space')
    assert.equal(await page.evaluate(()=>sim.flight.site.tiles),0)
    if(process.argv.includes('--regions'))await (await import('./regions.mjs')).regions(page)
  }
  assert.deepEqual(errors,[])
}finally{await browser.close()}
