import { MathUtils as M, Quaternion, Vector3 as V } from 'three'

export const normal = new V(-.117,1,.042).normalize()
export const mu = 4
export const start = 32
export const modes = ['Chase','Orbital','Flyby','Scale','Free']
export const forward = new V(0,0,-1), up = new V(0,1,0), right = new V(1,0,0)
const clamp = M.clamp
export class Flight {
  p = new V(0,0,start)
  v = new V()
  rot = new Quaternion()
  stabilised = true
  orbit = false
  tracking = false
  boost = 0
  engine = 0
  bank = 0
  pitch = 0
  yaw = 0
  roll = 0
  trail = [this.p.clone()]
  transit = 0
  world = 0
  private pole = new V()
  get gravity(){return mu/this.p.lengthSq()}
  toggleOrbit() {
    if(this.transit) return
    this.orbit = !this.orbit
    this.tracking = this.orbit
    if(!this.orbit) return
    this.pole.crossVectors(this.p,this.v)
    if(this.pole.length()<.05) this.pole.copy(normal).projectOnPlane(this.p.clone().normalize())
    if(this.pole.length()<.001) this.pole.crossVectors(this.p,right)
    this.pole.normalize()
  }
  steer(x:number,y:number) {
    if(x||y)this.tracking=false
    this.yaw = clamp(this.yaw-x*.0024,-.78,.78)
    this.pitch = clamp(this.pitch-y*.0024,-.78,.78)
  }
  step(dt:number, keys:Set<string>) {
    if(this.transit) {
      const before=this.transit
      this.transit+=dt
      this.engine=M.damp(this.engine,0,3,dt)
      this.boost=M.damp(this.boost,0,3,dt)
      if(before<7.95&&this.transit>=7.95)this.emerge()
      if(this.transit>=10) {
        this.transit=0
        this.trail=[this.p.clone()]
        this.world++
      }
      return
    }
    const key=(name:string)=>+keys.has(name)
    const turn=1-Math.exp(-dt*12)
    this.roll=M.damp(this.roll,key('KeyQ')-key('KeyE'),7,dt)
    this.bank=M.damp(this.bank,clamp(this.yaw*1.5+(key('KeyA')-key('KeyD'))*.18,-.56,.56),5,dt)
    this.rot.multiply(new Quaternion().setFromAxisAngle(up,this.yaw*turn))
      .multiply(new Quaternion().setFromAxisAngle(right,this.pitch*turn))
      .multiply(new Quaternion().setFromAxisAngle(forward,-this.roll*1.65*dt)).normalize()
    if(this.tracking){
      const look=forward.clone().applyQuaternion(this.rot)
      const inward=this.p.clone().normalize().negate()
      const aim=new Quaternion().setFromUnitVectors(look,inward).multiply(this.rot)
      this.rot.rotateTowards(aim,Math.min(1.7*dt,this.rot.angleTo(aim)*turn))
    }
    this.yaw*=1-turn; this.pitch*=1-turn
    const brake=key('KeyS')
    const fast=+(keys.has('ShiftLeft')||keys.has('ShiftRight'))*(1-brake)
    const thrust=new V(key('KeyD')-key('KeyA'),key('Space')-Math.max(key('ControlLeft'),key('ControlRight')),-Math.max(key('KeyW'),fast)).applyQuaternion(this.rot)
    if(thrust.lengthSq() || brake) {this.orbit=false;this.tracking=false}
    const r=this.p.length(), radial=this.p.clone().normalize()
    this.boost=M.damp(this.boost,fast,fast?3:2,dt)
    this.engine=M.damp(this.engine,Math.min(1,thrust.length()+brake*.3+Number(this.orbit)*.22),6,dt)
    const accel=radial.clone().multiplyScalar(-this.gravity)
    if(this.orbit){
      const tangent=this.pole.clone().cross(radial).normalize()
      const target=tangent.multiplyScalar(Math.sqrt(mu/r))
      accel.add(target.sub(this.v).multiplyScalar(5).clampLength(0,12))
    } else {
      if(this.stabilised) {
        // Station keeping loses authority deep in the potential well.
        accel.multiplyScalar(1-M.smoothstep(r,1.3,5))
        this.v.multiplyScalar(Math.exp(-dt*(fast?.7:1.04)))
      }
      accel.addScaledVector(thrust.normalize(),fast?7.4:2.05)
      if(brake) this.v.multiplyScalar(Math.exp(-dt*3.8))
    }
    // Velocity Verlet, including a second gravity evaluation at the end of the step.
    const gravityAt=(d:number)=>mu/(d*d)*(this.stabilised&&!this.orbit?1-M.smoothstep(d,1.3,5):1)
    this.v.addScaledVector(accel,dt*.5).clampLength(0,12)
    this.p.addScaledVector(this.v,dt)
    this.v.addScaledVector(accel,dt*.5).addScaledVector(radial,gravityAt(r)*dt*.5)
      .addScaledVector(this.p,-gravityAt(this.p.length())*dt*.5/this.p.length())
    if(this.p.distanceTo(this.trail.at(-1)!)>.075) {
      this.trail.push(this.p.clone())
      if(this.trail.length>8192) this.trail=this.trail.filter((_,i)=>!(i%2))
    }
    if(this.p.length()<=1) {
      this.tracking=false
      this.transit=.001
      this.orbit=false
      this.trail.push(this.p.clone())
    }
  }
  private emerge() {
    this.p.set(0,0,22)
    this.rot.identity()
    this.v.set(0,0,-.7)
    this.boost=this.engine=this.roll=this.pitch=this.yaw=this.bank=0
    this.stabilised=true
  }
}
