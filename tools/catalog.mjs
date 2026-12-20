// Tiny thumbnails from the game's own reference flights, embedded by Vite.
import {chromium} from 'playwright-core'
import {readFile,writeFile} from 'node:fs/promises'
const shots=['station','lyra','cinder','drift','sable','eos','nereid','cirrus','valkyrie','rime','ochre','continuum','vesper','quasar']
const images=await Promise.all(shots.map(async name=>(await readFile('art/flight/'+name+'.jpg')).toString('base64')))
const browser=await chromium.launch({channel:'chrome'})
try{
  const result=await (await browser.newPage()).evaluate(async images=>{
    const canvas=document.createElement('canvas'),ctx=canvas.getContext('2d')
    canvas.width=96;canvas.height=64*images.length
    ctx.imageSmoothingQuality='high'
    for(const [i,data] of images.entries()){
      const img=new Image()
      img.src='data:image/jpeg;base64,'+data
      await img.decode()
      const w=img.height*1.35
      ctx.drawImage(img,(img.width-w)/2,0,w,img.height*.9,0,i*64,96,64)
    }
    return canvas.toDataURL('image/webp',.87).split(',')[1]
  },images)
  await writeFile('src/catalog.webp',Buffer.from(result,'base64'))
}finally{await browser.close()}
