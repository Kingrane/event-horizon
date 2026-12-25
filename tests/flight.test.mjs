import test from 'node:test'
import assert from 'node:assert/strict'
import {illumination} from '../src/eclipse.ts'
import {Flight, mu, start, forward, normal} from '../src/flight.ts'
import {MASS} from '../src/scale.ts'
import {rocks, resolveContacts, giant, moons, moonPosition, returnGate} from '../src/system.ts'
import {tesseractToVesper, tesseractToWhite, tesseractToFractal, tesseractToQuasar, tesseractToSupernova, tesseractToManifold, tesseractReturn} from '../src/tesseract4d.ts'
import {fractalReturn} from '../src/fractal.ts'
import {QUASAR_AXIS,quasarReturn, quasarSpawn} from '../src/quasar.ts'
import {supernovaReturn, supernovaSpawn} from '../src/supernova.ts'
import {Lens, criticalImpact} from '../src/lens.ts'
function fly(f, seconds, ...buttons) {
  const keys=new Set(buttons)
  for(let i=0;i<120*seconds;i++) f.step(1/120,keys)
}
test('long radial flight preserves local controls above the disk',()=>{
  const keys=new Set(['KeyW']), f=new Flight()
  f.adjustSpeed(false)
  f.p.z=12*MASS
  const samples=[]
  for(let i=0;i<120*300&&!f.transit;i++){
    f.step(1/120,keys)
    if(i===1200||i===120*180)samples.push(f.v.length())
  }
  assert.ok(f.clock>240&&f.clock<280)
  assert.ok(samples.every(v=>v>1.96&&v<2.01))
  assert.ok(Math.abs(f.p.length()-MASS)<.15)
})
test('wheel selects thrust without starting motion or changing gravity',()=>{
  const f=new Flight(), g=f.gravity
  assert.equal(f.throttle,2)
  f.adjustSpeed(true);fly(f,3)
  assert.equal(f.p.z,start)
  assert.equal(f.gravity,g)
  fly(f,8,'KeyW');assert.ok(f.v.length()>7.8&&f.v.length()<8.1)
  for(let i=0;i<12;i++)f.adjustSpeed(false)
  assert.equal(f.throttle,.25)
  fly(f,8,'KeyW');assert.ok(f.v.length()<.51)
})
test('Vesper surface thrust is independent of the primary system throttle',()=>{
  const f=new Flight()
  f.world=2
  f.adjustSpeed(true)
  assert.equal(f.canAdjustSpeed,false)
  f.selectSite(f.signals.findIndex(s=>s.id==='prism'))
  f.p.copy(f.target.p)
  f.p.z+=f.target.stop
  assert.ok(f.toggleLanding())
  assert.equal(f.canAdjustSpeed,false)
  fly(f,8)
  assert.ok(f.onGround&&f.canAdjustSpeed)
  f.adjustSpeed(true)
  assert.ok(f.throttle>1)
  assert.ok(f.toggleLanding())
  assert.equal(f.canAdjustSpeed,false)
  fly(f,8)
  assert.equal(f.landing,null)
  f.world=0
  assert.equal(f.throttle,2)
})
test('station keeping, acceleration and braking',()=>{
  const f=new Flight()
  fly(f,30)
  assert.equal(f.p.z,start)
  fly(f,3,'KeyW')
  assert.ok(f.p.z<start-3)
  fly(f,2,'KeyS')
  assert.ok(f.v.length()<.01)
})
test('assist holds an orbit and inertial integration preserves its radius',()=>{
  const f=new Flight()
  f.p.set(0,0,7*MASS)
  f.toggleOrbit()
  fly(f,20)
  const r=f.p.length()
  assert.ok(Math.abs(r-7*MASS)<.05)
  assert.ok(Math.abs(f.v.length()-Math.sqrt(mu/r))<.001)
  f.toggleOrbit()
  f.stabilised=false
  fly(f,180)
  assert.ok(Math.abs(r-f.p.length())<.005)
})
test('strafe, roll and vertical thrust; boost escapes the gravity well',()=>{
  const f=new Flight()
  fly(f,1,'Space','KeyD','KeyE')
  assert.ok(f.p.x>0&&f.p.y>0&&f.rot.z<0)
  f.p.set(0,0,2*MASS);f.v.setScalar(0)
  f.stabilised=false
  f.rot.set(0,1,0,0)
  fly(f,4,'ShiftLeft')
  assert.ok(f.p.z>2*MASS+15)
  const r=f.p.z
  fly(f,4)
  assert.ok(f.p.z>r)
})
test('target tracking recenters the hole and releases on steering',()=>{
  const f=new Flight()
  f.rot.set(0,1,0,0)
  f.tracking=true
  fly(f,3)
  assert.ok(forward.clone().applyQuaternion(f.rot).z<-.99)
  f.steer(30,0)
  assert.ok(!f.tracking)
})
test('horizon opens the Tesseract hub with a preserved trail and Continuum portal',()=>{
  const f=new Flight()
  fly(f,10,'KeyB')
  assert.ok(f.transit>0&&f.trail.length>150)
  fly(f,15)
  assert.equal(f.world,7)
  assert.equal(f.transit,0)
  assert.ok(f.trail.length>150)
  assert.equal(f.signals.length,8)
  // Enter the Continuum portal (index 0) and reach world 1 with the recording intact.
  f.p.copy(f.target.p)
  fly(f,.4)
  assert.ok(f.transit)
  fly(f,6)
  assert.equal(f.world,1)
  assert.equal(f.signals.length,2)
  assert.ok(f.trail.length>150)
  // Return to Tesseract via the single return black hole in Continuum, then enter Vesper.
  f.p.copy(f.signals[0].p)
  fly(f,.4)
  assert.ok(f.transit)
  fly(f,6)
  assert.equal(f.world,7)
  f.p.copy(tesseractToVesper)
  fly(f,.4)
  assert.ok(f.transit)
  fly(f,6)
  assert.equal(f.world,2)
  fly(f,7,'ShiftLeft')
  assert.equal(f.world,2)
  assert.ok(f.p.length()>=.97)
})
test('signal navigation, scans and assisted exit',()=>{
  const f=new Flight()
  for(let i=0;i<5;i++){
    f.cycleSite()
    f.autopilot()
    fly(f,36)
    assert.equal(f.world,0)
    assert.equal(f.auto,false,f.target.name+' missed '+f.p.toArray())
    assert.equal(f.scan(),f.target.log)
  }
  assert.equal(f.discoveries.size,5)
  f.world=7;f.p.copy(tesseractToVesper);f.v.setScalar(0);f.escort=-1
  fly(f,.4);fly(f,6)
  assert.equal(f.world,2)
  for(let i=0;i<3;i++){
    f.cycleSite()
    f.autopilot()
    fly(f,12)
    assert.equal(f.scan(),f.target.log)
  }
})
test('swept collisions stop boost tunnelling through small rocks',()=>{
  const rock=rocks.find(o=>o.radius<.034&&o.p.x<0)
  const f=new Flight()
  f.p.copy(rock.p);f.p.z-=.051
  f.v.set(0,0,-12)
  resolveContacts(f.p,f.v,0,0)
  assert.ok(f.p.z>rock.p.z&&f.v.z>0)
  for(const p of [giant,moonPosition(moons[0],14,f.p.clone())]){
    f.p.copy(p)
    f.v.set(1,0,0)
    resolveContacts(f.p,f.v,0,14)
    assert.ok(f.p.distanceTo(p)>.4)
  }
})
test('manual thrust cancels guidance',()=>{
  const f=new Flight()
  f.autopilot()
  fly(f,.4)
  fly(f,.1,'KeyA')
  assert.equal(f.auto,false)
})
test('the navigation marker follows the primary lensed image',()=>{
  const f=new Flight(),l=new Lens()
  l.update(f.p.length()/MASS)
  const target=f.p.clone().set(90,0,-920)
  const seen=l.apparent(f.p,target,MASS)
  assert.ok(Math.abs(seen.length()-1)<1e-6)
  assert.ok(seen.x>target.sub(f.p).normalize().x)
})
test('Schwarzschild shadow at infinity, photon sphere, and just outside horizon',()=>{
  const l=new Lens()
  for (const r of [100,32,8,2,1.5,1.01]){
    l.update(r)
    assert.ok(Math.abs(Math.sin(l.angle)*r/Math.sqrt(1-1/r)-criticalImpact)<1e-8)
    assert.ok(l.data[129*1536+350]<0 && l.data[129*1536+750]>0)
    assert.ok(l.data.every(Number.isFinite))
  }
  assert.ok(l.angle>Math.PI/2)
})
test('white hole portal in Tesseract enters inversion, repels ships, and returns to world 0',()=>{
  const f=new Flight()
  f.world=7;f.p.copy(tesseractToWhite);f.v.setScalar(0)
  fly(f,.2)
  assert.ok(f.transit>0 && f.dest===3)
  fly(f,6.2)
  assert.equal(f.world,3)
  f.discoveries.add('relic')
  f.toggleOrbit()
  assert.equal(f.orbit,false)
  f.stabilised=false;f.v.setScalar(0)
  const before=f.p.length()
  fly(f,3)
  assert.ok(f.p.length()>before)
  f.p.copy(returnGate);f.v.setScalar(0)
  fly(f,.2)
  assert.ok(f.transit>0 && f.dest===0)
  fly(f,6.2)
  assert.equal(f.world,0)
  assert.equal(f.p.z,start)
  assert.ok(f.discoveries.has('relic'))
})
test('fractal portal in Tesseract enters world 4 and resets recording on return',()=>{
  const f=new Flight()
  f.world=7; f.p.copy(tesseractToFractal); f.v.setScalar(0)
  fly(f,.2)
  assert.ok(f.dest===4)
  fly(f,6)
  assert.equal(f.world,4)
  f.p.copy(fractalReturn); f.v.setScalar(0)
  fly(f,6)
  assert.equal(f.world,0)
  assert.ok(f.tape[0].t>0)
  assert.equal(f.recordTime(-1),f.tape[0].t)
  assert.equal(f.recordTime(1),f.tape.at(-1).t)
  assert.ok(f.recordTime(0)>=f.tape[0].t)
})
test('sweep resamples a late recording with attitude, engine and station parallax',async()=>{
  const {History}=await import('../src/sweep.ts')
  const h=new History(),f=new Flight()
  f.clock=800
  f.tape[0].t=800
  fly(f,3,'KeyW','KeyQ')
  fly(f,1,'KeyS')
  const last=f.tape.at(-1)
  h.capture(f)
  const data=h.texture.image.data
  assert.ok(data.every(Number.isFinite))
  assert.equal(data[3],0)
  assert.ok(data[4*256+3]>.9)
  assert.ok(Math.abs(data[4*511+3]-last.thrust)<1e-5)
  const direction=f.p.clone().set(0,1,0).applyQuaternion(last.q)
  assert.ok(direction.distanceTo(f.p.clone().fromArray(data,4*1023))<1e-5)
  assert.notDeepEqual(data.slice(4096,4099),data.slice(-4,-1))
  h.texture.dispose()
})
test('Eos carries its planets and all outer scans can be reached in sequence',()=>{
  const f=new Flight(),idle=new Set()
  for(const i of [5,6,7,8,9,10]){
    f.selected=i
    f.autopilot()
    const start=f.clock
    while(f.auto&&f.clock-start<30)f.step(1/120,idle)
    assert.equal(f.auto,false)
    assert.equal(f.world,0)
    assert.ok(Math.abs(f.p.distanceTo(f.target.p)-f.target.stop)<.1)
    assert.ok(f.v.distanceTo(f.target.velocity)<.12)
    f.scan()
    assert.ok(f.discoveries.has(f.target.id))
    for(const [j,r] of [[6,156],[7,286],[9,396],[10,536],[15,226]]){
      const orbit=f.system.bodies[j]
      assert.ok(Math.abs(orbit.p.distanceTo(f.system.bodies[5].p)-r)<1e-6)
      const before=orbit.p.clone(),velocity=orbit.velocity.clone()
      f.system.at(f.clock+.001)
      assert.ok(orbit.p.clone().sub(before).multiplyScalar(1000).distanceTo(velocity)<.001)
      f.system.at(f.clock)
    }
  }
})

