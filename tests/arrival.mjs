import {chromium} from 'playwright-core'
import {mkdir,writeFile} from 'node:fs/promises'
import assert from 'node:assert/strict'

const browser=await chromium.launch({channel:'chrome'})
const name=process.argv[2]??'arrival'
try{
  const page=await browser.newPage({viewport:{width:1280,height:720}})
  const errors=[]
  page.setDefaultTimeout(95000)
  page.on('pageerror',e=>errors.push(e.message))
  page.on('console',e=>{if(e.type()==='error')errors.push(e.text().slice(-900))})
  await page.goto('http://127.0.0.1:5173/')
  await page.waitForFunction(()=>window.sim!==undefined)
  await page.waitForSelector('#loading',{state:'detached'})
  await page.keyboard.press('h')
  const result=await page.evaluate(async()=>{
    const f=sim.flight, keys=new Set(['KeyB'])
    while(f.transit===0&&f.clock<35)f.step(1/120,keys)
    if(!f.transit)throw Error('Failed to cross horizon')
    sim.view.rig.beginPassage()
    const canvas=document.querySelector('canvas'),probe=document.createElement('canvas')
    probe.width=96;probe.height=54
    const ctx=probe.getContext('2d',{willReadFrequently:true})
    const frames=[], shots=[], stamps=[.44,.55,.613,.627,.69,.76,.83,.92,.99,1]
    let prev=null, stamp=0, last=performance.now()
    do{
      const now=await new Promise(requestAnimationFrame)
      const p=f.world===7?1:f.transit/f.crossing
      if(p>.4&&frames.length<2400){
        ctx.drawImage(canvas,0,0,96,54)
        const pixels=ctx.getImageData(0,0,96,54).data
        let delta=0
        if(prev)for(let i=0;i<pixels.length;i+=4)delta+=Math.abs(pixels[i+1]-prev[i+1])
        frames.push([p,now-last,delta/(96*54)])
        prev=pixels
      }
      last=now
      if(p>=stamps[stamp]){
        shots.push(canvas.toDataURL('image/jpeg',.93).split(',')[1])
        stamp++
      }
      if(now>1e6||frames.length>=2400)throw Error('No arrival')
    }while(f.world!==7)
    return {frames,shots,count:f.signals.length}
  })
  await mkdir('.tests',{recursive:true})
  for(const [i,shot] of result.shots.entries())await writeFile('.tests/'+name+i+'.jpg',Buffer.from(shot,'base64'))
  const frames=result.frames
  const byTime=frames.map(a=>a[1]).sort((a,b)=>a-b)
  console.log({count:frames.length,median:byTime[frames.length>>1],p95:byTime[Math.floor(frames.length*.95)],maxFrame:byTime.at(-1),maxJump:frames.reduce((a,b)=>a[2]>b[2]?a:b)})
  if(process.argv.includes('--regions'))await (await import('./regions.mjs')).regions(page)
  assert.deepEqual(errors,[])
  assert.equal(result.count,6)
  assert.ok(frames.length>10&&frames.every(row=>row[2]<20),'Visible cut during arrival')
}finally{await browser.close()}
