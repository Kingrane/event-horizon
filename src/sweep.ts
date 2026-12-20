import * as T from 'three'
import type { Flight } from './flight.ts'
import { random,Orrery } from './system.ts'

const V=T.Vector3
type Slice={lo:number;hi:number;color:T.Color}
type Point={x:number;y:number;color:T.Color}

// Orthographic slit scan. Build two supporting contours per strip from
// the actual hull triangles / instanced station parts, with their finishes.
function profile(model:T.Object3D,side:boolean,count:number){
  const vertices:Point[]=[]
  const local=new T.Matrix4(),instance=new T.Matrix4(),point=new V()
  model.updateWorldMatrix(true,true)
  const inverse=model.matrixWorld.clone().invert()
  let left=Infinity,right=-Infinity
  model.traverse(o=>{
    const mesh=o as T.Mesh,inst=o as T.InstancedMesh
    if(!(o instanceof T.Mesh)||(mesh.material as T.Material).transparent)return
    const a=mesh.geometry.attributes.position
    for(let i=0;i<(inst.isInstancedMesh?inst.count:1);i++){
      local.multiplyMatrices(inverse,o.matrixWorld)
      if(inst.isInstancedMesh){inst.getMatrixAt(i,instance);local.multiply(instance)}
      for(let j=0;j<a.count;j++){
        point.fromBufferAttribute(a,j).applyMatrix4(local)
        const x=side?point.z:point.x
        const y=side?point.y*.87+point.x*.42:point.y+.18*point.z
        vertices.push({x,y,color:(mesh.material as T.MeshStandardMaterial).color})
        left=Math.min(x,left);right=Math.max(x,right)
      }
    }
  })
  const bins:Slice[]=Array.from({length:count},()=>({lo:Infinity,hi:-Infinity,color:new T.Color()}))
  for(const v of vertices){
    const ix=Math.min(count-1,Math.floor(count*(v.x-left)/(right-left)))
    const cell=bins[ix]
    const y=v.y/(right-left)
    cell.lo=Math.min(cell.lo,y)
    if(y>cell.hi){cell.hi=y;cell.color.copy(v.color)}
  }
  for(let i=0;i<count;i++){
    if(!isFinite(bins[i].hi)){
      const sample=bins.slice(i+1).find(b=>isFinite(b.hi))??bins[i-1]
      bins[i]={...sample}
    }
  }
  return bins
}

