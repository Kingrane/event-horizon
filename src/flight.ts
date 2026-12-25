import { tesseractSpawn, tesseractToContinuum, tesseractToVesper, tesseractToWhite, tesseractToFractal, tesseractToQuasar, tesseractToSupernova, tesseractToManifold, tesseractReturn, TESSERACT_PORTAL_RADIUS, resolveTesseractCollision } from './tesseract4d.ts'
import { MathUtils as M, Matrix4, Quaternion, Vector3 as V } from 'three'

import {SurfaceFlight,surfaceSteps,surfaceBoost,surfaceCruise,belly,hullFloor,type LandingSite} from './surface-flight.ts'
import {SURFACE_IDS,padHeight} from './surface-profiles.ts'
import { sites, siteLog, tesseractExit, vesperReturn, returnGate, resolveContacts, Orrery } from './system.ts'
import { fractalSpawn, fractalReturn } from './fractal.ts'
import { manifoldSpawn, manifoldReturn, canyonPath } from './manifold.ts'
import { quasarSpawn, quasarReturn } from './quasar.ts'
import { supernovaSpawn, supernovaReturn } from './supernova.ts'
import { t } from './i18n.ts'
import {NixReceiver,nixReach} from './nix.ts'
import {BeaconDefense} from './defense.ts'
import {Contact} from './contact.ts'
import { METRES_PER_UNIT,MASS,GRAVITY,BOOST,CRUISE,TRANSFER,THRUST_STEPS,fallTime,arrivalTime } from './scale.ts'

