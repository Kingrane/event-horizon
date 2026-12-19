import * as T from 'three'
import { Diagnostics } from './diagnostics.ts'
import { StarField,makeWorld } from './world.ts'
import { Lens } from './lens.ts'
import { makeShip } from './engine.ts'
import { Flight, normal, forward, right, up } from './flight.ts'
import noise from './noise.glsl?raw'
import sky from './sky.glsl?raw'
import space from './space.glsl?raw'
import post from './post.glsl?raw'

const V=T.Vector3, Q=T.Quaternion, M=T.MathUtils
const vert=`varying vec2 uv0;void main(){uv0=uv;gl_Position=vec4(position.xy,0.,1.);}`
const blur=`varying vec2 uv0;uniform sampler2D source; uniform vec2 stepSize;
void main(){
  vec3 c=vec3(0.);
  for(int x=-1;x<=1;x++)for(int y=-1;y<=1;y++){
    c+=texture2D(source,uv0+vec2(float(x),float(y))*stepSize).rgb*float((2-abs(x))*(2-abs(y)))/16.;
  }
  gl_FragColor=vec4(min(c,vec3(3.)),1.);
}`
function pass(fragmentShader:string, values:Record<string,unknown>) {
  const uniforms:Record<string,T.IUniform>={}
  for(const [key,value] of Object.entries(values))uniforms[key]={value}
  return new T.ShaderMaterial({vertexShader:vert,fragmentShader,uniforms,depthTest:false,depthWrite:false})
}
export class Rig {
  camera=new T.PerspectiveCamera(49,1,.04,10000)
  mode=0
  free=new V()
  freeRot=new Q()
  reduced=matchMedia('(prefers-reduced-motion: reduce)').matches
  drag=false
  azimuth=0
  altitude=0
  zoom=1
  follow=new Q()
  clock=0
  private arm=36
  private velocity=0
  private framing=.21
  change(n:number) {
    this.mode=n;this.azimuth=this.altitude=0;this.zoom=1;this.clock=0
    if(n===4){
      this.free.copy(this.camera.position)
      this.freeRot.copy(this.camera.quaternion)
    }
  }
  mouse(dx:number,dy:number,f:Flight) {
    if(this.mode===4){
      this.freeRot.multiply(new Q().setFromAxisAngle(up,-dx*.003))
        .multiply(new Q().setFromAxisAngle(right,-dy*.003))
    }else if(this.drag||this.mode===1){
      this.azimuth-=dx*.005
      this.altitude=M.clamp(this.altitude+dy*.005,-1.62,1.22)
    }else f.steer(dx,dy)
  }
  update(f:Flight,dt:number,keys:Set<string>) {
    const cam=this.camera, t=f.transit, move=this.reduced?.16:1
    this.clock+=dt
    if(!this.drag&&this.mode!==1){
      this.azimuth=M.damp(this.azimuth,0,6,dt)
      this.altitude=M.damp(this.altitude,0,6,dt)
    }
    const wide=Math.max(1,1.5/cam.aspect)
    const targetFov=2*Math.atan(Math.tan(.4276)*wide)*180/Math.PI
    cam.fov=M.damp(cam.fov,targetFov+f.boost*9*move,4,dt)
    cam.updateProjectionMatrix()
    this.follow.slerp(f.rot,1-Math.exp(-dt*(this.reduced?24:8)))
    const rot=this.follow.clone()
    const offset=new V(0,10.4,36).multiplyScalar(Math.min(1,1.74/cam.aspect)/wide)
    if(this.mode===4&&!t) {
      const k=(s:string)=>Number(keys.has(s))
      const dir=new V(k('KeyD')-k('KeyA'),k('Space')-k('ControlLeft'),k('KeyS')-k('KeyW')).applyQuaternion(this.freeRot)
      this.free.addScaledVector(dir,dt*(k('ShiftLeft')?120:22))
      this.freeRot.multiply(new Q().setFromAxisAngle(forward,dt*(k('KeyE')-k('KeyQ'))))
      cam.position.copy(this.free);cam.quaternion.copy(this.freeRot)
      return
    }
    if(this.mode===2) offset.set(11,5,38*Math.sin(this.clock*.34-1.6))
    if(this.mode===1) offset.set(0,5,20)
    if(this.mode===3) offset.set(0,31,116)
    // Critically damped chase boom, integrated analytically at the display cadence.
    const goal=36+f.boost*5*move+f.engine*1.35*move
    const x=this.arm-goal, s=this.velocity+5*x, decay=Math.exp(-5*dt)
    this.arm=goal+(x+s*dt)*decay
    this.velocity=(this.velocity-5*s*dt)*decay
    if(this.mode===0)offset.z*=this.arm/36
    offset.applyAxisAngle(right,-this.altitude).applyAxisAngle(up,this.azimuth)
    if(t) {
      let mix=M.smoothstep(t,1.2,3.8)*(1-M.smoothstep(t,7.4,9.7))
      offset.lerp(new V(48*Math.sin(t*.55*move),21,54*Math.cos(t*.55*move)),mix)
    }
    cam.position.copy(offset).multiplyScalar(this.zoom).applyQuaternion(rot)
    cam.up.copy(up).applyQuaternion(rot)
    cam.lookAt(0,0,0)
    const framed=this.mode===0 && !this.drag ? .21 : this.mode===3?.09:0
    this.framing=M.damp(this.framing,framed+(this.mode===0&&!this.drag?.041*(1-M.smoothstep(f.p.length(),8,25)):0),10,dt)
    const lift=this.framing*(1-M.smoothstep(t,0,2)+M.smoothstep(t,8,10))
    cam.rotateX(Math.atan(2*lift*Math.tan(cam.fov*Math.PI/360)))
    cam.rotateZ(f.bank*.25*move)
  }
}

