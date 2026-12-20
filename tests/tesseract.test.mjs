import test from 'node:test'
import assert from 'node:assert/strict'
import {Flight} from '../src/flight.ts'

function through(f,id){
  const from=f.world
  const i=f.signals.findIndex(s=>s.id===id)
  assert.ok(i>=0&&f.selectSite(i))
  f.autopilot()
  const keys=new Set()
  for(let n=0;n<12*120&&f.world===from;n++)f.step(1/120,keys)
  assert.notEqual(f.world,from,id)
}

test('Time fold preserves the recording and restores the original slice after scrubbing',()=>{
  const f=new Flight(),keys=new Set(['KeyB'])
  for(let n=0;n<35*120&&!f.world;n++)f.step(1/120,keys)
  assert.equal(f.world,1)
  const tape=f.tape
  assert.ok(tape.length>3)
  f.w=.43
  const time=f.recordTime()
  through(f,'tessGate')
  assert.equal(f.world,7)
  assert.equal(f.signals.length,0)
  for(let i=0;i<240;i++)f.step(1/120,new Set(['KeyZ']))
  assert.ok(f.w<0)
  f.p.x+=120
  f.autopilot()
  for(let n=0;n<900&&f.transit;n++)f.step(1/120,new Set())
  assert.equal(f.world,1)
  assert.equal(f.w,.43)
  assert.equal(f.tape,tape)
  assert.equal(f.recordTime(),time)
  for(let i=0;i<120;i++)f.step(1/120,new Set())
  assert.equal(f.transit,0)
})