test('Lyra moons stay in the cleared lane or beyond the rings throughout their orbits',()=>{
  const pos=giant.clone()
  for(const moon of moons)for(let t=0;t<900;t+=3){
    const r=moonPosition(moon,t,pos).distanceTo(giant)
    assert.ok(Math.abs(r-moon.d)<1e-9)
    assert.ok(Math.abs(r-34.25)+moon.r<.081*20 || r-moon.r>2.25*20)
  }
})

test('quasar gate is open in Tesseract, spawns above the disc with orbit support, and returns to world 0',()=>{
  const f=new Flight()
  f.world=7; f.p.copy(tesseractToQuasar); f.v.setScalar(0)
  fly(f,.2)
  assert.ok(f.transit>0 && f.dest===5)
  fly(f,6)
  assert.equal(f.world,5)
  assert.ok(f.p.distanceTo(quasarSpawn)<.01)
  assert.ok(f.p.dot(QUASAR_AXIS)>18 && f.p.length()<80 && f.gm>0)
  f.toggleOrbit()
  assert.equal(f.orbit,true)
  f.p.copy(quasarReturn); f.v.setScalar(0)
  fly(f,.2)
  assert.ok(f.transit>0 && f.dest===0)
  fly(f,6)
  assert.equal(f.world,0)
  assert.equal(f.p.z,start)
})

