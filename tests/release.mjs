// Run against the Pages subpath or the self-contained HTML, without window.sim.
import {chromium} from 'playwright-core'
import {pathToFileURL} from 'node:url'
import assert from 'node:assert/strict'
import {mkdir} from 'node:fs/promises'

const url=process.argv[2]||pathToFileURL('dist/Event Horizon.html').href
const browser=await chromium.launch({channel:'chrome'})
const errors=[]
try{
  const page=await browser.newPage({offline:url.startsWith('file:'),viewport:{width:1440,height:840}})
  page.on('pageerror',err=>errors.push(err.message))
  page.on('console',msg=>{if(msg.type()==='error')errors.push(msg.text().slice(0,400))})
  page.on('response',res=>{if(res.status()>=400)errors.push(res.url())})
  await mkdir('.tests',{recursive:true})
  await page.goto(url)
  await page.waitForSelector('#loading',{state:'detached',timeout:120000})
  const press=k=>page.keyboard.press(k)
  const waitForStatus=pattern=>page.waitForFunction(pattern=>
    new RegExp(pattern).test(document.getElementById('assist').textContent),pattern,{timeout:90000})
  const fly=async(id,count)=>{
    await press('Tab')
    await page.locator('#catalog[open]').waitFor()
    assert.equal(await page.locator('.signalRow').count(),count)
    await page.locator('[data-id="'+id+'"] + button').click()
  }
  await press('v');await press('v')
  await page.keyboard.down('b')
  await waitForStatus('Тессеракт|Tesseract')
  await page.keyboard.up('b')
  await fly('tessSupernova',6)
  await waitForStatus('Сверхновая|Supernova')
  await page.waitForTimeout(1000)
  await page.screenshot({path:'.tests/release-nova.jpg'})
  await fly('supernovaReturn',5)
  await waitForStatus('Стабилизирован|Stabilized')
  await press('Tab')
  await page.locator('#catalog[open]').waitFor()
  assert.equal(await page.locator('.signalRow').count(),11)
  assert.deepEqual(errors,[])
  console.log('Tesseract → Supernova → home OK',url)
}finally{
  if(errors.length)console.error(errors)
  await browser.close()
}
