import { MathUtils as M, Quaternion, Vector3 as V } from 'three'

import { sites, exit, resolveContacts, Orrery } from './system.ts'
import { MASS } from './scale.ts'

export const normal = new V(-.117,1,.042).normalize()
export const mu = 4*MASS
export const start = 32
export const modes = ['Chase','Orbital','Flyby','Scale','Free']
export const forward = new V(0,0,-1), up = new V(0,1,0), right = new V(1,0,0)
const clamp = M.clamp
const well={p:new V(),radius:4}
const pilotKeys=['KeyW','KeyS','KeyA','KeyD','Space','ControlLeft','ControlRight','ShiftLeft','ShiftRight','KeyZ','KeyX']
export class Flight {
  system=new Orrery()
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
  // Fixed-cadence history, independent of RAF and of the length of the flight.
  tape=[{p:this.p.clone(),q:this.rot.clone(),thrust:0,bank:0,t:0}]
  private sampleInterval=.10
  private entry=new Quaternion()
  private rest=new Quaternion()
  transit = 0
  world = 0
  sinceJump=100
  clock=0
  w=0
  selected=-1
  auto=false
  discoveries=new Set<string>()
  private pole = new V()
  get gravity(){return this.world===1?0:mu/Math.max(.5,this.p.lengthSq())}
  get target(){return this.world===0?this.system.bodies[this.selected]:sites[this.world][this.selected]}
  get crossing(){return this.world===0?7:3.6}
  cycleSite(){
    if(this.transit)return
    this.auto=false
    this.selected=(this.selected+2)%(sites[this.world].length+1)-1
  }
  autopilot(){
    if(this.transit)return
    if(!this.target)this.selected=0
    this.auto=!this.auto
    this.tracking=this.orbit=false
  }
  scan(){
    const body=this.target
    if(!body)return 'Select a signal with N'
    if(this.p.distanceTo(body.p)>Math.max(3,body.stop*1.5)||Math.abs(body.w-this.w)>.36)
      return 'Out of range  ·  J to approach'
    this.discoveries.add(body.id)
    return body.log
  }
  toggleOrbit() {
    if(this.transit||this.world===1) return
    this.auto=false
    this.orbit = !this.orbit
    this.tracking = this.orbit
    if(!this.orbit) return
    this.pole.crossVectors(this.p,this.v)
    if(this.pole.length()<.05) this.pole.copy(normal).projectOnPlane(this.p.clone().normalize())
    if(this.pole.length()<.001) this.pole.crossVectors(this.p,right)
    this.pole.normalize()
  }
  steer(x:number,y:number) {
    if(x||y)this.tracking=this.auto=false
    this.yaw = clamp(this.yaw-x*.0024,-.78,.78)
    this.pitch = clamp(this.pitch-y*.0024,-.78,.78)
  }
  step(dt:number, keys:Set<string>) {
    this.clock+=dt
    if(!this.world)this.system.at(this.clock)
    this.sinceJump+=dt
    if(this.transit) {
      this.transit+=dt
      this.engine=M.damp(this.engine,.32,3,dt)
      this.boost=M.damp(this.boost,0,3,dt)
      this.rot.slerpQuaternions(this.entry,this.rest,M.smoothstep(this.transit/this.crossing,.08,.91))
      this.bank=M.damp(this.bank,0,4,dt)
      if(this.transit>=this.crossing)this.emerge()
      return
    }
    const key=(name:string)=>+keys.has(name)
    const turn=1-Math.exp(-dt*12)
    this.roll=M.damp(this.roll,key('KeyQ')-key('KeyE'),7,dt)
    this.bank=M.damp(this.bank,clamp(this.yaw*1.5+(key('KeyA')-key('KeyD'))*.18,-.56,.56),5,dt)
    this.rot.multiply(new Quaternion().setFromAxisAngle(up,this.yaw*turn))
      .multiply(new Quaternion().setFromAxisAngle(right,this.pitch*turn))
      .multiply(new Quaternion().setFromAxisAngle(forward,-this.roll*1.65*dt)).normalize()
    if(this.auto&&pilotKeys.some(k=>keys.has(k)))this.auto=false
    const to=this.auto?this.target.p.clone().sub(this.p):forward
    const distance=to.length()
    if(this.auto && this.world===0){
      const path=to.clone().normalize()
      for(const body of [well,...this.system.bodies]){
        if(body===this.target||!body.radius)continue
        const safe=body.radius+.75
        const diff=body.p.clone().sub(this.p), along=diff.dot(path)
        if(along<=0||along>distance)continue
        const away=path.clone().multiplyScalar(along).sub(diff)
        if(away.length()<safe && along<safe*3.5){
          if(away.length()<.001)away.copy(Math.abs(path.y)>.95?right:up).projectOnPlane(path)
          to.copy(path).multiplyScalar(Math.max(.5,along)).addScaledVector(away.normalize(),safe*1.48)
        }
      }
    }
    if(this.tracking||this.auto){
      const look=forward.clone().applyQuaternion(this.rot)
      const inward=this.auto?to.clone().normalize():this.world===1?exit.clone().sub(this.p).normalize():this.p.clone().normalize().negate()
      if(inward.lengthSq()===0)inward.copy(look)
      const aim=new Quaternion().setFromUnitVectors(look,inward).multiply(this.rot)
      this.rot.rotateTowards(aim,Math.min(1.7*dt,this.rot.angleTo(aim)*turn))
    }
    this.yaw*=1-turn; this.pitch*=1-turn
    const brake=key('KeyS')
    const fast=+(keys.has('ShiftLeft')||keys.has('ShiftRight'))*(1-brake)
    const thrust=new V(key('KeyD')-key('KeyA'),key('Space')-Math.max(key('ControlLeft'),key('ControlRight')),-Math.max(key('KeyW'),fast)).applyQuaternion(this.rot)
    if(thrust.lengthSq() || brake) {this.orbit=false;this.tracking=false}
    const r=Math.max(.001,this.p.length()), radial=this.p.clone().normalize()
    this.boost=M.damp(this.boost,fast,fast?3:2,dt)
    this.engine=M.damp(this.engine,Math.min(1,thrust.length()+brake*.3+Number(this.orbit)*.22),6,dt)
    const spatial=this.world===0
    const capture=(d:number)=>1-M.smoothstep(d/MASS,1.3,spatial?3.12:5)
    const accel=radial.clone().multiplyScalar(-this.gravity)
    if(this.world===1){
      const shift=this.auto?clamp((this.target.w-this.w)*3,-1,1):key('KeyX')-key('KeyZ')
      this.w=clamp(this.w+shift*dt*.61,-1,1)
    }
    if(this.auto){
      const remaining=distance-this.target.stop
      const speed=clamp(remaining*1.35,0,Math.min(spatial?15.6:6.7,Math.sqrt((spatial?22:9)*Math.max(0,remaining))))
      const target=to.normalize().multiplyScalar(speed)
      if(spatial)target.add(this.system.bodies[this.selected].velocity)
      accel.copy(target.sub(this.v).multiplyScalar(5).clampLength(0,spatial?19:9))
      this.engine=M.damp(this.engine,clamp(speed,0,1),10,dt)
      if(remaining<.06&&this.v.length()<.1&&Math.abs(this.target.w-this.w)<.06){
        this.auto=false
        this.stabilised=true
      }
    } else if(this.orbit){
      const tangent=this.pole.clone().cross(radial).normalize()
      const target=tangent.multiplyScalar(Math.sqrt(mu/r))
      accel.add(target.sub(this.v).multiplyScalar(5).clampLength(0,12))
    } else {
      if(this.stabilised) {
        // Station keeping loses authority deep in the potential well.
        accel.multiplyScalar(capture(r))
        // Low-speed inspection and interplanetary boost share the same inertial state.
        const damping=fast?.7:1.04
        this.v.multiplyScalar(Math.exp(-dt*damping))
      }
      accel.addScaledVector(thrust.normalize(),fast?6.6:2.05)
      if(brake) this.v.multiplyScalar(Math.exp(-dt*3.8))
    }
    // Velocity Verlet, including a second gravity evaluation at the end of the step.
    const gravityAt=(d:number)=>this.world===1||this.auto?0:mu/(d*d)*(this.stabilised&&!this.orbit?capture(d):1)
    this.v.addScaledVector(accel,dt*.5).clampLength(0,spatial?15.8:12)
    if(this.stabilised&&spatial&&!this.auto&&!fast&&r<8*MASS){
      // Keep a gentle observer time near the horizon, but never fight an intentional boost dive.
      const excess=-this.v.dot(radial)-MASS*(.24+1.55*(r/MASS-1))
      if(excess>0)this.v.addScaledVector(radial,excess)
    }
    this.p.addScaledVector(this.v,dt)
    this.v.addScaledVector(accel,dt*.5).addScaledVector(radial,gravityAt(r)*dt*.5)
      .addScaledVector(this.p,-gravityAt(this.p.length())*dt*.5/Math.max(.001,this.p.length()))
    resolveContacts(this.p,this.v,this.world,this.clock,this.system)
    if(!this.world&&this.clock-this.tape.at(-1)!.t>=this.sampleInterval){
      this.tape.push({p:this.p.clone(),q:this.rot.clone(),thrust:this.engine+this.boost,bank:this.bank,t:this.clock})
      if(this.tape.length>=8192){
        this.tape=this.tape.filter((_,i)=>!(i%2))
        this.sampleInterval*=2
      }
    }
    if(this.world===0&&this.p.distanceTo(this.trail.at(-1)!)>.016) {
      this.trail.push(this.p.clone())
      if(this.trail.length>8192) this.trail=this.trail.filter((_,i)=>!(i%2))
    }
    if((!this.world&&this.p.length()<=MASS)||(this.world===1&&this.p.distanceTo(exit)<1.55)) {
      this.tracking=false
      this.entry.copy(this.rot)
      this.transit=.001
      this.orbit=false
      this.auto=false
      if(!this.world){
        this.trail.push(this.p.clone())
        this.tape.push({p:this.p.clone(),q:this.rot.clone(),thrust:this.engine+this.boost,bank:this.bank,t:this.clock})
      }
    }
  }
  private emerge() {
    this.transit=0
    this.world++
    this.sinceJump=0
    this.w=0
    this.selected=this.world===1?0:-1
    this.p.set(0,0,this.world===1?0:24)
    this.rot.identity()
    this.v.set(0,0,-.43)
    this.boost=this.engine=this.roll=this.pitch=this.yaw=this.bank=0
    this.stabilised=true
  }
}
