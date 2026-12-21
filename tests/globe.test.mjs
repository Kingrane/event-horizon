import test from 'node:test'
import assert from 'node:assert/strict'
import {Vector3,Quaternion} from 'three'
import {Globe,direction,faceAt,project,nearby,tileAt} from '../src/globe.ts'
import {bakeTile,coordinate,segments,tileSize} from '../src/rime-height.ts'
import {patchData,ridgeData,ridgeSize,ridgePitch} from '../src/globe-mesh.ts'
import {Flight} from '../src/flight.ts'
import {SURFACE_IDS,makeRegion,makeSurfaceElevation} from '../src/surface-profiles.ts'
import {sites} from '../src/system.ts'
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

test('regional relief keeps the same radial samples while the window recentres',()=>{
  for(const radius of [8*METRES_PER_UNIT,2.15*10/.00018]){
    const globe=new Globe(radius,(x,z)=>55+40*Math.sin(x*.003)*Math.cos(z*.004))
    const {grid:g,samples}=globe,face=1
    const a=ridgeData(samples[face],face,1,1,g),b=ridgeData(samples[face],face,2,1,g)
    const stride=tileSize/ridgePitch(g)
    const point=(sheet,i)=>new Vector3().fromArray(sheet.patch.positions,3*i)
      .add(new Vector3().fromArray(sheet.patch.center))
    for(let i=0;i<ridgeSize;i+=7)for(let j=stride;j<ridgeSize;j+=5){
      const k=i*ridgeSize+j
      assert.ok(point(a,k).distanceTo(point(b,k-stride))<.002)
      assert.equal(a.map[k],b.map[k-stride])
      assert.ok(Math.abs((point(a,k).length()-g.r)-(2*a.map[k]-90))<1.002)
    }
    const mid=(ridgeSize*ridgeSize-1)/2
    assert.ok(Math.abs(point(a,mid).length()-g.r-samples[face](tileSize,tileSize))<.001)
  }
})

test('Nereid pad and the lagoon ahead remain above and at sea level for any first approach',()=>{
  let seed=6729
  const pixels=Uint8Array.from({length:256*256*2},()=>((seed=Math.imul(seed,1664525)+1013904223)>>>24))
  const profile=makeSurfaceElevation(3,pixels),region=makeRegion(3,pixels)
  for(const angle of [0,1.21,Math.PI]){
    const datum=new Quaternion().setFromAxisAngle(new Vector3(1,0,0),angle)
    const g=new Globe(8*METRES_PER_UNIT,profile,datum,region)
    assert.equal(g.ground(0,0,()=>undefined),140)
    assert.equal(g.ground(0,6000,()=>undefined),0)
    const beach=g.samples[0](0,-75)
    assert.ok(beach>0&&beach<14)
  }
})

const idle=new Set(),cruise=new Set(['KeyB'])
function step(f,seconds,keys=idle){
  for(let i=0;i<Math.round(120*seconds);i++)f.step(1/120,keys)
}
function land(id){
  const f=new Flight()
  f.world=sites[2].some(s=>s.id===id)?2:0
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
    assert.ok(remote.distanceTo(radial(f))<3e-5,id)
    assert.ok(f.toggleLanding())
    step(f,6.1)
    assert.ok(remote.distanceTo(radial(f))<3e-5,id)
  }
})

test('full low flight continues around the sphere without engaging high cruise',async()=>{
  const {SurfaceFlight}=await import('../src/surface-flight.ts')
  const s=new SurfaceFlight(),site={ground:()=>0,ceiling:4800}
  const keys=new Set(['ShiftLeft','KeyW'])
  const radius=2.4*METRES_PER_UNIT
  let far=false
  // The straight path has constant curvature. Use longer integration steps
  // on the flat test shell to cover 282,548 km without waiting 18 hours.
  while(s.distance<Math.PI*2*radius){
    s.step(site,1,keys,0,0,4,radius)
    if(up.clone().applyQuaternion(s.frame).y<-.99999)far=true
    assert.ok(s.distance<3*Math.PI*radius&&s.velocity.length()>0)
  }
  assert.ok(far&&s.cruise===0&&s.velocity.length()>4319)
  assert.ok(up.angleTo(up.clone().applyQuaternion(s.frame))<.0001)
})

test('L during steered globe cruise and Space at ceiling both leave from the current vertical',()=>{
  for(const launch of ['cruise','ceiling']){
    const f=land('ochre')
    f.adjustSpeed(true)
    step(f,13,cruise)
    f.steer(420,0)
    step(f,12,cruise)
    if(launch==='ceiling')step(f,3.2)
    const here=radial(f)
    if(launch==='cruise')f.toggleLanding()
    else step(f,3,new Set(['Space','ShiftLeft']))
    assert.ok(f.landing.rising)
    for(let i=0;i<490&&f.landing;i++){
      f.step(1/120,idle)
      assert.ok(radial(f).distanceTo(here)<1e-8)
    }
    assert.equal(f.landing,null)
  }
})
