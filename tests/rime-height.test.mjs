import test from 'node:test'
import assert from 'node:assert/strict'
import {Mesh,PlaneGeometry,Raycaster,Vector3,Quaternion} from 'three'
import {axis,bakeBasin,groundAt,segments} from '../src/rime-height.ts'
import {toBasin,fromBasin} from '../src/basin-frame.ts'

test('height and contact normals match rendered triangles on both diagonals',()=>{
  let seed=6729
  const pixels=Uint8Array.from({length:256*256*2},()=>((seed=Math.imul(seed,1664525)+1013904223)>>>24))
  const heights=bakeBasin(pixels)
  const grid=new PlaneGeometry(2,2,segments,segments).rotateX(-Math.PI/2)
  const pos=grid.attributes.position
  for(let i=0;i<pos.count;i++)pos.setXYZ(i,axis[i%axis.length],heights[i],axis[Math.floor(i/axis.length)])
  const mesh=new Mesh(grid)
  assert.equal(groundAt(heights,0,0).metres,0)
  assert.equal(groundAt(heights,74000,0),null)
  for(const [x,z] of [[15.8,-19.2],[-135.1,289.6],[835.2,902.3],[5101.6,3732.8],[-7350,7]]){
    const hit=new Raycaster(new Vector3(x,1000,z),new Vector3(0,-1,0)).intersectObject(mesh)[0]
    const {metres,normal}=groundAt(heights,10*x,-10*z)
    assert.ok(Math.abs(hit.point.y*10-metres)<1e-5)
    assert.ok(hit.face.normal.dot(new Vector3(normal.east,normal.up,-normal.north))>.999999)
  }
})

test('Rime tangent coordinates follow a moving planet in metres',()=>{
  const attitude=new Quaternion().setFromAxisAngle(new Vector3(1,2,-1).normalize(),1.1)
  const local=new Vector3(13000,170,-600)
  for(const center of [new Vector3(0,0,800),new Vector3(-1200,93,0)]){
    const p=fromBasin(local,center,7,attitude)
    assert.ok(toBasin(p,center,7,attitude).distanceTo(local)<.0001)
  }
})
