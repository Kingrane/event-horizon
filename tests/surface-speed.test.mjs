import test from 'node:test'
import assert from 'node:assert/strict'
import {SurfaceFlight,belly,surfaceSteps,surfaceCruise,surfaceBoost} from '../src/surface-flight.ts'

const plain={id:'flat',radius:48000,ceiling:4800,ground:()=>0}
const go=new Set(['KeyW']),boost=new Set(['KeyW','ShiftLeft']),stop=new Set()

test('surface throttle changes speed smoothly and brakes into a hover',()=>{
  const f=new SurfaceFlight()
  for(const scale of surfaceSteps){
    for(let i=0;i<480;i++)f.step(plain,1/120,go,0,0,scale)
    assert.ok(Math.abs(f.velocity.length()-surfaceCruise*scale)<.1)
  }
  const before=f.velocity.length()
  f.step(plain,1/120,boost,0,0,2)
  assert.ok(f.velocity.length()>before&&f.velocity.length()<before+40)
  for(let i=0;i<480;i++)f.step(plain,1/120,boost,0,0,2)
  assert.ok(Math.abs(f.velocity.length()-2*surfaceBoost)<.1)
  for(let i=0;i<240;i++)f.step(plain,1/120,stop,0,0)
  assert.ok(f.velocity.length()<.25)
})

test('maximum boost clears a ridge and continues beyond the old local boundary',()=>{
  const site={...plain,ground:(_,north)=>Math.max(0,600-Math.abs(north-f.position.z-5000))}
  const f=new SurfaceFlight()
  let crest=0
  for(let i=0;i<120*32;i++){
    f.step(site,1/120,boost,0,0,2)
    const north=-f.position.z
    crest=Math.max(crest,f.position.y)
    assert.ok(f.position.y>=site.ground(0,0)+belly)
  }
  assert.ok(crest>590&&-f.position.z>site.radius&&f.velocity.length()>2100)
})
