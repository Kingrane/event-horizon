import {chromium} from 'playwright-core'
import assert from 'node:assert/strict'
import {mkdir} from 'node:fs/promises'
const browser=await chromium.launch({channel:'chrome'})
try{
  const page=await browser.newPage({viewport:{width:1366,height:768}})
  const errors=[]
  page.setDefaultTimeout(95000)
  page.on('pageerror',err=>errors.push(err.message))
  page.on('console',e=>{if(e.type()==='error')errors.push(e.text().slice(-1100))})
  await mkdir('.tests',{recursive:true})
  await page.goto('http://127.0.0.1:5173/')
  await page.waitForFunction(()=>window.sim!==undefined)
  await page.waitForSelector('#loading',{state:'detached'})
  await page.keyboard.press('h')
  await page.keyboard.press('y')
  await page.waitForFunction(()=>sim.flight.eventAge()>=0)
  for(const t of [5,17,32,47,63]){
    await page.evaluate(t=>{const f=sim.flight;f.disruptionStart=f.clock-t},t)
    await page.waitForTimeout(650)
    await page.screenshot({path:'.tests/disruption-'+t+'.jpg',quality:94})
    assert.deepEqual(errors,[])
  }
  await page.keyboard.press('y')
  assert.equal(await page.evaluate(()=>sim.flight.eventAge()),-1)
  console.log('Y toggles, all five phases rendered')
}finally{await browser.close()}
