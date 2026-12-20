import {MathUtils as M,Quaternion,Vector3 as V} from 'three'

// Tangent coordinates in metres, independent of the planet's orbit and spin.
export interface LandingSite {
  id:string
  readonly ready?:boolean
  radius:number
  ceiling:number
  ground:(east:number,north:number)=>number
}

const up=new V(0,1,0),right=new V(1,0,0),back=new V(0,0,1)
const hull=Array.from({length:8},(_,i)=>[32*Math.cos(i*Math.PI/4),32*Math.sin(i*Math.PI/4)])
export const belly=14.5
export const surfaceSteps=[.125,.25,.5,1,1.5,2,3,4] as const
export const surfaceCruise=480, surfaceBoost=1080

export class SurfaceFlight {
  position=new V(0,belly,0)
  velocity=new V()
  orientation=new Quaternion()
  clearance=0
  heading=0
  pitch=0
  bank=0
  edge=false
  private desired=new V()
  private rotation=new Quaternion()

  step(site:LandingSite,dt:number,keys:Set<string>,yaw:number,pitch:number,multiplier:number=1){
    const axis=(a:string,b:string)=>Number(keys.has(a))-Number(keys.has(b))
    const fast=keys.has('ShiftLeft')||keys.has('ShiftRight')
    const scale=M.clamp(multiplier,surfaceSteps[0],surfaceSteps[surfaceSteps.length-1])
    const lift=Number(keys.has('Space'))-Number(keys.has('ControlLeft')||keys.has('ControlRight'))
    this.heading+=yaw
    this.pitch=M.clamp(this.pitch+pitch,-1.48,1.48)
    const strafe=axis('KeyD','KeyA')
    this.bank=M.damp(this.bank,M.clamp(axis('KeyQ','KeyE')*1.48-strafe*.22+yaw/dt*.14,-1.55,1.55),5,dt)
    this.orientation.setFromAxisAngle(up,this.heading)
      .multiply(this.rotation.setFromAxisAngle(right,this.pitch))
    this.desired.set(strafe*.72,0,axis('KeyS','KeyW')).clampLength(0,1)
      .applyQuaternion(this.orientation).multiplyScalar((fast?surfaceBoost:surfaceCruise)*scale)
    this.orientation.multiply(this.rotation.setFromAxisAngle(back,this.bank))
    this.desired.y+=lift*(fast?210:100)*Math.min(scale,2.5)
    const p=this.position,v=this.velocity
    const radius=Math.hypot(p.x,p.z)
    this.edge=radius>site.radius*.85
    // Remove outward thrust gradually, preserving motion along the boundary.
    if(this.edge){
      const out=Math.max(0,(p.x*this.desired.x+p.z*this.desired.z)/radius)
      const brake=out*M.smoothstep(radius,site.radius*.85,site.radius*.98)/radius
      this.desired.x-=p.x*brake
      this.desired.z-=p.z*brake
    }
    // Let thrust build up, but arrest drift promptly on release or reversal.
    const braking=v.dot(this.desired)<=0||this.desired.lengthSq()<v.lengthSq()*.95
    v.lerp(this.desired,1-Math.exp(-dt*(braking?4.6:2.7)))
    p.addScaledVector(v,dt)
    const length=Math.hypot(p.x,p.z)
    if(length>site.radius){
      p.x*=site.radius/length;p.z*=site.radius/length
      const outward=Math.max(0,(v.x*p.x+v.z*p.z)/(site.radius*site.radius))
      v.x-=outward*p.x;v.z-=outward*p.z
    }
    const ground=site.ground
    // Guard the fuselage and wing tips, then ease up before a rising ridge.
    const floor=ground(p.x,-p.z)
    let safe=floor
    for(const [x,z] of hull)safe=Math.max(safe,ground(p.x+x,-p.z+z))
    safe+=belly+Math.min(.7,Math.abs(this.bank))*25+Math.min(.7,Math.abs(this.pitch))*31
    // The furthest sample is nearly a kilometre ahead at maximum boost.
    // Keep nearby ridges in the prediction even after that sample passes.
    const samples=1+Math.min(5,Math.floor(Math.hypot(v.x,v.z)/450))
    let liftTo=safe
    for(let i=1;i<=samples;i++){
      const t=.45*i/samples
      liftTo=Math.max(liftTo,ground(p.x+v.x*t,-p.z-v.z*t)+belly)
    }
    if(p.y<liftTo)p.y=Math.max(safe,M.damp(p.y,liftTo,7,dt))
    if(p.y<=safe+.01)v.y=Math.max(0,v.y)
    if(p.y>site.ceiling){p.y=site.ceiling;v.y=Math.min(0,v.y)}
    this.clearance=Math.max(0,p.y-floor-belly)
  }
}
