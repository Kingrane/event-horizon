import test from 'node:test'
import assert from 'node:assert/strict'
import {Flight, mu, start, forward} from '../src/flight.ts'
import {Lens, criticalImpact} from '../src/lens.ts'
function fly(f, seconds, ...buttons) {
  const keys=new Set(buttons)
  for(let i=0;i<120*seconds;i++) f.step(1/120,keys)
}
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
  f.p.set(0,0,7)
  f.toggleOrbit()
  fly(f,20)
  const r=f.p.length()
  assert.ok(Math.abs(r-7)<.05)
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
  f.p.set(0,0,3);f.v.setScalar(0)
  f.stabilised=false
  f.rot.set(0,1,0,0)
  fly(f,4,'ShiftLeft')
  assert.ok(f.p.z>20)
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
test('horizon triggers one ten second passage with history',()=>{
  const f=new Flight()
  fly(f,5,'ShiftLeft')
  assert.ok(f.transit>0&&f.trail.length>150)
  while(f.transit<7.95)f.step(1/120,new Set())
  assert.equal(f.p.z,22)
  fly(f,2.1)
  assert.equal(f.transit,0)
  assert.equal(f.world,1)
  assert.ok(f.trail.length<5)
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