export function buildSweep(ship:T.Group,station?:T.Group){
  const model=(ship.children.find(c=>c instanceof T.LOD) as T.LOD).levels[1].object
  const bow=profile(model,false,98),side=profile(model,true,85)
  const profiles=station?[bow,side,profile(station,false,89),profile(station,true,91)]:[bow,side,bow,side]
  const randomUnit=random(9725)
  const layout:number[]=[],section:number[]=[],finish:number[]=[]
  // axis, offset perpendicular to the strand, elevation, width, cross section, rotation
  const lanes=[
    [2,-3.6,1.3,3.8,0,1.52],[2,4.2,-1.7,4.7,1,1.76],
    [2,1.1,3.85,4.4,2,.07],[2,-1.22,-3.12,3.9,0,-.08],
    [2,-6.8,-3.6,3.6,3,.4],[2,6.6,3.7,4.8,2,.23],
    [2,-2.5,6.7,2.1,0,1.6],[2,3.2,-6.3,3.7,1,.03],
    [1,-4.45,-4.9,3.1,1,.18],[1,3.68,-7.3,2.9,0,1.58],
    [1,6.32,-1.7,4.1,3,.05],[1,-6.1,1.2,3.3,2,.04],
    [1,-2.9,4.3,2.5,0,.24],[1,4.4,5.63,3.5,1,.15],
    [0,2.78,-6.71,2.48,1,1.6],[0,-4.25,-3.1,4.9,2,1.55],
    [0,-5.64,4.25,4.5,0,.02],[0,3.71,3.8,3.9,3,1.42],
    [0,6.3,-1.6,5.21,2,-.18],[0,-3.45,7.23,1.84,1,1.62],
    [1,2.1,-12,2.2,0,.03],[1,-3.7,-13.1,3.8,1,.03],
    [0,2.4,-12.,4.6,1,1.55],[0,-2.36,-11.2,2.9,0,1.55],
    [0,-5.7,-17.5,6.6,2,1.37],[1,-1.4,-17.7,1.6,3,-.08],
    [1,6.6,-19.,4.9,1,1.65],[0,1.,-21.1,2.5,3,1.55],
    [1,1.1,10.5,3.5,3,1.35],[0,-1.83,13.,4.3,1,-.07],
    [0,4.,16.8,2.2,2,1.62],[1,4.4,18.3,4.8,0,.03]
  ]
  for(let index=0;index<lanes.length;index++){
    const [axis,h,k,width,shape,angle]=lanes[index]
    const bins=profiles[shape]
    for(let i=0;i<bins.length;i++){
      const b=bins[i],seed=randomUnit()
      const pad=(.018+seed*.18)*(i%9===1?1.55:1.)
      const y=(b.hi+b.lo)*width*.37
      const thickness=Math.max(.035,(b.hi-b.lo)*width*.58)+pad
      layout.push(axis,h,k,angle)
      section.push(((i+.5)/bins.length-.5)*width,y,width/bins.length*(.86+.13*seed),thickness)
      finish.push(.32*b.color.r+.5*b.color.g+.18*b.color.b,seed,index/lanes.length,shape)
    }
  }
  // A continuous swept contour with a triangular, bevelled shoulder.
  // Vertices on opposite sides have different time offsets in the slice.
  const contour=[[-.49,-.48],[.49,-.45],[.22,.50]]
  const positions:number[]=[],normals:number[]=[],indices:number[]=[]
  const n=contour.length
  const divisions=12
  for(let i=0;i<=divisions;i++)for(let j=0;j<n;j++){
    const [x,y]=contour[j], [x1,y1]=contour[(j+1)%n], [x0,y0]=contour[(j+n-1)%n]
    positions.push(x,y,i/divisions-.5)
    normals.push(y1-y0,x0-x1,0)
    if(i===divisions)continue
    const a=i*n+j,b=i*n+(j+1)%n
    indices.push(a,b,a+n,b,b+n,a+n)
  }
  const geo=new T.InstancedBufferGeometry()
  geo.setIndex(indices)
  geo.setAttribute('position',new T.Float32BufferAttribute(positions,3))
  geo.setAttribute('normal',new T.Float32BufferAttribute(normals,3))
  for(const [name,values] of Object.entries({layout4:layout,section,finish})){
    geo.setAttribute(name,new T.InstancedBufferAttribute(new Float32Array(values),4))
  }
  geo.instanceCount=layout.length/4
  return geo
}

const samples=512
export class History {
  private pixels=new Float32Array(samples*3*4)
  texture=new T.DataTexture(this.pixels,samples,3,T.RGBAFormat,T.FloatType)
  private source?:Flight['tape']
  capture(f:Flight){
    if(f.tape===this.source)return
    this.source=f.tape
    const past=new Orrery(), delta=new V()
    const list=f.tape,box=new T.Box3()
    for(const state of list)box.expandByPoint(state.p)
    const center=box.getCenter(new V()),extent=Math.max(1,box.getSize(new V()).length())
    const p=new V(),q=new T.Quaternion(),direction=new V()
    let j=0
    for(let i=0;i<samples;i++){
      const t=f.recordTime(2*i/(samples-1)-1)
      while(j<list.length-2&&list[j+1].t<t)j++
      const a=list[j],b=list[j+1]??a
      const mix=(t-a.t)/Math.max(.00001,b.t-a.t)
      p.lerpVectors(a.p,b.p,mix).sub(center).multiplyScalar(2/extent)
      q.slerpQuaternions(a.q,b.q,mix)
      direction.set(0,1,0).applyQuaternion(q)
      past.at(t)
      delta.copy(past.bodies[0].p).sub(center).addScaledVector(p,-extent*.5)
      const close=1/(1+delta.length()*.06)
      delta.normalize()
      this.pixels.set([delta.x,delta.y,delta.z,close],(2*samples+i)*4)
      this.pixels.set([p.x,p.y,p.z,T.MathUtils.lerp(a.thrust,b.thrust,mix)],i*4)
      this.pixels.set([direction.x,direction.y,direction.z,T.MathUtils.lerp(a.bank,b.bank,mix)],(samples+i)*4)
    }
    this.texture.needsUpdate=true
  }
}