test('supernova gate opens in Tesseract, spawns outside the expanding remnant, supports orbit assist and returns to world 0',()=>{
  const f=new Flight()
  f.world=7; f.p.copy(tesseractToSupernova); f.v.setScalar(0)
  fly(f,.2)
  assert.ok(f.transit>0 && f.dest===6)
  fly(f,6)
  assert.equal(f.world,6)
  assert.ok(f.p.distanceTo(supernovaSpawn)<.01)
  f.toggleOrbit()
  assert.equal(f.orbit,true)
  f.p.copy(supernovaReturn); f.v.setScalar(0)
  fly(f,.2)
  assert.ok(f.transit>0 && f.dest===0)
  fly(f,6)
  assert.equal(f.world,0)
})

test('finite disc and Eos cast umbra and penumbra at moving planets',()=>{
  const {system}=new Flight()
  for(const i of [1,6,7,9,10]){
    const {p,radius}=system.bodies[i],stellar=i!==1
    const radial=p.clone()
    if(stellar)radial.sub(system.bodies[5].p)
    radial.normalize()
    const tangent=radial.clone().cross(p.clone().set(0,1,0)).normalize()
    const sample=x=>illumination(p.clone().addScaledVector(radial,2.75*radius).addScaledVector(tangent,x*radius),system,normal,stellar)
    assert.ok(sample(0)<.01)
    assert.ok(sample(1)>0&&sample(1)<1)
    assert.ok(sample(3)>.98)
  }
})

