import {chromium} from 'playwright-core'
import assert from 'node:assert/strict'
import {pathToFileURL} from 'node:url'
import {mkdir} from 'node:fs/promises'
const browser=await chromium.launch({channel:'chrome'})
try{
  const page=await browser.newPage({offline:true,viewport:{width:1280,height:840}})
  const errors=[]
  page.on('pageerror',e=>errors.push(String(e)))
  page.on('console',e=>{if(e.type()==='error')errors.push(e.text().slice(0,200))})
  await mkdir('.tests',{recursive:true})
  await page.goto(pathToFileURL('dist/Event Horizon.html').href)
  await page.waitForSelector('#loading',{state:'detached',timeout:120000})
  const press=k=>page.keyboard.press(k)
  const read=id=>page.locator('#'+id).textContent()
  const ready=async name=>page.waitForFunction(name=>document.getElementById('navReadout').textContent.includes(name),name)
  if(process.argv.includes('--land')){
    await press('p')
    await page.locator('#quality').selectOption({index:4})
    await press('p')
  }
  await press('Tab')
  await page.waitForSelector('#catalog[open]')
  assert.equal(await page.locator('.signalRow').count(),16)
  for(const id of ['lyraMoon1','lyraMoon2','lyraMoon3','nereidMoon','vela']){
    assert.equal(await page.locator('[data-id="'+id+'"]').count(),1)
  }
  await page.screenshot({path:'.tests/catalog.jpg',quality:94})
  await page.locator('[data-id=ochre]').click()
  await ready('Охра')
  await press('Tab')
  await press('j')
  await page.waitForFunction(()=>document.getElementById('assist').textContent.includes('Подлёт'))
  await press('Tab')
  await press('ArrowUp')
  await press('Enter')
  await ready('Иней')
  assert.ok(!(await read('assist')).includes('Подлёт'))
  await press('Tab')
  await press('ArrowDown')
  await press('Escape')
  await ready('Иней')
  await page.locator('#lang').click()
  await page.locator('#signals').click()
  await page.locator('[data-id=rime] + button').click()
  await ready('Rime')
  await page.waitForFunction(()=>document.getElementById('navReadout').textContent.includes('R scan'),null,{timeout:90000})
  await press('r')
  await press('Tab')
  assert.ok((await read('catalogCount')).includes('1 / 16'))
  if(process.argv.includes('--land')){
    await press('Escape')
    await press('l')
    await page.waitForFunction(()=>document.getElementById('assist').textContent==='Landed',null,{timeout:90000})
    await press('h')
    await page.waitForTimeout(500)
    await page.screenshot({path:'.tests/compare-basin.jpg',quality:95})
    await press('h')
    if(process.argv.includes('--globe')){
      await page.keyboard.down('b')
      await page.waitForFunction(()=>document.getElementById('assist').textContent.includes('Globe cruise'))
      await page.waitForTimeout(5400)
      await page.screenshot({path:'.tests/offline-globe.jpg',quality:94})
      await page.keyboard.up('b')
      await page.waitForFunction(()=>document.getElementById('assist').textContent.includes('Surface flight'))
      assert.ok((await read('navReadout')).includes('°'))
    }
    await press('l')
    await page.waitForFunction(()=>document.getElementById('assist').textContent.includes('Stabilized'),null,{timeout:60000})
    await press('Tab')
  }
  await page.locator('#catalogClear').click()
  await press('n')
  await ready('Kestrel')
  assert.deepEqual(errors,[])
  console.log('Offline catalog OK')
}finally{await browser.close()}
