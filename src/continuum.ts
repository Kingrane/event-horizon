import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import noise from './noise.glsl?raw'
import metal from './metal.glsl?raw'
import { exit, sites, random } from './system.ts'
import type { Flight } from './flight.ts'
const V=T.Vector3,step=5.5
const vs=`
varying vec3 vPos,vNormal,vLocal;
varying float seed;
void main(){
  vLocal=position;
  seed=instanceColor.r;
  vNormal=mat3(modelMatrix)*mat3(instanceMatrix)*normal;
  // Wrap each beam separately at the limit of visibility. The other
  // layers rotate in W so they must wrap in their own local coordinates.
  mat4 basis=modelMatrix*instanceMatrix;
  mat3 axes=mat3(normalize(basis[0].xyz),normalize(basis[1].xyz),normalize(basis[2].xyz));
  float span=length(basis[0].xyz);
  vec3 relative=transpose(axes)*(cameraPosition-basis[3].xyz);
  vec3 step3=vec3(5.5,span,span);
  vec3 repeatOffset=floor(relative/step3+.5)*step3;
  vLocal.x+=repeatOffset.x/span;
  vPos=(basis*vec4(position,1.)).xyz+axes*repeatOffset;
  gl_Position=projectionMatrix*viewMatrix*vec4(vPos,1.);
}`
const portal=`
varying vec3 normalView;
uniform float now,alignment;
void main(){
  float edge=pow(1.-abs(normalize(normalView).z),2.);
  float waves=.5+.5*sin(46.*edge-now*2.);
  vec3 c=mix(vec3(1.,.39,.06),vec3(.35,.76,1.),alignment);
  gl_FragColor=vec4(c*(edge*(1.+waves)*2.5+.1+alignment*.48),.19+edge*.68+alignment*.2);
}`
export class Continuum {
  scene=new T.Scene()
  camera=new T.PerspectiveCamera(49,1,.006,135)
  private frame=new T.Group()
  private lattice=new T.Group()
  private secondary=new T.Group()
  private threads=new T.Group()
  private now={value:0}
  private align={value:0}
  private gate=new T.Group()
  private hyper=new T.InstancedMesh(new T.CylinderGeometry(.017,.017,1,6),new T.MeshBasicMaterial({color:new T.Color(2.4,1.3,.46)}),32)
  private corners=Array.from({length:16},()=>new V())
  private memory=new T.Group()
  private echoes:T.InstancedMesh
  private journey?:T.CatmullRomCurve3
  private origin?:T.Vector3[]
  private obj=new T.Object3D()
  private vertical=new V(0,1,0)
  private midpoint=new V()
  private local=new V()
  private inv=new T.Quaternion()
  constructor(grain:T.Texture,ship:T.Group){
    const shapes:T.BufferGeometry[]=[]
    const lod=ship.children.find(part=>part instanceof T.LOD) as T.LOD
    const model=lod.levels[1].object
    model.updateMatrixWorld(true)
    model.traverse(o=>{
      if(o instanceof T.Mesh)shapes.push(o.geometry.clone().applyMatrix4(o.matrixWorld))
    })
    const hull=mergeGeometries(shapes)
    shapes.forEach(s=>s.dispose())
    this.echoes=new T.InstancedMesh(hull,new T.MeshStandardMaterial({
      color:0x9ca6b7,metalness:.32,roughness:.43,emissive:0x486488,transparent:true,opacity:.64
    }),6)
    this.echoes.frustumCulled=false
    const light=new T.DirectionalLight(0xffd69a,2.4)
    light.position.set(-5,7,3)
    this.scene.add(this.echoes,light)
    const material=new T.ShaderMaterial({vertexShader:vs,fragmentShader:noise+metal,uniforms:{time:this.now,grain:{value:grain}}})
    const bar=new T.BoxGeometry()
    const rng=random(129)
    // Each family of parallel girders is instanced, with its long axis in local X.
    const build=(group:T.Group,depth:number,gauge:number)=>{
      const count=3*(2*depth)**2
      const grid=new T.InstancedMesh(bar,material,count)
      grid.frustumCulled=false
      let i=0
      for(let d=0;d<3;d++)for(let y=-depth;y<depth;y++)for(let z=-depth;z<depth;z++){
        const o=this.obj
        o.rotation.set(0,d===1?Math.PI/2:0,d===2?Math.PI/2:0)
        o.position.set(0,(y+.5)*step,(z+.5)*step).applyQuaternion(o.quaternion)
        o.scale.set(step*depth*2,gauge*(rng()*.52+.86),gauge*(rng()*.64+.66))
        o.updateMatrix()
        grid.setMatrixAt(i,o.matrix)
        grid.setColorAt(i++,new T.Color(rng(),0,0))
      }
      group.add(grid)
    }
    build(this.lattice,6,.485)
    build(this.secondary,5,.106)
    this.frame.add(this.lattice,this.secondary,this.threads)
    this.scene.add(this.frame,this.gate,this.hyper,this.memory)
    const threadMat=new T.LineBasicMaterial({color:new T.Color(3.2,1.58,.44),transparent:true,opacity:.57,blending:T.AdditiveBlending})
    const strands: T.Vector3[]=[]
    for(let i=0;i<42;i++){
      const x=(rng()-.5)*36,y=(rng()-.5)*31,n=rng()*7
      for(let j=0;j<=96;j++){
        const t=j/96
        const point=new V(x+Math.sin(n+t*6.)*3.,y+Math.cos(n+t*9.)*2.,(t-.5)*67)
        if(j>0)strands.push(point)
        if(j<96)strands.push(point)
      }
    }
    this.threads.add(new T.LineSegments(new T.BufferGeometry().setFromPoints(strands),threadMat))
    const dust=new T.BufferGeometry()
    dust.setAttribute('position',new T.Float32BufferAttribute(Array.from({length:11600*3},()=>45*(rng()-.5)),3))
    this.threads.add(new T.Points(dust,new T.PointsMaterial({size:.012,color:new T.Color(2.8,1.9,.92),blending:T.AdditiveBlending,transparent:true})))
    this.hyper.frustumCulled=false
    this.gate.position.copy(exit)
    const shell=new T.Mesh(new T.SphereGeometry(1.48,64,40),new T.ShaderMaterial({
      vertexShader:`varying vec3 normalView; void main(){normalView=normalMatrix*normal;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
      fragmentShader:portal,transparent:true,depthWrite:false,uniforms:{now:this.now,alignment:this.align}
    }))
    this.gate.add(shell)
    const arch=new T.TorusGeometry(1.78,.018,8,90)
    for(let i=0;i<5;i++){
      const ring=new T.Mesh(arch,new T.MeshBasicMaterial({color:new T.Color(3.,1.4,.51)}))
      ring.rotation.x=i*.65;ring.rotation.z=i*1.72;ring.scale.setScalar(1+i*.047)
      this.gate.add(ring)
    }
  }
  private remember(points:T.Vector3[]){
    const old=this.memory.children[0] as T.Mesh<T.BufferGeometry,T.Material>|undefined
    if(old){old.geometry.dispose();old.material.dispose()}
    this.memory.clear()
    this.origin=points
    this.echoes.visible=points.length>1
    if(points.length<2)return
    const box=new T.Box3().setFromPoints(points),center=box.getCenter(new V())
    const scale=7.6/Math.max(.5,box.getSize(new V()).length())
    const path=new T.CatmullRomCurve3(points.map(p=>p.clone().sub(center).multiplyScalar(scale)))
    this.journey=path
    const geo=new T.TubeGeometry(path,Math.min(720,points.length*2),.019,5,false)
    const mat=new T.MeshBasicMaterial({color:new T.Color(.36,1.76,3.8)})
    for(let i=0;i<6;i++){
      const echo=new T.Mesh(geo,mat)
      echo.rotation.set(.55+i*.43,1.2-i*.76,.37*i)
      echo.position.set(-5+i*2,1+Math.sin(i)*3.,-9-i*2.35)
      this.memory.add(echo)
    }
  }
  // Perspective projection of the 16 corners of a tesseract after XW and YW rotations.
  private rotate4(time:number,w:number){
    const a=w*1.6+time*.09,b=.37+w*.87
    let j=0
    for(let i=0;i<16;i++){
      const x=i&1?1:-1,y=i&2?1:-1,z=i&4?1:-1,q=i&8?1:-1
      const u=x*Math.sin(a)+q*Math.cos(a)
      const perspective=4.8/(3.5-y*Math.sin(b)-u*Math.cos(b))
      this.corners[i].set(x*Math.cos(a)-q*Math.sin(a),y*Math.cos(b)-u*Math.sin(b),z).multiplyScalar(perspective)
    }
    for(let i=0;i<16;i++)for(let k=1;k<16;k*=2){
      if(i&k)continue
      const a=this.corners[i],b=this.corners[i|k]
      this.obj.position.lerpVectors(a,b,.5)
      this.obj.quaternion.setFromUnitVectors(this.vertical,this.midpoint.subVectors(a,b).normalize())
      this.obj.scale.set(1,a.distanceTo(b),1);this.obj.updateMatrix()
      this.hyper.setMatrixAt(j++,this.obj.matrix)
    }
    this.hyper.instanceMatrix.needsUpdate=true
    this.hyper.position.copy(sites[1][1].p)
  }
  draw(gpu:T.WebGLRenderer,cam:T.PerspectiveCamera,eye:T.Vector3,f:Flight,time:number,reduced:boolean){
    if(f.trail!==this.origin)this.remember(f.trail)
    this.camera.position.copy(eye);this.camera.quaternion.copy(cam.quaternion)
    this.camera.aspect=cam.aspect;this.camera.fov=cam.fov;this.camera.updateProjectionMatrix()
    this.now.value=time
    this.align.value=T.MathUtils.smoothstep(f.w,.66,.86)
    this.frame.rotation.set(.007,-.021,-.088)
    this.local.copy(eye).applyQuaternion(this.inv.copy(this.frame.quaternion).invert()).divideScalar(step).round().multiplyScalar(step)
    this.threads.position.copy(this.local)
    this.secondary.rotation.set(.03+f.w*.43,.04-f.w*.25,-.075+.66*f.w)
    this.secondary.position.set(f.w*2,-.37,f.w*1.8)
    this.threads.rotation.z=f.w*.58
    this.gate.rotation.set(.34,time*.29,time*.45)
    this.rotate4(time*(reduced?.2:1),f.w)
    const path=this.journey
    if(path){
      this.memory.children.forEach((g,i)=>{
        g.position.y=1+Math.sin(i+f.w)*3.
        g.rotation.y=1.2-i*.76+.28*f.w
        g.updateMatrix()
        const t=(.23+time*.042+i*.137)%1
        this.obj.position.copy(path.getPoint(t))
        this.obj.quaternion.setFromUnitVectors(this.local.set(0,0,-1),path.getTangent(t))
        this.obj.scale.setScalar(.095*T.MathUtils.smoothstep(Math.min(t,1-t),0,.085))
        this.obj.updateMatrix()
        this.echoes.setMatrixAt(i,this.obj.matrix.premultiply(g.matrix))
      })
      this.echoes.instanceMatrix.needsUpdate=true
    }
    gpu.render(this.scene,this.camera)
  }
}
