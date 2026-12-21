import {chromium} from 'playwright-core'
import assert from 'node:assert/strict'
import {mkdir} from 'node:fs/promises'
const browser=await chromium.launch({channel:'chrome'})
try{
  const page=await browser.newPage({viewport:{width:1366,height:768}})
  const errors=[]
  page.setDefaultTimeout(95000)
  page.on('pageerror',err=>{errors.push(err.message);console.error(err.message)})
  page.on('console',e=>{if(e.type()==='error')errors.push(e.text().slice(-800))})
  await mkdir('.tests',{recursive:true})
  await page.goto('http://127.0.0.1:5173/')
  await page.waitForFunction(()=>window.sim!==undefined)
  await page.waitForSelector('#loading',{state:'detached'})
  const shot=async name=>{
    await page.waitForTimeout(700)
    await page.screenshot({path:'.tests/'+name+'.jpg',quality:94})
    assert.deepEqual(errors,[])
  }
  await page.evaluate(()=>{
    const f=sim.flight
    const cruise=new Set(['KeyB'])
    for(let i=0;i<4000&&f.world===0;i++)f.step(1/120,cruise)
    if(f.world!==7)throw Error('Missing Tesseract')
    f.autopilot()
    for(let i=0;i<2400&&f.world===7;i++)f.step(1/120,new Set())
    if(f.world!==1)throw Error('Missing Continuum')
    f.w=.43
  })
  await page.keyboard.press('Tab')
  await page.locator('[data-id=tessGate]').click()
  await page.keyboard.press('j')
  await page.waitForFunction(()=>sim.flight.transit>0)
  await shot('fold')
  await page.waitForFunction(()=>sim.flight.world===7)
  await page.waitForTimeout(2100)
  await shot('tess')
  await page.keyboard.down('z')
  await page.keyboard.down('w')
  await page.waitForFunction(()=>sim.flight.w<-.18)
  await page.keyboard.up('w')
  await page.keyboard.up('z')
  await shot('tess-flight')
  await page.keyboard.press('j')
  await page.waitForFunction(()=>sim.flight.world===1)
  assert.equal(await page.evaluate(()=>sim.flight.w),.43)
  await shot('tess-back')
  console.log('Continuum → Tesseract → Continuum OK')
}finally{await browser.close()}