export async function createRenderer(canvas:HTMLCanvasElement) {
  const gpu=new T.WebGLRenderer({canvas,powerPreference:'high-performance'})
  gpu.autoClear=false
  gpu.shadowMap.enabled=true
  gpu.shadowMap.type=T.PCFSoftShadowMap
  const half=gpu.extensions.has('EXT_color_buffer_float')?T.HalfFloatType:T.UnsignedByteType
  const rt=(w=1,h=1,depth=false)=>new T.WebGLRenderTarget(w,h,{type:half,depthBuffer:depth})
  const scene=new T.Scene(), rig=new Rig(), cam=rig.camera
  const diagnostics=new Diagnostics(gpu)
  const [{ship,animate,patina},{grain,environment,tilt}]=await Promise.all([makeShip(),makeWorld()])
  scene.environment=environment
  scene.environmentRotation.copy(tilt)
  scene.environmentIntensity=.38
  scene.add(ship)
  const sun=new T.DirectionalLight(0xffd5a5,4.2)
  sun.castShadow=true
  Object.assign(sun.shadow.camera,{left:-7,right:7,bottom:-7,top:7,near:.1,far:65})
  sun.shadow.camera.updateProjectionMatrix()
  sun.shadow.mapSize.set(1024,1024);sun.shadow.normalBias=.018;sun.shadow.bias=-.00014
  const rim=new T.DirectionalLight(0xffecd4,2.1)
  const ambient=new T.HemisphereLight(0xd6e3ff,0x55567c,.86)
  scene.add(sun,rim,ambient)
  const lens=new Lens()
  const main=rt(1,1,true), bloom=Array.from({length:6},()=>rt())
  const stars=new StarField(rt)
  const background=pass(noise+sky,{grain})
  const quad=new T.Mesh(new T.PlaneGeometry(2,2),background)
  quad.frustumCulled=false
  const flat=new T.Camera()
  function draw(target:T.WebGLRenderTarget|null,material:T.ShaderMaterial){
    quad.material=material;gpu.setRenderTarget(target);gpu.render(quad,flat)
  }
  draw(stars.low,background)
  const skyMat=pass(noise+space,{frame:new T.Matrix3(),plane:new T.Vector2(),eye:new V(),pole:normal.clone(),
    paths:lens.map,sky:stars.texture,time:0,critical:0,warp:0,fold:0,phase:0,quality:4,pixels:1,grain})
  const blurMat=pass(blur,{source:null,stepSize:new T.Vector2()})
  const finalMat=pass(post,{hdr:main.texture,pixel:new T.Vector2(),flash:0,
    ...Object.fromEntries(bloom.map((v,i)=>['b'+i,v.texture]))})
  let scale=1,quality=0
  function resize(s=scale){
    scale=s
    const dpr=Math.min(devicePixelRatio,1.65)
    const w=Math.round(innerWidth*dpr),h=Math.round(innerHeight*dpr)
    gpu.setSize(w,h,false)
    const rw=Math.max(2,Math.round(w*s)),rh=Math.max(2,Math.round(h*s))
    cam.aspect=w/h
    cam.updateProjectionMatrix()
    main.setSize(rw,rh)
    bloom.forEach((v,i)=>v.setSize(Math.max(1,rw>>(i+1)),Math.max(1,rh>>(i+1))))
    finalMat.uniforms.pixel.value.set(1/rw,1/rh)
    skyMat.uniforms.pixels.value=rw
    skyMat.uniforms.quality.value=s>.88?6:s>.68?4:3
  }
  resize(Math.min(1,Math.sqrt(2100000/(innerWidth*innerHeight*devicePixelRatio**2))))
  const handleResize=()=>resize()
  window.addEventListener('resize',handleResize)
  let history:T.Group|undefined
  function sculpt(f:Flight){
    const group=new T.Group()
    const box=new T.Box3().setFromPoints(f.trail), center=box.getCenter(new V())
    const size=72/Math.max(.5,box.getSize(new V()).length())
    const pts=f.trail.map(point=>point.clone().sub(center).multiplyScalar(size))
    const path=new T.CatmullRomCurve3(pts)
    const curve=new T.TubeGeometry(path,Math.min(1500,pts.length*2),.089,6,false)
    group.add(new T.Mesh(curve,new T.MeshBasicMaterial({color:new T.Color(4,2,.63)})))
    const crystal=new T.OctahedronGeometry(.46)
    const wire=new T.MeshBasicMaterial({color:new T.Color(.7,1.7,3),wireframe:true})
    const lights=new T.InstancedMesh(crystal,wire,37)
    const rails:T.Vector3[]=[]
    const transform=new T.Object3D()
    for(let i=0;i<=36;i++){
      transform.position.copy(path.getPoint(i/36))
      transform.quaternion.setFromUnitVectors(new V(0,0,1),path.getTangent(i/36))
      transform.updateMatrix()
      lights.setMatrixAt(i,transform.matrix)
      const points=Array.from({length:6},(_,j)=>{
        const angle=j*Math.PI/3+i*.14
        return new V(Math.cos(angle),Math.sin(angle),0).multiplyScalar(5+11*Math.sin(i/36*Math.PI)).applyMatrix4(transform.matrix)
      })
      for(let j=0;j<6;j++)rails.push(points[j],points[(j+1)%6])
    }
    group.add(lights,new T.LineSegments(new T.BufferGeometry().setFromPoints(rails),
      new T.LineBasicMaterial({color:0x97dfff,transparent:true,opacity:.23,blending:T.AdditiveBlending})))
    scene.add(group)
    return group
  }
  let elapsed=0,frames=0
  function render(f:Flight,time:number,dt:number,keys:Set<string>){
    gpu.info.reset()
    diagnostics.begin()
    stars.advance(rt=>draw(rt,background))
    skyMat.uniforms.sky.value=stars.texture
    const t=f.transit
    if(t && !history)history=sculpt(f)
    if(history){
      const size=M.smoothstep(t,1.55,3.5)*(1-M.smoothstep(t,7.6,8.9))
      history.visible=size>.01
      history.scale.setScalar(size)
      history.rotation.set(.5,t*(rig.reduced?.05:.28),.38)
      if(!t){
        scene.remove(history)
        history.traverse(o=>{if(o instanceof T.InstancedMesh)o.dispose();if(o instanceof T.Mesh||o instanceof T.Line){o.geometry.dispose();o.material.dispose()}})
        history=undefined
      }
    }
    rig.update(f,dt,keys)
    ship.quaternion.copy(f.rot).multiply(new Q().setFromAxisAngle(forward,-f.bank))
    animate(time,f.engine,f.boost)
    const u=skyMat.uniforms
    const eye=u.eye.value as T.Vector3
    eye.copy(f.p).addScaledVector(cam.position,.00018)
    lens.update(eye.length())
    const descent=1-M.smoothstep(f.p.length(),1.1,10)
    const phase=f.world+(t>=7.95?1:0)
    const disk=u.pole.value as T.Vector3
    disk.copy(normal).applyAxisAngle(forward,phase*.63)
    const dir=f.p.clone().normalize().negate()
    sun.position.copy(dir).addScaledVector(disk,.63).normalize().multiplyScalar(24)
    sun.intensity=2.36+9/Math.max(2.4,f.p.length())+descent*3
    rim.position.copy(dir).addScaledVector(disk,-.82).addScaledVector(right,.6).multiplyScalar(22)
    rim.intensity=1.45+descent*3
    ship.visible=cam.position.length()<3500
    scene.environmentIntensity=.26+Math.min(.66,6/f.p.length())
    scene.environmentRotation.y=time*.056
    scene.environmentRotation.z=tilt.z-phase*.63
    sun.color.setHex(phase?0x9fe5ff:0xffd5a5)
    u.frame.value.setFromMatrix4(new T.Matrix4().makeRotationFromQuaternion(cam.quaternion))
    const tan=Math.tan(cam.fov*Math.PI/360)
    u.plane.value.set(tan*cam.aspect,tan)
    u.time.value=time;u.warp.value=rig.reduced?0:f.boost;u.critical.value=lens.angle
    const approach=(1-M.smoothstep(f.p.length(),1.01,3.8))*.44
    u.fold.value=t ? (.44+.56*M.smoothstep(t,0,2.25))*(1-M.smoothstep(t,8,10)) : approach
    u.phase.value=phase*1.82
    const peak=Math.exp(-((t-1.6)**2)*7)+Math.exp(-((t-8)**2)*6)
    finalMat.uniforms.flash.value=peak*(rig.reduced?.08:1.55)
    draw(main,skyMat)
    gpu.clearDepth()
    gpu.render(scene,cam)
    let prev=main
    for(const level of bloom){
      blurMat.uniforms.source.value=prev.texture
      blurMat.uniforms.stepSize.value.set(1.35/prev.width,1.35/prev.height)
      draw(level,blurMat)
      prev=level
    }
    draw(null,finalMat)
    const bpp=half===T.HalfFloatType?8:4
    const targetBytes=(main.width*main.height*(bpp*4/3+4)+4096*2048*bpp*4/3+1024*1024*8)
    diagnostics.end(gpu,dt,main.width,main.height,quality,stars.complete,targetBytes)
    if(!quality && !document.hidden && dt>0 && dt<.2) {
      elapsed+=dt;frames++
      if(elapsed>2.4){
        const fps=frames/elapsed
        const next=M.clamp(scale+(fps<50?-.1:fps>57?.05:0),.55,1)
        if(Math.abs(next-scale)>.01) resize(next)
        elapsed=frames=0
      }
    }
  }
  function dispose(){
    window.removeEventListener('resize',handleResize)
    const resources=new Set<{dispose:()=>void}>()
    scene.traverse(obj=>{
      if(obj instanceof T.Mesh||obj instanceof T.Line){
        resources.add(obj.geometry);resources.add(obj.material)
        if(obj instanceof T.InstancedMesh)resources.add(obj)
      }
    })
    for(const res of resources)res.dispose()
    for(const res of [quad.geometry,main,...bloom,stars,environment,grain,patina,lens.map,sun.shadow,
      background,skyMat,blurMat,finalMat,diagnostics,gpu])res.dispose()
  }
  return {rig,render,dispose,diagnostics,setQuality:(n:number)=>{quality=n;resize([.85,.58,.8,1][n])},get scale(){return scale}}
}
