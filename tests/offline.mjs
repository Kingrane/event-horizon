import {chromium} from 'playwright-core'
import assert from 'node:assert/strict'
import {mkdir} from 'node:fs/promises'
import {pathToFileURL} from 'node:url'
const browser=await chromium.launch({channel:'chrome',headless:true})
const page=await browser.newPage({viewport:{width:1920,height:1080},offline:true})
const errors=[]
page.on('pageerror',e=>errors.push(String(e)))
page.on('console',e=>{if(e.type()==='error')errors.push(e.text().slice(0,200))})
page.on('request',req=>{if(/^https?:/.test(req.url()))errors.push(req.url())})
try{
  await mkdir('art/flight',{recursive:true})
  const shot=key=>page.screenshot({path:'art/flight/'+key+'.jpg',quality:95})
  await page.goto(pathToFileURL('dist/Event Horizon.html').href)
  await page.waitForSelector('#loading',{state:'detached',timeout:12000})
  await page.waitForTimeout(600)
  await shot('departure')
  await page.keyboard.down('w')
  await page.waitForFunction(()=>Number(document.getElementById('range').textContent)<10.3)
  await page.keyboard.up('w')
  await page.keyboard.down('s')
  await page.waitForTimeout(1200)
  await page.keyboard.up('s')
  await page.keyboard.press('h')
  await page.waitForTimeout(600)
  await shot('approach')
  await page.keyboard.down('Shift')
  await page.waitForTimeout(2200)
  await page.keyboard.up('Shift')
  await page.waitForTimeout(4000)
  await shot('passage')
  await page.waitForTimeout(5500)
  await shot('arrival')
  assert.deepEqual(errors,[])
} finally {
  console.log(errors)
  await browser.close()
}