export const normal = new V(-.117,1,.042).normalize()
export const mu = GRAVITY
export const start = 9.5*MASS
export const modes = ['Chase','Orbital','Flyby','Scale','Free','Cockpit']
export const forward = new V(0,0,-1), up = new V(0,1,0), right = new V(1,0,0)
const clamp = M.clamp
const well={p:new V(),radius:2.4*MASS}
const pilotKeys=['KeyW','KeyS','KeyA','KeyD','Space','ControlLeft','ControlRight','ShiftLeft','ShiftRight','KeyZ','KeyX','KeyB']
export class Flight {
  readonly contact=new Contact()
  readonly nix=new NixReceiver()
  get onNix(){return this.onGround&&this.target?.id==='ice'}
  private locateNix(){
    const l=this.landing!
    this.nix.locate(l.pilot?.frame??l.frame,l.pilot?.heading??0,l.pilot?.position.y??l.floor+belly,
      this.target.radius*this.surfaceScale())
  }
  readonly defense=new BeaconDefense()
  get onVela(){return this.onGround&&this.target?.id==='vela'}
  private updateContact(dt:number){
    const l=this.landing
    if(l&&this.site&&this.onVela)this.contact.update(dt,l.pilot?.frame??l.frame,l.pilot,
      this.target.radius*METRES_PER_UNIT,this.site,l.floor)
  }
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
  dest = -1
  disruptionStart:number|null=null
  eventAge(at=this.clock){return this.disruptionStart===null?-1:at-this.disruptionStart}
  sinceJump=100
  clock=0
  w=0
  private savedW=0
  private returnW=0
  private reentryLock=0
  private foldIndex=THRUST_STEPS.indexOf(2)
  private manifoldIndex=THRUST_STEPS.indexOf(1)
  readonly continuumReturn=tesseractExit.clone().add(new V(0,0,3.8))
  private surfaceIndex=surfaceSteps.indexOf(1)
  get surfaceMultiplier(){return surfaceSteps[this.surfaceIndex]}
  get onGround(){return this.landing?.progress===1&&!this.landing.rising}
  get canAdjustSpeed(){return this.landing?this.onGround:this.world===0||this.world===7||this.world===8}
  selected=-1
  auto=false
  cruising=false
  thrustIndex=3
  get throttle(){return this.onGround?this.surfaceMultiplier:this.world===7?THRUST_STEPS[this.foldIndex]:this.world===8?THRUST_STEPS[this.manifoldIndex]:this.world===0?THRUST_STEPS[this.thrustIndex]:1}
  adjustSpeed(up:boolean){
    if(!this.canAdjustSpeed)return
    if(this.onGround){
      this.surfaceIndex=clamp(this.surfaceIndex+(up?1:-1),0,surfaceSteps.length-1)
      return
    }
    if(this.world===7){
      this.foldIndex=clamp(this.foldIndex+(up?1:-1),0,THRUST_STEPS.indexOf(4))
      return
    }
    if(this.world===8){
      this.manifoldIndex=clamp(this.manifoldIndex+(up?1:-1),0,THRUST_STEPS.indexOf(4))
      return
    }
    this.thrustIndex=clamp(this.thrustIndex+(up?1:-1),0,THRUST_STEPS.length-1)
  }
  escort=-1
  private datums=new Map<string,Quaternion>()
  site?:LandingSite
  get surface(){return this.landing?.progress===1&&!this.landing.rising?this.landing.pilot:null}
  private surfaceScale(w=this.world){return w===0?METRES_PER_UNIT:10/.00018}
  private bodyList(w=this.world){return w===0?this.system.bodies:sites[w]}
  landing: null | {
    world:number, bodyIndex:number, floor:number, pilot:SurfaceFlight|null,
    progress:number, rising:boolean, altitude:number, origin:V, bend:V, angle:number,
    launch?:Quaternion, start:Quaternion, attitude:Quaternion, datum:Quaternion, frame:Quaternion
  }=null
  toggleLanding(){
    if(this.landing){
      const l=this.landing
      if(l.progress===1&&!l.rising){
        // Freeze the current radial line for the entire reversible launch.
        l.origin.copy(up).applyQuaternion(l.attitude)
        l.angle=0
        l.bend.copy(right).negate().applyQuaternion(l.attitude)
        l.launch=this.rot.clone()
        l.start.copy(l.attitude).multiply(new Quaternion().setFromAxisAngle(up,l.pilot?.heading??0))
          .multiply(new Quaternion().setFromAxisAngle(right,1.12))
        l.altitude=Math.max(l.altitude,this.target.radius*.45)
        if(l.pilot){
          l.pilot.velocity.setScalar(0)
          l.frame.copy(l.pilot.frame)
        }
      }
      l.rising=!l.rising
      if(l.rising)this.reentryLock=8
      return true
    }
    if((this.world!==0&&this.world!==2)||this.transit||this.site?.ready===false||!this.target||!SURFACE_IDS.has(this.target.id))return false
    const origin=this.p.clone().sub(this.target.p)
    const altitude=origin.length()-this.target.radius
    if(altitude>this.target.stop*1.5-this.target.radius||altitude<=0)return false
    origin.normalize()
    // Orient relative to the active light source (Eos for outer system, pulsar for Vesper, black hole for inner).
    const mpu=this.surfaceScale()
    let light:V
    if(this.world===2){
      light=this.target.p.clone().negate().normalize()
    }else{
      const arrival=new Orrery()
      arrival.at(this.clock+6)
      const bodyPos=arrival.bodies[this.selected].p
      light=this.selected===1||this.selected===2||this.selected===4||(this.selected>=11&&this.selected<=13)
        ?bodyPos.clone().negate().normalize()
        :arrival.bodies[5].p.clone().sub(bodyPos).normalize()
    }
    const bend=origin.clone().cross(light)
    if(bend.lengthSq()<1e-8)bend.copy(origin).cross(Math.abs(origin.y)<.9?up:right)
    bend.normalize()
    const elev=this.target.id==='ice'?1.26:this.selected===4?1.29:this.selected===1?1.34:this.selected===2?1.30:1.41
    const guided=this.escort===this.selected
    this.auto=this.orbit=this.tracking=this.cruising=false
    this.stabilised=true
    this.escort=-1
    const id=this.target.id
    const angle=guided&&!this.datums.has(id)?origin.angleTo(light)-elev:0
    const downrange=origin.clone().applyAxisAngle(bend,angle)
    const basis=new Quaternion().setFromRotationMatrix(new Matrix4().lookAt(new V(),bend.clone().cross(downrange),downrange))
    const datum=this.datums.get(id)??basis.clone()
    this.datums.set(id,datum)
    const frame=datum.clone().invert().multiply(basis)
    this.site?.begin?.(id,this.target.radius*mpu,datum)
    this.site?.orient?.(frame)
    const floor=this.site?hullFloor(this.site.ground,this.site.ground(0,0)):padHeight(id)
    this.landing={world:this.world,bodyIndex:this.selected,floor,pilot:null,origin,altitude,bend,angle,progress:0,rising:false,
      start:this.rot.clone(),attitude:new Quaternion(),datum,frame}
    return true
  }
  private descend(dt:number,keys:Set<string>){
    const l=this.landing!,body=this.bodyList(l.world)[l.bodyIndex],mpu=this.surfaceScale(l.world)
    if(this.site&&l.progress===1&&!l.rising){
      if(!l.pilot&&['KeyW','KeyS','KeyA','KeyD','Space','KeyB'].some(k=>keys.has(k))){
        l.pilot=new SurfaceFlight()
        l.pilot.position.y+=l.floor
        l.pilot.frame.copy(l.frame)
      }
      if(l.pilot){
        const pilot=l.pilot,turn=1-Math.exp(-dt*12)
        pilot.step(this.site,dt,keys,this.yaw*turn,this.pitch*turn,this.surfaceMultiplier,body.radius*mpu)
        l.attitude.copy(l.datum).multiply(pilot.frame)
        this.yaw*=1-turn;this.pitch*=1-turn
        const next=up.clone().applyQuaternion(l.attitude).multiplyScalar(body.radius+pilot.position.y/mpu).add(body.p)
        this.v.subVectors(next,this.p).divideScalar(dt)
        this.p.copy(next)
        this.rot.copy(l.attitude).multiply(pilot.orientation)
        if(!pilot.cruise&&pilot.position.y>=this.site.ceiling-1&&keys.has('Space'))this.toggleLanding()
        this.engine=M.damp(this.engine,clamp(pilot.velocity.length()/(surfaceCruise*this.surfaceMultiplier),.08,1),6,dt)
        this.boost=M.damp(this.boost,M.smoothstep(pilot.velocity.length()/this.surfaceMultiplier,surfaceCruise,surfaceBoost),5,dt)
        return
      }
    }
    l.progress=clamp(l.progress+dt*(l.rising?-1/4:1/6),0,1)
    const t=l.progress
    const normal=l.origin.clone().applyAxisAngle(l.bend,l.angle*M.smootherstep(t,0,.49))
    const localHeight=l.pilot?.position.y??belly+l.floor
    const height=M.lerp(l.altitude,localHeight/mpu,(1-Math.exp(-16*M.smootherstep(t,0,1)))/(1-Math.exp(-16)))
    const next=body.p.clone().addScaledVector(normal,body.radius+height)
    this.v.subVectors(next,this.p).divideScalar(dt)
    this.p.copy(next)
    const heading=l.bend.clone().cross(normal)
    l.attitude.setFromRotationMatrix(new Matrix4().lookAt(new V(),heading,normal))
    if(l.launch){
      this.rot.slerpQuaternions(l.start,l.launch,M.smootherstep(t,.25,.92))
    }else{
      const attitude=l.attitude.clone().multiply(new Quaternion().setFromAxisAngle(right,
        -1.32*(1-M.smootherstep(t,.29,.69))))
      this.rot.slerpQuaternions(l.start,attitude,M.smootherstep(t,0,.23))
    }
    this.engine=M.damp(this.engine,t===1?0:l.rising?.75:.22,5,dt)
    this.bank=this.pitch=this.yaw=this.roll=this.boost=0
    if(l.rising&&t===0){
      this.landing=null
      this.escort=l.bodyIndex
      this.reentryLock=8
      this.v.copy(l.world===0?this.system.bodies[l.bodyIndex].velocity:new V())
    }
  }
  discoveries=new Set<string>()
  private pole = new V()
  recordTime(w=this.w){
    const first=this.tape[0].t,last=this.tape.at(-1)!.t
    return first+(last-first)*M.clamp((1+w)*.5,0,1)
  }
  get radiusUnit(){return this.world===0?MASS:1}
  get gm(){return this.world===0?mu:this.world===2?4:this.world===3?-5.5:this.world===5?24:this.world===6?14:0}
  get gravity(){
    const d2=Math.max(.5,this.p.lengthSq())
    if(this.world===3){
      const d=Math.sqrt(d2)
      // Causal white-hole repulsion steepens sharply near the past horizon (r = 1.5).
      return (this.gm/d2)*(1+2.6/Math.max(.28,d-1.4))
    }
    return this.gm/d2
  }
  private dismissed=false
  get distress(){return this.world===2&&this.selected===-1&&!this.dismissed&&!this.discoveries.has('beacon')}
  get target(){return this.distress?sites[2][1]:this.world===0?this.system.bodies[this.selected]:sites[this.world][this.selected]}
  get crossing(){return this.world===0?fallTime:arrivalTime}
  get signals(){return this.world===0?this.system.bodies:sites[this.world]}
  selectSite(index:number){
    if(this.transit||this.landing||!Number.isInteger(index)||index< -1||index>=this.signals.length)return false
    this.auto=false
    if(this.world===2)this.dismissed=true
    this.selected=index
    return true
  }
  cycleSite(){
    this.selectSite((this.selected+2)%(this.signals.length+1)-1)
  }
  private get transferSpeed(){return this.world===0?TRANSFER:this.world===7?260:this.world===5?38:this.world===6?24:6.7}
  private get transferAccel(){return this.world===0?138:this.world===7?190:this.world===5?34:9}
  private approachSpeed(distance:number){
    const braking=this.world===0?160:this.world===7?220:this.world===5?28:this.world===6?18:9
    return clamp(distance*1.35,0,Math.min(this.transferSpeed,Math.sqrt(braking*Math.max(0,distance))))
  }
  // Estimate in the target frame. No prediction through a detour or a W gate.
  approachSeconds(index:number){
    const body=this.signals[index]
    if(!body||this.world===1)return null
    const to=body.p.clone().sub(this.p)
    let d=to.length()-body.stop
    const v=this.v.clone()
    if(!this.world)v.sub(this.system.bodies[index].velocity)
    let speed=v.dot(to.normalize())
    if(v.addScaledVector(to,-speed).length()>this.transferAccel*.5)return null
    if(!this.world&&[well,...this.system.bodies].some(b=>{
      if(b===body||!b.radius)return false
      const diff=b.p.clone().sub(this.p), along=diff.dot(to)
      return along>0&&along<d&&diff.addScaledVector(to,-along).length()<b.radius+.75
    }))return null
    for(let i=0;i<2400;i++){
      if(d<.06&&Math.abs(speed)<.1)return Math.round(i/20)
      speed+=clamp((this.approachSpeed(d)-speed)*5,-this.transferAccel,this.transferAccel)/20
      d-=speed/20
    }
    return null
  }
  autopilot(){
    if(this.transit||this.landing)return
    if(this.distress)this.selected=1
    if(!this.target)this.selected=0
    this.escort=-1
    this.auto=!this.auto
    this.tracking=this.orbit=false
  }
  get shieldControl(){return this.target?.id==='beacon'&&this.defense.active&&this.defense.phase!=='quiet'}
  scan(){
    const body=this.target
    if(this.shieldControl){
      this.defense.pulse()
      return this.defense.hint()
    }
    if(!body)return t('Выберите сигнал клавишей N','Select a signal with N')
    if(this.p.distanceTo(body.p)>Math.max(3,body.stop*1.5))
      return t('Вне зоны действия  ·  J — подлёт','Out of range  ·  J to approach')
    if(this.distress)this.selected=1
    this.discoveries.add(body.id)
    if(body.id==='beacon')this.defense.scan(this.p,body.p,this.rot)
    if(this.onNix){
      this.locateNix()
      if(!this.surface?.cruise&&this.nix.range<=nixReach)this.nix.recovered=true
      return this.nix.log(this.defense.phase==='saved')||this.nix.hint()
    }
    if(this.onVela&&this.landing&&!this.surface?.cruise){
      const pilot=this.surface
      const reply=this.contact.transmit(pilot?.frame??this.landing.frame,pilot?.heading??0,this.discoveries)
      this.updateContact(0)
      return reply
    }
    if(this.contact.phase==='received'&&(body.id==='relay'||body.id==='beacon'))return this.contact.log(this.discoveries)
    return siteLog(body)
  }
  toggleOrbit() {
    if(this.transit||this.world===1||this.world===3||this.world===4||this.world===7||this.world===8) return
    this.auto=false
    this.escort=-1
    this.orbit = !this.orbit
    this.tracking = this.orbit
    if(!this.orbit) return
    this.pole.crossVectors(this.p,this.v)
    if(this.pole.length()<.05) this.pole.copy(normal).projectOnPlane(this.p.clone().normalize())
    if(this.pole.length()<.001) this.pole.crossVectors(this.p,right)
    this.pole.normalize()
  }
  steer(x:number,y:number) {
    if(this.landing&&!this.surface)return
    if(x||y)this.tracking=this.auto=false
    this.yaw = clamp(this.yaw-x*.0024,-.78,.78)
    this.pitch = clamp(this.pitch-y*.0024,-.78,.78)
  }
  step(dt:number, keys:Set<string>) {
    this.clock+=dt
    if(this.world===2&&!this.transit){
      const active=this.defense.active
      this.defense.step(dt,this.p.distanceTo(sites[2][1].p))
      // Tune the receiver only. Never steer or replace a manually chosen destination.
      if(active&&this.defense.phase==='saved'&&!this.nix.recovered&&this.selected===1&&!this.auto&&!this.landing)
        this.selected=0
    }
    if(this.reentryLock>0)this.reentryLock=Math.max(0,this.reentryLock-dt)
    if(!this.world)this.system.at(this.clock)
    this.sinceJump+=dt
    if(this.transit) {
      this.transit+=dt
      if(this.world===7&&this.dest===1)this.w=M.lerp(this.returnW,this.savedW,M.smoothstep(this.transit/this.crossing,.04,.55))
      this.engine=M.damp(this.engine,.32,3,dt)
      this.boost=M.damp(this.boost,0,3,dt)
      // Settle the chase camera before the geometry of the hub becomes visible.
      const turnEnd=this.world===0&&this.dest===7?.56:.91
      this.rot.slerpQuaternions(this.entry,this.rest,M.smootherstep(this.transit/this.crossing,.08,turnEnd))
      this.bank=M.damp(this.bank,0,4,dt)
      if(this.transit>=this.crossing)this.emerge()
      return
    }
    if(this.landing){
      this.descend(dt,keys)
      this.updateContact(dt)
      if(this.onNix)this.locateNix()
      this.recordPath()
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
      const inward=this.auto?to.clone().normalize():this.world===1?(this.world===1&&this.selected===1?sites[1][1].p:this.target?.p??tesseractExit).clone().sub(this.p).normalize():this.p.clone().normalize().negate()
      if(inward.lengthSq()===0)inward.copy(look)
      const aim=new Quaternion().setFromUnitVectors(look,inward).multiply(this.rot)
      this.rot.rotateTowards(aim,Math.min(1.7*dt,this.rot.angleTo(aim)*turn))
    }
    this.yaw*=1-turn; this.pitch*=1-turn
    const brake=key('KeyS')
    this.cruising=keys.has('KeyB')&&!brake
    const fast=+(this.cruising||keys.has('ShiftLeft')||keys.has('ShiftRight'))*(1-brake)
    const thrust=new V(key('KeyD')-key('KeyA'),key('Space')-Math.max(key('ControlLeft'),key('ControlRight')),-Math.max(key('KeyW'),fast)).applyQuaternion(this.rot)
    if(thrust.lengthSq() || brake) {this.orbit=false;this.tracking=false;this.escort=-1}
    const r=Math.max(.001,this.p.length()), radial=this.p.clone().normalize()
    this.boost=M.damp(this.boost,fast,fast?3:2,dt)
    this.engine=M.damp(this.engine,Math.min(1,thrust.length()+brake*.3+Number(this.orbit)*.22),6,dt)
    const spatial=this.world===0
    const capture=(d:number)=>1-M.smoothstep(d/this.radiusUnit,1.15,spatial?2.36:5)
    const accel=radial.clone().multiplyScalar(-this.gravity)
    if(this.world===1||this.world===7){
      const shift=key('KeyX')-key('KeyZ')
      this.w=clamp(this.w+shift*dt*.31,-1,1)
    }
    if(this.auto){
      const remaining=distance-this.target.stop
      const speed=this.approachSpeed(remaining)
      const target=to.normalize().multiplyScalar(speed)
      const drift=spatial?this.system.bodies[this.selected].velocity:null
      if(drift)target.add(drift)
      accel.copy(target.sub(this.v).multiplyScalar(5).clampLength(0,this.transferAccel))
      this.engine=M.damp(this.engine,clamp(speed,0,1),10,dt)
      if(remaining<.06&&(drift?this.v.distanceTo(drift):this.v.length())<.1){
        if(spatial||this.target.id==='ice')this.escort=this.selected
        this.auto=false
        this.stabilised=true
      }
    } else if(this.escort>=0&&spatial&&this.stabilised){
      accel.copy(this.system.bodies[this.escort].velocity).sub(this.v).multiplyScalar(5)
    } else if(this.orbit){
      const tangent=this.pole.clone().cross(radial).normalize()
      const target=tangent.multiplyScalar(Math.sqrt(this.gm/r))
      accel.add(target.sub(this.v).multiplyScalar(5).clampLength(0,12))
    } else {
      if(this.stabilised) {
        // Station keeping loses authority deep in the potential well.
        accel.multiplyScalar(capture(r))
        // Same control law at every radius. A large object takes longer
        // to cross because of its dimensions, never because of local drag.
        const damping=this.cruising?1.38:fast?.94:1.04
        this.v.multiplyScalar(Math.exp(-dt*damping))
      }
      const normalDrive=this.world===7?48.0*this.throttle:this.world===5?6.5:this.world===6?5.5:2.05*this.throttle
      // Shift always exceeds normal thrust, and B cruise always stays fastest across all wheel steps.
      const boostDrive=spatial?Math.max(BOOST,normalDrive*1.48):this.world===7?Math.max(185,72*this.throttle):this.world===5?22:this.world===6?18:this.world===8?Math.max(9.5,normalDrive*1.48):this.world===4?9.5:8.8
      const cruiseDrive=spatial?Math.max(CRUISE*1.38,boostDrive*1.55):this.world===7?520:this.world===5?46:this.world===6?34:this.world===8?Math.max(17.5,boostDrive*1.55):this.world===4?17.5:21.0
      const drive=this.cruising?cruiseDrive:fast?boostDrive:normalDrive
      accel.addScaledVector(thrust.normalize(),drive)
      if(brake) this.v.multiplyScalar(Math.exp(-dt*3.8))
    }
    // Velocity Verlet, including a second gravity evaluation at the end of the step.
    const gravityAt=(d:number)=>this.world===1||this.world===4||this.world===7||this.world===8||this.auto?0:this.gm/(d*d)*(this.stabilised&&!this.orbit?capture(d):1)
    const maxSpeed=spatial?TRANSFER+5:this.world===7?560:this.world===5?42:this.world===6?30:this.world===8?Math.max(17.5,2.05*this.throttle*1.48*1.55)*1.05:this.world===4?13:16
    this.v.addScaledVector(accel,dt*.5).clampLength(0,maxSpeed)
    this.p.addScaledVector(this.v,dt)
    this.v.addScaledVector(accel,dt*.5).addScaledVector(radial,gravityAt(r)*dt*.5)
      .addScaledVector(this.p,-gravityAt(this.p.length())*dt*.5/Math.max(.001,this.p.length()))
    if(this.world===7)resolveTesseractCollision(this.p,this.v)
    else resolveContacts(this.p,this.v,this.world,this.clock,this.system)
    // Seamless atmospheric entry when diving closely toward a landable body (keeps L as manual toggle too).
    if((this.world===0||this.world===2)&&!this.transit&&!this.landing&&!this.auto&&this.reentryLock<=0&&this.site?.ready!==false){
      const list=this.bodyList()
      for(let i=0;i<list.length;i++){
        const b=list[i]
        if(!SURFACE_IDS.has(b.id)||this.escort===i)continue
        const rel=this.p.clone().sub(b.p)
        const alt=rel.length()-b.radius
        const relV=this.world===0?this.v.clone().sub(this.system.bodies[i].velocity):this.v
        if(alt>0&&alt<b.radius*.38&&relV.dot(rel)<0){
          this.selected=i
          this.toggleLanding()
          break
        }
      }
    }
    this.recordPath()
    this.checkTransit()
  }
  private recordPath(){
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
  }
  private checkTransit(returnToContinuum=false){
    const enterBH=!this.world&&this.p.length()<=MASS
    const leaveVesper=this.world===2&&this.p.distanceTo(vesperReturn)<2.2
    const leaveWhite=this.world===3&&this.p.distanceTo(returnGate)<1.85
    const leaveFractal=this.world===4&&this.p.distanceTo(fractalReturn)<1.95
    const leaveQuasar=this.world===5&&this.p.distanceTo(quasarReturn)<2.2
    const leaveSupernova=this.world===6&&this.p.distanceTo(supernovaReturn)<2.2
    const leaveManifold=this.world===8&&this.p.distanceTo(manifoldReturn)<3.8
    const enterTess=this.world===1&&this.p.distanceTo(tesseractExit)<1.95
    const tessToCont=this.world===7&&this.p.distanceTo(tesseractToContinuum)<TESSERACT_PORTAL_RADIUS
    const tessToVesper=this.world===7&&this.p.distanceTo(tesseractToVesper)<TESSERACT_PORTAL_RADIUS
    const tessToWhite=this.world===7&&this.p.distanceTo(tesseractToWhite)<TESSERACT_PORTAL_RADIUS
    const tessToFractal=this.world===7&&this.p.distanceTo(tesseractToFractal)<TESSERACT_PORTAL_RADIUS
    const tessToQuasar=this.world===7&&this.p.distanceTo(tesseractToQuasar)<TESSERACT_PORTAL_RADIUS
    const tessToSupernova=this.world===7&&this.p.distanceTo(tesseractToSupernova)<TESSERACT_PORTAL_RADIUS
    const tessToManifold=this.world===7&&this.p.distanceTo(tesseractToManifold)<TESSERACT_PORTAL_RADIUS
    const tessToBH=this.world===7&&this.p.distanceTo(tesseractReturn)<TESSERACT_PORTAL_RADIUS
    if(enterTess||returnToContinuum||tessToCont||tessToVesper||tessToWhite||tessToFractal||tessToQuasar||tessToSupernova||tessToManifold||tessToBH||enterBH||leaveVesper||leaveWhite||leaveFractal||leaveQuasar||leaveSupernova||leaveManifold) {
      this.tracking=false
      this.cruising=false;this.escort=-1
      this.entry.copy(this.rot)
      this.rest.identity()
      if(returnToContinuum||tessToCont)this.returnW=this.w
      if(enterTess||enterBH){
        this.savedW=this.world===1?this.w:0
        this.rest.setFromUnitVectors(forward,new V(0,0,1))
      }
      this.dest=(enterTess||enterBH)?7:(returnToContinuum||tessToCont)?1:tessToVesper?2:tessToWhite?3:tessToFractal?4:tessToQuasar?5:tessToSupernova?6:tessToManifold?8:0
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
    const next=this.dest>=0?this.dest:this.world+1
    this.dest=-1
    this.transit=0
    const returning=this.world===7&&next===1
    this.world=next
    this.dismissed=false
    this.sinceJump=0
    this.w=returning||next===7?this.savedW:0
    this.selected=this.world===1||this.world===3||this.world===4||this.world===7||this.world===8?0:-1
    this.escort=-1
    this.rot.identity()
    if(this.world===0){
      this.disruptionStart=null
      this.p.set(0,0,start)
      this.v.set(0,0,0)
      this.sampleInterval=.10
      this.trail=[this.p.clone()]
      this.tape=[{p:this.p.clone(),q:new Quaternion(),thrust:0,bank:0,t:this.clock}]
    }else if(this.world===7){
      this.p.copy(tesseractSpawn)
      this.rot.copy(this.rest)
      this.v.setScalar(0)
    }else if(returning){
      this.p.copy(this.continuumReturn)
      this.v.setScalar(0)
    }else if(this.world===1){
      this.p.set(0,0,0)
      this.v.set(0,0,-.43)
    }else if(this.world===4){
      this.p.copy(fractalSpawn)
      this.v.set(0,0,-.25)
    }else if(this.world===5){
      this.p.copy(quasarSpawn)
      this.v.set(0,0,0)
      // Orient Kepler slightly above center so Chase framing centers the blazing core & jets.
      const aimDir=new V(0,6,0).sub(this.p).normalize()
      this.rot.setFromUnitVectors(forward,aimDir)
    }else if(this.world===6){
      this.p.copy(supernovaSpawn)
      this.v.set(0,0,0)
      const aimDir=new V(0,2,0).sub(this.p).normalize()
      this.rot.setFromUnitVectors(forward,aimDir)
    }else if(this.world===8){
      this.p.copy(manifoldSpawn)
      this.v.set(0,0,0)
      const ahead=canyonPath(10).sub(manifoldSpawn).normalize()
      this.rot.setFromUnitVectors(forward,ahead)
    }else{
      this.p.set(0,0,24)
      this.v.set(0,0,-.43)
    }
    this.boost=this.engine=this.roll=this.pitch=this.yaw=this.bank=0
    this.stabilised=true
  }
}
