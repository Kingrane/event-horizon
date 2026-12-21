// Bundle the Vite output for double-click launch, with no server or network.
import { readFileSync as read, writeFileSync as write } from 'node:fs'
const load=path=>read('dist/'+path,'utf8')
const uri=(file,mime)=>'data:'+mime+';base64,'+read('dist/'+file).toString('base64')
const page=load('index.html')
const script=page.match(/<script [^>]+src="\/(assets\/index-[^"]+\.js)"><\/script>/)
const css=page.match(/<link rel="stylesheet" [^>]+href="\/(assets\/index-[^"]+\.css)">/)
if(!script||!css)throw new Error('Missing Vite entry point')
let code=load(script[1])
const worker=code.match(/new URL\("\/(assets\/sky.worker-[^"]+\.js)",import\.meta\.url\)/)
if(!worker)throw new Error('Missing sky worker')
code=code.replace(worker[0]+',{type:"module"}',()=> 'URL.createObjectURL(new Blob(['+JSON.stringify(load(worker[1]))+'],{type:"text/javascript"}))')
for(const file of ['kepler.glb','kepler-far.glb','kepler-cockpit.glb']){
  if(!code.includes(file))throw new Error('Missing '+file)
  code=code.replaceAll(file,uri(file,'model/gltf-binary'))
}
const audioMime={'.mp3':'audio/mpeg','.ogg':'audio/ogg'}
for(const file of ['engine-idle.mp3','engine-boost.ogg','warp-core.mp3','cabin-hum.mp3','thruster-ignite.ogg']){
  const path='audio/'+file
  if(!code.includes(path))throw new Error('Missing '+file)
  code=code.replaceAll(path,uri('audio/'+file,audioMime[file.slice(file.lastIndexOf('.'))]))
}
const html=page.replaceAll('/mark.svg',uri('mark.svg','image/svg+xml'))
  .replace(script[0],()=>'<script type="module">'+code.replaceAll('</script','<\\/script')+'</script>')
  .replace(css[0],()=>'<style>'+load(css[1])+'</style>')
write('dist/Event Horizon.html',html)
