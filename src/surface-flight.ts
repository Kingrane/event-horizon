import {MathUtils as M,Quaternion,Vector3 as V} from 'three'

// Ground probes are metre offsets in the current transported frame.
export interface LandingSite {
  id:string
  readonly ready?:boolean
  begin?:(id:string,radiusMetres:number,datum:Quaternion)=>void
  orient?:(frame:Quaternion)=>void
  ceiling:number
  ground:(east:number,north:number)=>number
}

const up=new V(0,1,0),right=new V(1,0,0),back=new V(0,0,1)
const hull=Array.from({length:8},(_,i)=>[32*Math.cos(i*Math.PI/4),32*Math.sin(i*Math.PI/4)])
export function hullFloor(ground:LandingSite['ground'],floor:number){
  for(const [x,z] of hull)floor=Math.max(floor,ground(x,z))
  return floor
}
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
  frame=new Quaternion()
  // X/Z odometry is diagnostic only. The quaternion stores the actual location.
  distance=0
  cruise=0
  private lowHeight=0
  private axis=new V()
  private move(radius:number,dt:number){
    const v=this.velocity
    const ds=Math.hypot(v.x,v.z)*dt
    if(!ds)return
    this.distance+=ds*radius/(radius+this.position.y)
    this.axis.set(v.z,0,-v.x).normalize()
    this.frame.multiply(this.rotation.setFromAxisAngle(this.axis,ds/(radius+this.position.y))).normalize()
    this.position.x+=v.x*dt
    this.position.z+=v.z*dt
  }
  private desired=new V()
  private rotation=new Quaternion()

  step(site:LandingSite,dt:number,keys:Set<string>,yaw:number,pitch:number,multiplier:number=1,radius=1e8){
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
    // Lift above detailed terrain before accelerating. On release finish
    // braking at altitude so the destination can stream in before touchdown.
    if(keys.has('KeyB')||this.cruise>0){
      if(!this.cruise)this.lowHeight=p.y
      this.cruise=M.clamp(this.cruise+(keys.has('KeyB')?dt:-dt)/3,0,1)
      const h=this.cruise
      const high=M.smootherstep(h,.03,1)
      this.orientation.setFromAxisAngle(up,this.heading)
        .multiply(this.rotation.setFromAxisAngle(right,M.clamp(this.pitch-.41*high,-1.48,1.48)))
        .multiply(this.rotation.setFromAxisAngle(back,this.bank))
      const speed=M.smootherstep(h,.42,1)*Math.sqrt(scale)*Math.PI/45
      const old=p.y
      if(speed>0)this.lowHeight=4200
      p.y=M.lerp(this.lowHeight,4200,M.smootherstep(h,0,.32))+radius*.022*high
      v.set(-Math.sin(this.heading),0,-Math.cos(this.heading)).multiplyScalar(speed*(radius+p.y))
      v.y=(p.y-old)/dt
      this.move(radius,dt)
      site.orient?.(this.frame)
      this.clearance=p.y-belly-(p.y<52000?site.ground(0,0):0)
      if(!h)v.setScalar(0)
      return
    }
    // Let thrust build up, but arrest drift promptly on release or reversal.
    const braking=v.dot(this.desired)<=0||this.desired.lengthSq()<v.lengthSq()*.95
    v.lerp(this.desired,1-Math.exp(-dt*(braking?4.6:2.7)))
    p.y+=v.y*dt
    this.move(radius,dt)
    site.orient?.(this.frame)
    const ground=site.ground
    // Guard the fuselage and wing tips, then ease up before a rising ridge.
    const floor=ground(0,0)
    let safe=hullFloor(ground,floor)
    safe+=belly+Math.min(.7,Math.abs(this.bank))*25+Math.min(.7,Math.abs(this.pitch))*31
    // The furthest sample is nearly a kilometre ahead at maximum boost.
    // Keep nearby ridges in the prediction even after that sample passes.
    const samples=1+Math.min(5,Math.floor(Math.hypot(v.x,v.z)/450))
    let liftTo=safe
    for(let i=1;i<=samples;i++){
      const t=.45*i/samples
      liftTo=Math.max(liftTo,ground(v.x*t,-v.z*t)+belly)
    }
    if(p.y<liftTo)p.y=Math.max(safe,M.damp(p.y,liftTo,7,dt))
    if(p.y<=safe+.01)v.y=Math.max(0,v.y)
    if(p.y>site.ceiling){p.y=site.ceiling;v.y=Math.min(0,v.y)}
    this.clearance=Math.max(0,p.y-floor-belly)
  }
}
