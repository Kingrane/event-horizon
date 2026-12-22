import test from 'node:test'
import assert from 'node:assert/strict'
import {Flight} from '../src/flight.ts'
const fly=(f,s,...codes)=>{
  const keys=new Set(codes)
  for(let i=0;i<120*s;i++)f.step(1/120,keys)
}
function arrive(rescue=false){
  const f=new Flight()
  f.world=2
  f.site={id:'ice',ceiling:4800,ground:()=>0}
  f.p.set(0,0,24)
  f.v.setScalar(0)
  if(rescue){
    f.autopilot()
    fly(f,10)
    f.scan()
    for(let i=0;i<4200&&f.defense.phase!=='saved';i++){
      if(f.defense.warn&&f.defense.ready)f.scan()
      fly(f,1/120)
    }
    assert.equal(f.defense.phase,'saved')
    assert.ok(!f.auto)
  }else f.selectSite(0)
  assert.equal(f.target.id,'ice')
  f.autopilot()
  fly(f,10)
  assert.ok(!f.auto)
  assert.doesNotMatch(f.scan(),/Kepler/)
  assert.ok(f.toggleLanding())
  fly(f,6.1)
  assert.ok(f.onNix)
  assert.ok(Math.abs(f.nix.range-4800)<1&&Math.abs(f.nix.bearing)<.001)
  return f
}
test('Rescue tunes Nix, then manual flight and a local scan unlock the fourth transmission',()=>{
  const f=arrive(true)
  f.scan()
  assert.ok(!f.nix.recovered)
  fly(f,10,'KeyW')
  fly(f,.8)
  assert.match(f.scan(),/Kepler/)
  assert.ok(f.nix.recovered)
  assert.ok(f.nix.log(true).length>f.nix.log(false).length)
  assert.ok(!new Flight().nix.recovered)
})
test('Independent visit, overshoot, launch and re-entry preserve the surface coordinates',()=>{
  const f=arrive()
  fly(f,12,'KeyW')
  fly(f,1)
  assert.ok(Math.abs(f.nix.bearing)>3)
  const d=f.nix.range
  f.toggleLanding()
  fly(f,4.1)
  assert.ok(f.toggleLanding())
  fly(f,6.1)
  assert.ok(Math.abs(f.nix.range-d)<2)
  fly(f,2,'KeyS')
  fly(f,1)
  assert.ok(f.nix.range<450)
  fly(f,6,'Space')
  f.scan()
  assert.ok(!f.nix.recovered)
  fly(f,6,'ControlLeft')
  assert.match(f.scan(),/Kepler/)
  assert.equal(f.defense.phase,'idle')
})
