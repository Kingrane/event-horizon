import {Quaternion,Vector3 as V} from 'three'
import {tileSize,tileIndex,groundAt,type Elevation} from './rime-height.ts'

// Equiangular cube sphere. Chart coordinates are in terrain units (10 m).
// An odd number of tiles puts the original landing pad at a cell centre.
export function cubeGrid(radiusMetres:number,datum=new Quaternion()){
  const half=Math.round((radiusMetres*Math.PI/20/tileSize-1)/2)
  const scale=(half+.5)*tileSize*4/Math.PI
  return {half,scale,r:radiusMetres/10,datum:datum.toArray()}
}
export type Grid=ReturnType<typeof cubeGrid>
export function direction(out:V,face:number,x:number,z:number,grid:Grid){
  const sign=face<3?1:-1
  const u=sign*Math.tan(x/grid.scale),v=Math.tan(z/grid.scale)
  if(face%3===0)out.set(u,sign,v)
  else if(face%3===1)out.set(v,u,sign)
  else out.set(sign,v,u)
  return out.normalize()
}
export function faceAt(p:V){
  const x=Math.abs(p.x),y=Math.abs(p.y),z=Math.abs(p.z)
  if(y>=x&&y>=z)return p.y>=0?0:3
  if(z>=x)return p.z>=0?1:4
  return p.x>=0?2:5
}
export function project(p:V,face:number,g:Grid){
  const {x,y,z}=p,sign=face<3?1:-1
  const a=face%3
  const depth=sign*(a===0?y:a===1?z:x)
  const u=sign*(a===0?x:a===1?y:z)
  const v=a===0?z:a===1?x:y
  return {x:g.scale*Math.atan2(u,depth),z:g.scale*Math.atan2(v,depth),depth}
}

// At a cube edge either chart samples exactly the same field on the sphere.
// Concentrate the weights to evaluate a single profile almost everywhere.
type Region=(x:number,y:number,z:number,height:number)=>number
export function sphereSampler(sample:Elevation,g:Grid,face:number,region?:Region):Elevation{
  const p=new V(),rotation=new Quaternion().fromArray(g.datum)
  return (u,v)=>{
    direction(p,face,u,v,g)
    const {x,y,z}=p
    const cut=Math.max(Math.abs(x),Math.abs(y),Math.abs(z))*.79
    const wx=Math.max(0,Math.abs(x)-cut)**2
    const wy=Math.max(0,Math.abs(y)-cut)**2
    const wz=Math.max(0,Math.abs(z)-cut)**2
    const a=wx?wx*sample(z*g.r+(x>0?29831:-35821),y*g.r+6523):0
    const b=wy?wy*sample(x*g.r+(y>0?0:82714),z*g.r):0
    const c=wz?wz*sample(y*g.r+17398,x*g.r+(z>0?7419:-8723)):0
    const h=(a+b+c)/(wx+wy+wz)
    if(!region)return Math.fround(h)
    // Keep the authored pad and its immediate surroundings on first arrival.
    // The local profile owns the first ~14 km (including the Nereid lagoon).
    // Blend into the orbital regions by ~34 km without a slope discontinuity.
    const distance2=2*(1-y)*g.r*g.r
    if(distance2<=1400**2)return Math.fround(h)
    const t=Math.min(1,(distance2-1400**2)/(3400**2-1400**2))
    const blend=t*t*(3-2*t)
    p.applyQuaternion(rotation)
    return Math.fround(h+blend*(region(p.x,p.y,p.z,h)-h))
  }
}

export function tileAt(p:V,g:Grid){
  const face=faceAt(p),uv=project(p,face,g)
  const clamp=(n:number)=>Math.max(-g.half,Math.min(g.half,tileIndex(n)))
  return {face,x:clamp(uv.x),z:clamp(uv.z)}
}
export function nearby(p:V,g:Grid){
  const tiles=[]
  for(let face=0;face<6;face++){
    const uv=project(p,face,g)
    if(uv.depth<=0)continue
    const cx=tileIndex(uv.x),cz=tileIndex(uv.z)
    for(let x=Math.max(-g.half,cx-2);x<=Math.min(g.half,cx+2);x++)
      for(let z=Math.max(-g.half,cz-2);z<=Math.min(g.half,cz+2);z++)
        tiles.push({face,x,z,d:(x-uv.x/tileSize)**2+(z-uv.z/tileSize)**2})
  }
  return tiles.sort((a,b)=>a.d-b.d)
}

// Same frame for the contact probes and the terrain meshes, transported
// along the path. Longitude never enters the equations of motion.
export class Globe {
  grid:Grid
  frame=new Quaternion()
  up=new V(0,1,0)
  private point=new V()
  readonly samples:Elevation[]
  constructor(radius:number,sample:Elevation,datum?:Quaternion,region?:Region){
    this.grid=cubeGrid(radius,datum)
    this.samples=Array.from({length:6},(_,i)=>sphereSampler(sample,this.grid,i,region))
  }
  orient(frame:Quaternion){
    this.frame.copy(frame)
    this.up.set(0,1,0).applyQuaternion(frame)
  }
  ground(east:number,north:number,lookup:(face:number,x:number,z:number)=>Float32Array|undefined){
    const p=this.point.set(east,this.grid.r*10,-north).applyQuaternion(this.frame)
    const face=faceAt(p),uv=project(p,face,this.grid)
    // Keep an exact positive boundary on the last valid triangle.
    const limit=(this.grid.half+.5)*tileSize-1e-7
    const u=Math.min(limit,Math.max(-limit,uv.x)),v=Math.min(limit,Math.max(-limit,uv.z))
    return groundAt(lookup(face,tileIndex(u),tileIndex(v)),u*10,-v*10,this.samples[face])!.metres
  }
}