test('Lyra moon eclipses follow the single body registered by the orrery',()=>{
  const {system}=new Flight()
  const moon=system.bodies.find(b=>b.id==='lyraMoon3')
  const p=moon.p.clone().addScaledVector(moon.p.clone().normalize(),3*moon.radius)
  assert.ok(illumination(p,system,normal,false)<.01)
  moon.radius=0
  assert.ok(illumination(p,system,normal,false)>.99)
})

test('Rime descent follows the planet, holds on touchdown and can reverse',()=>{
  const f=new Flight()
  assert.equal(f.toggleLanding(),false)
  f.selected=9
  assert.equal(f.toggleLanding(),false)
  f.autopilot()
  fly(f,25)
  const alt=()=>f.p.distanceTo(f.target.p)-f.target.radius
  const orbit=alt()
  assert.ok(f.toggleLanding())
  fly(f,6)
  assert.ok(alt()<orbit)
  f.toggleLanding()
  fly(f,5)
  assert.equal(f.landing,null)
  assert.ok(Math.abs(alt()-orbit)<.01)
  f.toggleLanding()
  let previous=alt()
  for(let i=0;i<3200;i++){
    f.step(1/120,new Set())
    assert.ok(alt()<=previous+1e-8 && alt()>0)
    previous=alt()
  }
  assert.ok(alt()<1e-6)
  assert.equal(f.landing.progress,1)
  assert.ok(f.v.distanceTo(f.target.velocity)<.001)
  assert.ok(f.toggleLanding())
  fly(f,18)
  assert.equal(f.landing,null)
  assert.equal(f.escort,9)
  assert.ok(Math.abs(alt()-orbit)<.01)
})

