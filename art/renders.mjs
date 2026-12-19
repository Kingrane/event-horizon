import {chromium} from 'playwright-core'
import {mkdir} from 'node:fs/promises'
const browser=await chromium.launch({channel:'chrome',headless:true})
try {
  const page=await browser.newPage({viewport:{width:1600,height:1000}})
  page.on('pageerror',console.error)
  await page.goto('http://127.0.0.1:5173/art/studio.html')
  await page.waitForFunction(()=>window.render!==undefined)
  await mkdir('art/previews',{recursive:true})
  const shots={front:[0,.95,-14],rear:[0,1.3,14],side:[14,1.7,0],top:[0,21,0],'rear-quarter':[8,7.3,11.3]}
  for(const [name,xyz] of Object.entries(shots)){
    await page.evaluate(xyz=>window.render(xyz),xyz)
    await page.screenshot({path:'art/previews/'+name+'.png'})
  }
} finally { await browser.close() }
