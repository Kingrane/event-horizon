import {sphereSampler} from './globe.ts'
import {patchData,ridgeData} from './globe-mesh.ts'
import {bakeTile} from './rime-height.ts'
import {makeRegion,makeSurfaceElevation} from './surface-profiles.ts'

// The reflection probe follows the disk normal. Build linear HDR pixels and
// the two adjacent 3D noise slices off the flight thread, once per session.
const pixels=new Uint8Array(256*256*2)
let seed=6729
for(let i=0;i<65536;i++) {
  seed=Math.imul(seed,1664525)+1013904223|0
  pixels[i*2]=seed>>>24
}
for(let i=0;i<65536;i++){
  const j=((i+37)&255)+((i+17*256)&65280)
  pixels[i*2+1]=pixels[j*2]
}
const env=new Float32Array(512*256*4)
for(let y=0;y<256;y++)for(let x=0;x<512;x++){
  const phi=(x/512-.5)*Math.PI*2
  const alt=(y/256-.5)*Math.PI
  const band=Math.exp(-((alt/.085)**2))
  const veil=.45+.23*Math.sin(phi*4)+.05*Math.cos(phi*17)
  const radiance=band*(.68+Math.sin(phi)*.33)*veil*12
  const i=4*(y*512+x)
  env[i]=.052+radiance;env[i+1]=.056+.62*radiance
  env[i+2]=.091+.34*radiance;env[i+3]=1
}
// Transfer the large HDR image immediately. The small noise field is
// cloned so the terrain job can still sample it after this message.
self.postMessage({pixels,env},{transfer:[env.buffer]})
const elevations=new Map<number,ReturnType<typeof makeSurfaceElevation>>()
const getElevation=(kind:number)=>{
  let fn=elevations.get(kind)
  if(!fn){fn=makeSurfaceElevation(kind,pixels);elevations.set(kind,fn)}
  return fn
}
getElevation(0)
self.onmessage=({data:{x,z,face,grid,epoch,kind,regional}})=>{
  const sample=sphereSampler(getElevation(kind),grid,face,makeRegion(kind,pixels))
  if(regional){
    const {map,patch}=ridgeData(sample,face,x,z,grid)
    self.postMessage({x,z,face,epoch,map,patch},{transfer:[map.buffer,patch.positions.buffer,patch.normals.buffer,patch.pattern.buffer]})
    return
  }
  const heights=bakeTile(sample,x,z)
  const patch=patchData(heights,face,x,z,grid)
  self.postMessage({x,z,face,epoch,heights,patch},{transfer:[heights.buffer,patch.positions.buffer,patch.normals.buffer,patch.pattern.buffer]})
}
