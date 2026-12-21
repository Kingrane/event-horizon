import {Vector3 as V} from 'three'
import {direction,type Grid} from './globe.ts'
import {coordinate,segments,stride} from './rime-height.ts'

// Work in doubles until subtracting the tile centre. Absolute Float32
// positions on Ochre would quantise the ship's clearance by tens of metres.
export function patchData(heights:Float32Array,face:number,tx:number,tz:number,g:Grid){
  const center=direction(new V(),face,coordinate(tx,segments/2),coordinate(tz,segments/2),g).multiplyScalar(g.r)
  const positions=new Float32Array(stride*stride*3),pattern=new Float32Array(positions.length)
  const p=new V()
  for(let j=0;j<stride;j++)for(let i=0;i<stride;i++){
    const a=j*stride+i
    direction(p,face,coordinate(tx,i),coordinate(tz,j),g).multiplyScalar(g.r)
    // The same domain follows the rock through chart boundaries.
    pattern[3*a]=p.x+.41*p.y
    pattern[3*a+1]=heights[a]
    pattern[3*a+2]=p.z-.32*p.y
    p.addScaledVector(p,heights[a]/g.r).sub(center).toArray(positions,a*3)
  }
  const normals=new Float32Array(positions.length)
  const dx=new V(),dz=new V()
  for(let j=0;j<stride;j++)for(let i=0;i<stride;i++){
    const a=j*stride+i
    dx.fromArray(positions,3*(i<segments?a+1:a)).sub(p.fromArray(positions,3*(i?a-1:a)))
    dz.fromArray(positions,3*(j<segments?a+stride:a)).sub(p.fromArray(positions,3*(j?a-stride:a)))
    dz.cross(dx).normalize().toArray(normals,3*a)
  }
  return {positions,normals,pattern,center:center.toArray()}
}
export type PatchData=ReturnType<typeof patchData>
