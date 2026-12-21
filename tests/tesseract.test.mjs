import test from 'node:test'
import assert from 'node:assert/strict'
import {Flight} from '../src/flight.ts'
import {SURFACE_IDS,makeSurfaceElevation,surfaceKindForId} from '../src/surface-profiles.ts'
import {sites} from '../src/system.ts'

function through(f,id){
  const from=f.world
  const i=f.signals.findIndex(s=>s.id===id)
  assert.ok(i>=0&&f.selectSite(i),id)
  f.autopilot()
  const keys=new Set()
  for(let n=0;n<25*120&&f.world===from;n++)f.step(1/120,keys)
  assert.notEqual(f.world,from,id)
}

test('Event horizon enters Tesseract hub (6 portals), swaps cleanly to Continuum and preserves recording',()=>{
  const f=new Flight(),keys=new Set(['KeyB'])
  for(let n=0;n<35*120&&!f.world;n++)f.step(1/120,keys)
  assert.equal(f.world,7)
  assert.equal(f.signals.length,6)
  const tape=f.tape
  assert.ok(tape.length>3)

  // Fly straight into the Continuum portal (former world 1).
  through(f,'continuumGate')
  assert.equal(f.world,1)
  assert.equal(f.tape,tape)

  // Scrub W inside Continuum, hop into Tesseract and back to Continuum preserving W.
  f.w=.43
  const time=f.recordTime()
  through(f,'tessGate')
  assert.equal(f.world,7)
  for(let i=0;i<240;i++)f.step(1/120,new Set(['KeyZ']))
  assert.ok(f.w<0)
  through(f,'continuumGate')
  assert.equal(f.world,1)
  assert.equal(f.w,.43)
  assert.equal(f.tape,tape)
  assert.equal(f.recordTime(),time)
})

test('Fast 6s descent / 4s ascent works on every surface',()=>{
  assert.ok(SURFACE_IDS.has('cirrus'))
  const pixels=new Uint8Array(256*256*2)
  for(const id of SURFACE_IDS){
    const f=new Flight()
    f.world=sites[2].some(s=>s.id===id)?2:0
    const idx=f.signals.findIndex(s=>s.id===id)
    assert.ok(idx>=0,id)
    const body=f.signals[idx]
    f.selectSite(idx)
    f.p.copy(body.p).add({x:0,y:0,z:body.stop})
    assert.ok(f.toggleLanding(),`toggleLanding failed for ${id}`)
    for(let i=0;i<Math.ceil(6.5*120);i++)f.step(1/120,new Set())
    const sample=makeSurfaceElevation(surfaceKindForId(id),pixels)
    assert.ok(Math.abs(sample(0,0)*10-f.landing.floor)<1e-6,id)
    assert.equal(f.onGround,true,`did not land on ${id}`)
    assert.ok(f.toggleLanding(),`takeoff failed for ${id}`)
    for(let i=0;i<Math.ceil(4.5*120);i++)f.step(1/120,new Set())
    assert.equal(f.landing,null,`did not return to orbit from ${id}`)
  }
})