test('direct navigation shares cycle state and respects transition locks',()=>{
  const f=new Flight()
  assert.ok(f.selectSite(10))
  assert.equal(f.target.id,'ochre')
  f.autopilot()
  assert.equal(f.selectSite(f.signals.length),false)
  assert.ok(f.auto)
  assert.ok(f.selectSite(9))
  assert.equal(f.target.id,'rime')
  assert.equal(f.auto,false)
  f.cycleSite()
  assert.equal(f.target.id,'ochre')
  f.cycleSite()
  assert.equal(f.target.id,'lyraMoon1')
  assert.ok(f.selectSite(f.signals.length-1))
  f.cycleSite()
  assert.equal(f.selected,-1)
  f.transit=1
  assert.equal(f.selectSite(2),false)
  f.transit=0;f.world=7
  assert.ok(f.selectSite(5))
  assert.equal(f.target.id,'tessSupernova')
  assert.ok(f.selectSite(7))
  assert.equal(f.target.id,'tessReturn')
  assert.equal(f.selectSite(f.signals.length),false)
})

test('tesseract return black hole goes back to world 0 and tessManifold enters Apollonian canyon',()=>{
  const f=new Flight()
  f.world=7;f.p.copy(tesseractReturn);f.v.setScalar(0)
  f.step(1/120,new Set())
  assert.equal(f.dest,0)
  for(let i=0;i<900&&f.transit;i++)f.step(1/120,new Set())
  assert.equal(f.world,0)

  f.world=7;f.p.copy(tesseractToManifold);f.v.setScalar(0)
  f.step(1/120,new Set())
  assert.equal(f.dest,8)
  for(let i=0;i<900&&f.transit;i++)f.step(1/120,new Set())
  assert.equal(f.world,8)
  assert.equal(f.signals[0].id,'manifoldReturn')
  f.p.copy(f.signals[0].p)
  f.step(1/120,new Set())
  assert.equal(f.dest,0)
})

import {PlanetLight} from '../src/incident-light.ts'

test('local flight tracks a moving planet and rejoins the orbital path without teleporting',()=>{
  const f=new Flight()
  f.site={id:'rime',ceiling:4800,ground:(_,north)=>Math.max(0,Math.min(700,(north-(f.surface?.position.z??0))*.35))}
  f.selectSite(9);f.autopilot();fly(f,25)
  assert.ok(f.toggleLanding())
  fly(f,26)
  fly(f,5,'KeyW','ShiftLeft')
  const s=f.surface
  assert.ok(s.position.z< -2000&&s.position.y>=714.5)
  f.steer(250,-30)
  fly(f,2,'Space','KeyW')
  assert.ok(s.clearance>70&&Math.abs(s.position.x)>100)
  const before=f.p.clone().sub(f.target.p)
  f.toggleLanding()
  fly(f,1/120)
  assert.ok(before.distanceTo(f.p.clone().sub(f.target.p))<1e-6)
  fly(f,18)
  assert.equal(f.landing,null)
  assert.equal(f.escort,9)
})

test('planetshine follows angular area and phase independently of ship shadow',()=>{
  const f=new Flight(),light=new PlanetLight(),body=f.system.bodies[1]
  const axis=body.p.clone().normalize().negate()
  const at=d=>light.update(body.p.clone().addScaledVector(axis,d*body.radius),{bodies:[body]}).strength
  const full=at(2)
  assert.ok(full>1&&light.direction.dot(axis)<-.999)
  assert.ok(Math.abs(at(4)*4-full)<1e-6)
  assert.ok(at(-2)<full*.02)
  assert.equal(at(30),0)
})
