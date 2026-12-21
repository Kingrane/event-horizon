import {Vector3 as V} from 'three'
import {direction,type Grid} from './globe.ts'
import {coordinate,segments,tileSize,type Elevation} from './rime-height.ts'

// One regional sheet extends beyond the local 5x5 window. Its sample pitch
// divides tileSize exactly, so recentering reuses the same physical points.
// sphereSampler remains valid beyond a face edge (the profile blends in 3D).
export const ridgeSegments=192
export const ridgePitch=(g:Grid)=>tileSize/(g.r<50000?32:16)
export const ridgeSize=ridgeSegments+1
export function ridgeData(sample:Elevation,face:number,tx:number,tz:number,g:Grid){
  const pitch=ridgePitch(g)
  const heights=new Float32Array(ridgeSize*ridgeSize)
  const map=new Uint8Array(heights.length)
  for(let j=0;j<ridgeSize;j++)for(let i=0;i<ridgeSize;i++){
    const a=j*ridgeSize+i
    const h=sample(tx*tileSize+(i-ridgeSegments/2)*pitch,tz*tileSize+(j-ridgeSegments/2)*pitch)
    heights[a]=h
    map[a]=Math.max(0,Math.min(255,Math.round((h+90)*.5)))
  }
  return {patch:patchData(heights,face,tx,tz,g,true),map}
}

// Work in doubles until subtracting the tile centre. Absolute Float32
// positions on Ochre would quantise the ship's clearance by tens of metres.
export function patchData(heights:Float32Array,face:number,tx:number,tz:number,g:Grid,regional=false){
  const n=regional?ridgeSegments:segments,stride=n+1
  const pitch=ridgePitch(g)
  const at=regional?(tile:number,i:number)=>tile*tileSize+(i-n/2)*pitch:coordinate
  const center=direction(new V(),face,tx*tileSize,tz*tileSize,g).multiplyScalar(g.r)
  const positions=new Float32Array(stride*stride*3),pattern=new Float32Array(positions.length)
  const p=new V()
  for(let j=0;j<stride;j++)for(let i=0;i<stride;i++){
    const a=j*stride+i
    direction(p,face,at(tx,i),at(tz,j),g).multiplyScalar(g.r)
    // The same domain follows the rock through chart boundaries.
    pattern[3*a]=p.x+.41*(p.y-g.r)
    pattern[3*a+1]=heights[a]
    pattern[3*a+2]=p.z-.32*(p.y-g.r)
    p.addScaledVector(p,heights[a]/g.r).sub(center).toArray(positions,a*3)
  }
  const normals=new Float32Array(positions.length)
  const dx=new V(),dz=new V()
  for(let j=0;j<stride;j++)for(let i=0;i<stride;i++){
    const a=j*stride+i
    dx.fromArray(positions,3*(i<n?a+1:a)).sub(p.fromArray(positions,3*(i?a-1:a)))
    dz.fromArray(positions,3*(j<n?a+stride:a)).sub(p.fromArray(positions,3*(j?a-stride:a)))
    dz.cross(dx).normalize().toArray(normals,3*a)
  }
  return {positions,normals,pattern,center:center.toArray()}
}
export type PatchData=ReturnType<typeof patchData>
