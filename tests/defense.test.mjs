import test from 'node:test'
import assert from 'node:assert/strict'
import {Flight} from '../src/flight.ts'
const none=new Set()
function run(f,seconds,keys=none){
  for(let i=0;i<Math.round(seconds*120);i++)f.step(1/120,keys)
}
function arrive(){
  const f=new Flight()
  f.world=2
  f.p.set(0,0,24)
  f.v.setScalar(0)
  return f
}
function near(){
  const f=arrive()
  f.autopilot()
  run(f,10)
  assert.equal(f.target.id,'beacon')
  assert.equal(f.auto,false)
  return f
}
test('Vesper SOS never steers or starts combat by itself and keeps N order',()=>{
  const f=arrive()
  assert.ok(f.distress&&!f.auto)
  f.scan()
  assert.equal(f.defense.phase,'idle')
  f.cycleSite()
  assert.equal(f.target.id,'ice')
  f.selectSite(-1)
  assert.equal(f.target,undefined)
  const g=near()
  run(g,30)
  assert.equal(g.defense.phase,'idle')
})
test('Three timed pulses rescue the beacon without changing flight physics',()=>{
  const f=near(),control=near()
  f.scan()
  run(f,4);run(control,4)
  assert.equal(f.defense.visible,false)
  for(let i=0;i<3600;i++){
    if(f.defense.warn&&f.defense.ready)f.scan()
    f.step(1/120,none)
    control.step(1/120,none)
  }
  assert.equal(f.defense.phase,'saved')
  assert.equal(f.defense.hull,3)
  assert.ok(f.p.equals(control.p)&&f.rot.equals(control.rot)&&f.v.equals(control.v))
  f.scan()
  assert.equal(f.defense.phase,'saved')
})
test('Missed shields take the beacon offline, retry works and boost leaves the fight',()=>{
  const f=near()
  f.scan()
  run(f,6)
  f.scan()
  assert.equal(f.defense.pulseAge,0)
  run(f,21)
  assert.equal(f.defense.phase,'offline')
  assert.equal(f.defense.hull,0)
  f.scan()
  assert.equal(f.defense.phase,'pass')
  assert.equal(f.defense.hull,3)
  run(f,1.5,new Set(['KeyA','ShiftLeft']))
  assert.equal(f.defense.phase,'away')
  assert.equal(f.world,2)
  assert.ok(f.discoveries.has('beacon'))
})
