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
  await mkdir(process.env.CAPTURE_DIR||'art/flight',{recursive:true})
  const shot=key=>page.screenshot({path:(process.env.CAPTURE_DIR||'art/flight')+'/'+key+'.jpg',quality:95})
  await page.goto(pathToFileURL('dist/Event Horizon.html').href)
  await page.waitForSelector('#loading',{state:'detached',timeout:60000})
  await page.waitForTimeout(600)
  assert.equal(await page.locator('#lang').textContent(),'RU')
  await page.evaluate(()=>document.getElementById('lang').click())
  assert.equal(await page.locator('#lang').textContent(),'EN')
  const outerOnly=process.argv.includes('--eos')
  if(!outerOnly){
    await shot('departure')
    await page.keyboard.down('w')
    await page.waitForFunction(()=>Number(document.getElementById('range').textContent)<8.6)
    await page.keyboard.up('w')
    await page.keyboard.down('s')
    await page.waitForTimeout(1200)
    await page.keyboard.up('s')
    await page.keyboard.press('h')
    await page.waitForTimeout(600)
    await shot('approach')
    await page.keyboard.down('b')
    await page.waitForFunction(()=>Number(document.getElementById('range').textContent)<=1)
    await page.keyboard.up('b')
    await page.waitForTimeout(5500)
    await shot('passage')
    await page.waitForFunction(()=>document.getElementById('assist').textContent.includes('Tesseract'))
    await page.keyboard.press('j')
    await page.waitForFunction(()=>document.getElementById('assist').textContent==='Continuum')
    await page.waitForTimeout(2050)
    await shot('continuum')
    await page.keyboard.press('j')
    await page.waitForFunction(()=>document.getElementById('record').textContent.includes('Vesper'))
    await page.waitForTimeout(1300)
    await shot('arrival')
    await page.keyboard.press('h')
    await page.waitForTimeout(500)
    assert.ok(await page.locator('#record').textContent().then(s=>s.includes('Vesper')))
    await page.keyboard.press('p')
    await page.locator('#reset').click()
  }else{
    for(let i=0;i<5;i++)await page.keyboard.press('n')
  }
  const route=outerOnly?['eos','nereid','cirrus','valkyrie','rime','ochre']:['station','lyra','cinder','drift','sable','eos','nereid','cirrus','valkyrie','rime','ochre']
  for(const name of route){
    await page.keyboard.press('n')
    await page.keyboard.press('j')
    await page.waitForFunction(name=>{
      const text=document.getElementById('navReadout').textContent
      return text.toLowerCase().includes(name)&&text.includes('R scan')
    },name,{timeout:50000})
    await page.waitForTimeout(1000)
    await page.keyboard.press('r')
    await page.keyboard.press('h')
    await page.waitForTimeout(650)
    await shot(name)
    if(name==='rime'&&process.argv.includes('--land')){
      await page.keyboard.press('l')
      await page.waitForFunction(()=>document.getElementById('assist').textContent==='Landed',null,{timeout:60000})
      await shot('basin')
      await page.keyboard.press('l')
      await page.waitForFunction(()=>document.getElementById('assist').textContent.includes('Stabilized'),null,{timeout:45000})
    }
    await page.keyboard.press('h')
  }
  await page.keyboard.press('p')
  const log=await page.locator('#entries').textContent()
  for(const name of ['Eos','Nereid','Cirrus','Valkyrie','Rime','Ochre'])assert.ok(log.includes(name),log)
  if(!outerOnly)assert.ok(log.includes('Kestrel')&&log.includes('Lyra')&&log.includes('Cinder')&&log.includes('Drift')&&log.includes('Sable'),log)
  assert.deepEqual(errors,[])
} finally {
  console.log(errors)
  await browser.close()
}
