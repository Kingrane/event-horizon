import test from 'node:test'
import assert from 'node:assert/strict'
import {Vector3,Quaternion} from 'three'
import {Globe,direction,faceAt,project,nearby,tileAt} from '../src/globe.ts'
import {bakeTile,coordinate,segments,tileSize} from '../src/rime-height.ts'
import {patchData} from '../src/globe-mesh.ts'
import {Flight} from '../src/flight.ts'
import {SURFACE_IDS} from '../src/surface-profiles.ts'
import {METRES_PER_UNIT} from '../src/scale.ts'
const up=new Vector3(0,1,0)

test('sphere chart boundaries and corners share elevations and the same radial points',()=>{
  const globe=new Globe(23*METRES_PER_UNIT,(x,z)=>Math.sin(x*.003)*31+Math.cos(z*.004)*26)
  const g=globe.grid,edge=tileSize*(g.half+.5)
  for(let face=0;face<6;face++)for(const u of [-edge,edge])for(const v of [-edge,-540,0,edge]){
    const p=direction(new Vector3(),face,u,v,g)
    const tiles=nearby(p,g)
    const faces=new Set(tiles.map(t=>t.face))
    assert.ok(faces.size>=2)
    for(const f of faces){
      const uv=project(p,f,g)
      assert.ok(direction(new Vector3(),f,uv.x,uv.z,g).distanceTo(p)<1e-12)
      assert.ok(Math.abs(globe.samples[f](uv.x,uv.z)-globe.samples[face](u,v))<.001)
    }
  }
})

test('streamed triangle, synchronous probe and curved vertex agree away from the pole',()=>{
  const globe=new Globe(2.4*METRES_PER_UNIT,(x,z)=>20+10*Math.sin(x*.003+z*.003))
  const g=globe.grid
  for(let face=0;face<6;face++){
    const u=coordinate(37,13),v=coordinate(-9,32)
    const p=direction(new Vector3(),face,u,v,g)
    assert.equal(faceAt(p),face)
    const {x,z}=tileAt(p,g)
    globe.orient(new Quaternion().setFromUnitVectors(up,p))
    const heights=bakeTile(globe.samples[face],x,z)
    const data=patchData(heights,face,x,z,g)
    const index=32*(segments+1)+13
    const vertex=new Vector3().fromArray(data.positions,index*3).add(new Vector3().fromArray(data.center))
    const h=globe.ground(0,0,()=>heights)
    assert.ok(Math.abs(h-globe.ground(0,0,()=>undefined))<1e-5)
    assert.ok(vertex.distanceTo(p.multiplyScalar(g.r+h/10))<.001)
    assert.ok(vertex.dot(new Vector3().fromArray(data.normals,index*3))>0)
  }
})

const idle=new Set(),cruise=new Set(['KeyB'])
function step(f,seconds,keys=idle){
  for(let i=0;i<Math.round(120*seconds);i++)f.step(1/120,keys)
}
function land(id){
  const f=new Flight()
  f.site={id,ceiling:4800,ground:()=>0}
  f.selectSite(f.signals.findIndex(s=>s.id===id))
  f.p.copy(f.target.p).addScaledVector(up,f.target.stop)
  assert.ok(f.toggleLanding())
  step(f,6.1)
  return f
}
const radial=f=>f.p.clone().sub(f.target.p).normalize()
test('full great circle, both poles, reversible launch and re-entry from a different hemisphere',()=>{
  for(const id of SURFACE_IDS){
    const f=land(id),origin=radial(f)
    step(f,3,cruise)
    const start=radial(f)
    for(let i=0;i<4;i++){
      step(f,22.5,cruise)
      assert.ok(Math.abs(start.dot(radial(f))-Math.cos((i+1)*Math.PI/2))<1e-8,id)
      assert.ok(Math.abs(f.rot.length()-1)<1e-9)
    }
    step(f,37,cruise)
    step(f,3.2)
    const remote=radial(f)
    assert.ok(remote.dot(origin)<-.7&&f.surface.clearance>0)
    const q=f.rot.clone()
    f.toggleLanding()
    step(f,1/120)
    assert.ok(q.angleTo(f.rot)<.001)
    step(f,2)
    f.toggleLanding()
    step(f,3.3)
    assert.ok(remote.distanceTo(radial(f))<1e-8)
    f.toggleLanding()
    step(f,4.05)
    assert.equal(f.landing,null)
    assert.ok(remote.distanceTo(radial(f))<1e-5,id)
    assert.ok(f.toggleLanding())
    step(f,6.1)
    assert.ok(remote.distanceTo(radial(f))<1e-5,id)
  }
})
