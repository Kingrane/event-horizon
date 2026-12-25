import * as T from 'three'
import {discFraction} from './disruption.ts'
import {makeAmbush} from './interceptors.ts'
import {makeScout} from './vela.ts'
import {makeNixScene} from './nix-scene.ts'
import { makeSaltBasin } from './basin.ts'
import { Continuum } from './continuum.ts'
import { Objects } from './objects.ts'
import beyond from './beyond.glsl?raw'
import { Diagnostics } from './diagnostics.ts'
import { StarField,makeWorld } from './world.ts'
import { Lens } from './lens.ts'
import { makeShip, makeCockpit } from './engine.ts'
import { CosmicDust } from './dust.ts'
import { geodesicScale } from './projection.ts'
import { PlanetLight } from './incident-light.ts'
import { illumination } from './eclipse.ts'
import { Orrery, sites } from './system.ts'
import { MASS,SHIP_UNIT,METRES_PER_UNIT } from './scale.ts'
import { Flight, normal, forward, right, up } from './flight.ts'
import noise from './noise.glsl?raw'
import {AIR_PROFILES} from './air-profiles.ts'
import type {AirProfile} from './air-types.ts'
import {noiseField} from './rime-height.ts'
import sky from './sky.glsl?raw'
import space from './space.glsl?raw'
import fractal from './fractal.glsl?raw'
import manifoldFrag from './manifold.glsl?raw'
import quasarFrag from './quasar.glsl?raw'
import supernovaFrag from './supernova.glsl?raw'
import post from './post.glsl?raw'
import { FRACTAL_WORLD_SCALE, FRACTAL_SHIP_SCALE, fractalSpawn, clampFractalCamera } from './fractal.ts'
import { MANIFOLD_SHIP_SCALE, manifoldSpawn, clampManifoldCamera, applyManifoldLighting } from './manifold.ts'
import { createQuasarNoiseTexture, createQuasarVolumeTexture, createQuasarMaterial, applyQuasarLighting, quasarSpawn } from './quasar.ts'
import tesseractFrag from './tesseract4d.glsl?raw'
import {createTesseractMaterial, applyTesseractLighting, clampTesseractCamera, TESSERACT_SHIP_SCALE, tesseractSpawn} from './tesseract4d.ts'
import { createSupernovaMaterial, applySupernovaLighting, supernovaSpawn } from './supernova.ts'

const V=T.Vector3, Q=T.Quaternion, M=T.MathUtils
const vert=`varying vec2 uv0;void main(){uv0=uv;gl_Position=vec4(position.xy,0.,1.);}`
const vert3=`out vec2 uv0;void main(){uv0=uv;gl_Position=vec4(position.xy,0.,1.);}`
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
  private previousPose=new V(0,10.4,36)
  private previousRot=new Q()
  private arm=36
  beginPassage(){
    this.previousPose.copy(this.camera.position)
    this.previousRot.copy(this.camera.quaternion)
    this.drag=false
    this.change(0)
  }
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
      const lim=this.mode===5?.68:1.22
      const low=this.mode===5?-.68:-1.62
      this.altitude=M.clamp(this.altitude+dy*.005,low,lim)
      if(this.mode===5)this.azimuth=M.clamp(this.azimuth,-1.12,1.12)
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
    if(this.mode===5&&!t){
      cam.position.set(0,1.38,-2.55).applyQuaternion(rot)
      cam.quaternion.copy(rot)
      cam.rotateY(this.azimuth)
      cam.rotateX(-this.altitude)
      cam.rotateZ(f.bank*.20*move)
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
      const curve=Math.sin(Math.PI*t/f.crossing)*move
      offset.lerp(new V(10*Math.sin(t*1.08),6,46),curve)
    }
    cam.position.copy(offset).multiplyScalar(this.zoom).applyQuaternion(rot)
    if(f.landing&&f.site){
      const body=f.world===0?f.system.bodies[f.landing.bodyIndex]:sites[f.world][f.landing.bodyIndex]
      const unitScale=f.world===0?METRES_PER_UNIT:10/.00018
      const altitude=(f.p.distanceTo(body.p)-body.radius)*unitScale
      if(altitude<12000){
        const basis=f.landing.attitude
        const offsetM=cam.position.clone().applyQuaternion(basis.clone().invert()).multiplyScalar(10)
        const minHeight=f.site.ground(offsetM.x,-offsetM.z)+7
        if(altitude+offsetM.y<minHeight){
          offsetM.y=minHeight-altitude
          cam.position.copy(offsetM).multiplyScalar(.1).applyQuaternion(basis)
        }
      }
    }
    cam.up.copy(up).applyQuaternion(rot)
    cam.lookAt(0,0,0)
    const framed=this.mode===0 && !this.drag ? .21 : this.mode===3?.09:0
    this.framing=M.damp(this.framing,framed+(this.mode===0&&!this.drag?.041*(1-M.smoothstep(f.p.length()/f.radiusUnit,8,25)):0),10,dt)
    const lift=this.framing*(1-.65*Math.sin(Math.PI*t/f.crossing))
    cam.rotateX(Math.atan(2*lift*Math.tan(cam.fov*Math.PI/360)))
    cam.rotateZ(f.bank*.25*move)
    if(t&&t<1.6){
      const blend=1-M.smoothstep(t,0,1.6)
      cam.position.lerp(this.previousPose,blend)
      cam.quaternion.slerp(this.previousRot,blend)
    }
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
  // Two looks share the same reference palette. View 1 keeps the original
  // plasma structure (with the slower flow from the custom preset); view 2
  // uses the fibre plasma. The palette is baked in and cannot drift.
  const VIEWS=[
    null,
    {legacy:1,speed:.53,temp:.5,sat:1,bright:1,contrast:1,glow:1,hot:1,detail:1,turb:1,
      ring:1,halo:1,black:0,density:1,stars:1,ambient:1,reflect:1,
      exposure:1,bloom:1,bloomThr:0,contrastP:1,satP:1,gamma:2.2},
    {legacy:0,speed:1,temp:.5,sat:.94,bright:1,contrast:1,glow:1,hot:1,detail:1,turb:1,
      ring:1,halo:1,black:.35,density:1,stars:.72,ambient:1,reflect:1,
      exposure:1.07,bloom:1.25,bloomThr:0,contrastP:1,satP:1,gamma:2.2}
  ]
  let bhView=1
  const [{ship,animate,patina,hullLight},{grain,environment,tilt,worker,dispose:stopWorld}]=await Promise.all([makeShip(),makeWorld()])
  const cockpit=await makeCockpit(patina,hullLight)
  const dust=new CosmicDust()
  scene.environment=environment
  scene.environmentRotation.copy(tilt)
  scene.environmentIntensity=.38
  const terrain=makeSaltBasin(grain,worker),basin=terrain.group
  const site={id:'rime',ceiling:4800,ready:true,ground:terrain.ground,begin:terrain.begin,orient:terrain.orient,
    get tiles(){return terrain.count}}
  let ambush:ReturnType<typeof makeAmbush>|undefined
  let nix:ReturnType<typeof makeNixScene>|undefined
  let scout:ReturnType<typeof makeScout>|undefined
  scene.add(ship,cockpit,dust.mesh,basin)
  const sun=new T.DirectionalLight(0xffd5a5,4.2)
  sun.castShadow=true
  Object.assign(sun.shadow.camera,{left:-7,right:7,bottom:-7,top:7,near:.1,far:65})
  sun.shadow.camera.updateProjectionMatrix()
  sun.shadow.mapSize.set(1024,1024);sun.shadow.normalBias=.018;sun.shadow.bias=-.00014
  const rim=new T.DirectionalLight(0xffecd4,2.1)
  const ambient=new T.HemisphereLight(0xd6e3ff,0x55567c,.86)
  const bounce=new T.DirectionalLight()
  const planetLight=new PlanetLight()
  const probe=rt(256,144)
  probe.texture.generateMipmaps=true
  probe.texture.minFilter=T.LinearMipmapLinearFilter
  hullLight.hullSky.value=probe.texture
  scene.add(sun,rim,ambient,bounce)
  const lens=new Lens()
  const objects=new Objects(grain,environment,lens)
  const archive=rt(640,360),layer=rt(1,1,true)
  const archiveBodies=rt(640,360,true)
  archiveBodies.depthTexture=new T.DepthTexture(640,360,T.UnsignedIntType)
  const continuum=new Continuum(grain,ship,objects.relay,archive.texture)
  const main=rt(1,1,true), bloom=Array.from({length:6},()=>rt())
  main.depthTexture=new T.DepthTexture(1,1,T.UnsignedIntType)
  const bodies=rt(1,1,true)
  bodies.depthTexture=new T.DepthTexture(1,1,T.UnsignedIntType)
  bodies.texture.minFilter=bodies.texture.magFilter=T.NearestFilter
  const stars=new StarField(rt)
  const background=pass(noise+sky,{grain})
  const quad=new T.Mesh(new T.PlaneGeometry(2,2),background)
  quad.frustumCulled=false
  const flat=new T.Camera()
  function draw(target:T.WebGLRenderTarget|null,material:T.ShaderMaterial){
    quad.material=material;gpu.setRenderTarget(target);gpu.render(quad,flat)
  }
  draw(stars.low,background)
  const skyMat=pass(noise+space.replace('#include <beyond>',beyond),{archive:null,rs:MASS,matter:bodies.texture,pathZ:bodies.depthTexture,opening:0,jump:0,reduced:0,frame:new T.Matrix3(),plane:new T.Vector2(),eye:new V(),pole:normal.clone(),
    paths:lens.map,sky:stars.texture,time:0,critical:0,warp:0,fold:0,phase:0,quality:4,pixels:1,grain,
    uFed:1,uStarGain:1,uRing:1,uHalo:1,uBlack:0,uDensity:1,uTemp:.5,uBright:1,uSat:1,uContrast:1,uDetail:1,uTurb:1,uSpeed:1,uHot:1,uGlow:1,uLegacy:0,
    uOuter:new T.Color(1,.135,.018),uInner:new T.Color(1,.49,.21)})
  // The passage draws over the destination in linear HDR. All other sky
  // branches write alpha one. The ship is still rendered exactly once.
  skyMat.transparent=true
  // The first bloom buffer is idle until after the ship has been drawn.
  // Reuse it for half-resolution aerial perspective during atmospheric flight.
  const airShared={
    grain:{value:grain},terrainDepth:{value:main.depthTexture},clip:{value:new T.Vector2(cam.near,cam.far)},
    frame:{value:skyMat.uniforms.frame.value},plane:{value:skyMat.uniforms.plane.value},
    zenith:{value:new V()},sun:{value:new V()},anchor:{value:new V()},height:{value:0},radiusKm:{value:0},fade:{value:0},weather:{value:0}
  }
  const airMaterials=new Map<string,T.ShaderMaterial>()
  const airMaterial=(profile:AirProfile)=>{
    let m=airMaterials.get(profile.id)
    if(!m){
      m=new T.ShaderMaterial({vertexShader:vert,fragmentShader:noise+profile.fragmentShader,
        uniforms:{...airShared,...profile.extraUniforms},depthTest:false,depthWrite:false})
      airMaterials.set(profile.id,m)
    }
    return m
  }
  const overlay=pass(`varying vec2 uv0;uniform sampler2D fog;
    void main(){gl_FragColor=texture2D(fog,uv0);}`,{fog:bloom[0].texture})
  overlay.transparent=true
  overlay.premultipliedAlpha=true
  const atmosphereNoise=noiseField(grain.image.data as Uint8Array)
  const weatherDrift=new V(.0032,.00052,-.0017)
  const sunsetLight=new T.Color(0xff8242),skylight=new T.Color(0x8dbfff)
  const fractalMat=new T.ShaderMaterial({
    glslVersion:T.GLSL3,
    vertexShader:vert3,
    fragmentShader:noise+fractal,
    depthTest:true,
    depthFunc:T.AlwaysDepth,
    depthWrite:true,
    uniforms:{
      grain:{value:grain},frame:{value:new T.Matrix3()},plane:{value:new T.Vector2()},
      eye:{value:new V()},time:{value:0},reduced:{value:0},
      uWorldScale:{value:FRACTAL_WORLD_SCALE},uShipScale:{value:FRACTAL_SHIP_SCALE},
      uCamNear:{value:cam.near},uCamFar:{value:cam.far},uQuality:{value:4}
    }
  })
  const manifoldMat=new T.ShaderMaterial({
    glslVersion:T.GLSL3,
    vertexShader:vert3,
    fragmentShader:manifoldFrag,
    depthTest:true,
    depthFunc:T.AlwaysDepth,
    depthWrite:true,
    uniforms:{
      frame:{value:new T.Matrix3()},plane:{value:new T.Vector2()},
      eye:{value:new V()},time:{value:0},reduced:{value:0},
      uCamNear:{value:cam.near},uCamFar:{value:cam.far},uQuality:{value:4}
    }
  })
  const quasarTex=createQuasarNoiseTexture()
  const quasarVol=createQuasarVolumeTexture()
  const quasarMat=createQuasarMaterial(noise,quasarFrag,grain,quasarTex,quasarVol,stars.texture)
  const tesseractMat=createTesseractMaterial(tesseractFrag,stars.texture)
  // A real first draw warms the driver pipeline too. compileAsync on a
  // canvas target can leave the HDR variant cold until the middle of flight.
  const warm=rt(4,4,true)
  const warmCamera=cam.clone()
  warmCamera.rotation.y=Math.PI
  tesseractMat.uniforms.eye.value.copy(tesseractSpawn)
  tesseractMat.uniforms.plane.value.set(.82,.46)
  draw(warm,tesseractMat)
  objects.draw(gpu,warmCamera,tesseractSpawn,7,0,lens.angle,new Orrery())
  gpu.setRenderTarget(null)
  warm.dispose()
  const supernovaMat=createSupernovaMaterial(noise,supernovaFrag,grain,quasarVol,stars.texture)
  const reveal=pass(`
    varying vec2 uv0;
    uniform sampler2D layer;
    uniform float amount, leaving, motion;
    uniform vec2 plane;
    void main(){
      vec2 p=(uv0-.5)*plane;
      float z=length(p);
      float a=atan(p.y,p.x);
      float arc=sin(a*4.+z*7.+amount*4.);
      float offset=leaving>.5?1.-smoothstep(.0,.44,z):smoothstep(.0,.42,z);
      float coverage=smoothstep(.0,1.,amount*1.64-.64*(1.-offset)+arc*.055*sin(amount*3.14159));
      float strain=sin(amount*3.14159)*motion;
      float twist=strain*(.11+.18*z);
      p=mat2(cos(twist),sin(twist),-sin(twist),cos(twist))*p;
      vec2 at=.5+p*(1.-strain*.32*(1.-z))/plane;
      vec3 color=texture2D(layer,at).rgb;
      gl_FragColor=vec4(color,coverage);
    }`,{layer:layer.texture,amount:0,leaving:0,motion:0,plane:skyMat.uniforms.plane.value})
  reveal.transparent=true
  const blurMat=pass(blur,{source:null,stepSize:new T.Vector2()})
  // Meter the coarsest HDR octave on the GPU. Keep adaptation in two
  // single-pixel targets so no synchronous readback stalls the flight.
  let history=rt(),nextExposure=rt(),meterReady=false
  const meter=pass(`
    uniform sampler2D frameLight,previous;
    uniform float elapsed,resetMeter;
    void main(){
      float sum=0.;
      for(int y=0;y<6;y++)for(int x=0;x<10;x++){
        vec3 c=texture2D(frameLight,(vec2(float(x),float(y))+.5)/vec2(10.,6.)).rgb;
        sum+=log(.024+min(1.85,dot(c,vec3(.2126,.7152,.0722))));
      }
      float average=exp(sum/60.)-.024;
      float target=clamp(pow(.135/(.052+average),.38),.54,1.32);
      float old=texture2D(previous,vec2(.5)).r*2.;
      float dtSafe=min(elapsed,.1);
      float adaptation=1.-exp(-dtSafe*(target<old?1.80:.85));
      float exposure=mix(old,target,max(adaptation,resetMeter));
      gl_FragColor=vec4(.5*exposure,0.,0.,1.);
    }`,{frameLight:bloom[5].texture,previous:null,elapsed:0,resetMeter:1})
  const finalMat=pass(post,{metered:null,uUltra:0,uHalation:0,hdr:main.texture,pixel:new T.Vector2(),
    uExposure:1,uBloom:1,uBloomThr:0,uContrast:1,uSat:1,uGamma:2.2,uMotion:0,uDiffract:.45,uChroma:.34,uSharp:0,uTime:0,uGrain:.0075,
    ...Object.fromEntries(bloom.map((v,i)=>['b'+i,v.texture]))})
  function applyView(){
    const s=VIEWS[bhView]!,u=skyMat.uniforms,p=finalMat.uniforms
    geodesicScale.value=MASS
    u.uStarGain.value=s.stars
    u.uRing.value=s.ring;u.uHalo.value=s.halo
    u.uBlack.value=s.black;u.uDensity.value=s.density
    u.uTemp.value=s.temp;u.uBright.value=s.bright;u.uSat.value=s.sat
    u.uContrast.value=s.contrast;u.uDetail.value=s.detail;u.uTurb.value=s.turb
    u.uSpeed.value=s.speed;u.uHot.value=s.hot;u.uGlow.value=s.glow;u.uLegacy.value=s.legacy
    p.uExposure.value=s.exposure;p.uBloom.value=s.bloom;p.uBloomThr.value=s.bloomThr
    p.uContrast.value=s.contrastP;p.uSat.value=s.satP;p.uGamma.value=s.gamma
    ambient.color.setHex(0xd6e3ff);ambient.groundColor.setHex(0x55567c);ambient.intensity=.86*s.ambient
  }
  function setView(n:number){bhView=n;applyView()}
  applyView()
  let scale=1,quality=0
  // Programs that only first appear away from the opening shot. They are
  // linked after startup through KHR_parallel_shader_compile while the game
  // already renders, instead of stalling a mid-descent or portal frame.
  const preScene=new T.Scene(),preGeo=new T.PlaneGeometry(1,1),preCamera=cam.clone()
  preGeo.setAttribute('pattern',new T.BufferAttribute(new Float32Array(preGeo.attributes.position.count*3),3))
  const preTarget=rt(1,1,true)
  const preQueue:[T.Material,T.BufferGeometry][]=[
    ...objects.outerWorld.children
      .filter((o):o is T.Mesh=>o instanceof T.Mesh&&o.material instanceof T.ShaderMaterial)
      .map(o=>[o.material,o.geometry] as [T.Material,T.BufferGeometry]),
    [terrain.material,preGeo],[terrain.materials[0],preGeo],[terrain.materials[1],preGeo],
    ...[...new Set(Object.values(AIR_PROFILES))].map(p=>[airMaterial(p),preGeo] as [T.Material,T.BufferGeometry])
  ]
  let preIndex=0,preBusy=false
  function prewarm(){
    if(preBusy||preIndex>=preQueue.length)return
    const [material,geometry]=preQueue[preIndex]
    const mesh=new T.Mesh(geometry,material)
    mesh.frustumCulled=false
    preScene.clear();preScene.add(mesh)
    preBusy=true
    const target=gpu.getRenderTarget()
    gpu.setRenderTarget(preTarget)
    const ready=gpu.compileAsync(preScene,preCamera).catch(e=>console.error(e))
    gpu.setRenderTarget(target)
    ready.then(()=>{
      preBusy=false
      preIndex++
      if(preIndex>=preQueue.length){preScene.clear();preGeo.dispose();preTarget.dispose()}
      else prewarm()
    })
  }
  function resize(s=scale){
    scale=s
    const dpr=Math.min(devicePixelRatio,quality===1?1.0:1.5)
    const w=Math.round(innerWidth*dpr),h=Math.round(innerHeight*dpr)
    gpu.setSize(w,h,false)
    const rw=Math.max(2,Math.round(w*s)),rh=Math.max(2,Math.round(h*s))
    cam.aspect=w/h
    cam.updateProjectionMatrix()
    main.setSize(rw,rh)
    bodies.setSize(rw,rh)
    // The time surface has its own sampling budget, independent of the ship and HUD.
    layer.setSize(Math.ceil(rw*.75),Math.ceil(rh*.75))
    bloom.forEach((v,i)=>v.setSize(Math.max(1,rw>>(i+1)),Math.max(1,rh>>(i+1))))
    finalMat.uniforms.pixel.value.set(1/rw,1/rh)
    finalMat.uniforms.uSharp.value=M.clamp((1-s)*1.15,0,.48)
    skyMat.uniforms.pixels.value=rw
    skyMat.uniforms.quality.value=s>.88?6:s>.68?4:3
  }
  resize(Math.min(1,Math.sqrt(2100000/(innerWidth*innerHeight*devicePixelRatio**2))))
  const handleResize=()=>resize()
  window.addEventListener('resize',handleResize)
  let elapsed=0,frames=0
  const worldEye=new V(), playbackCamera=cam.clone(), pastSystem=new Orrery()
  const invCamQ=new Q(), hullDiskVec=new V(), hullPlaneVec=new V()
  const cockpitOff=new V(), cockpitQ=new Q(), cockpitE=new T.Euler(0,0,0,'YXZ')
  let swayX=0, swayY=0, swayZ=0, swayP=0, swayR=0
  let previousRecording:Flight['tape']|undefined, previousSlice=-10
  // Reconstruct an optical frame at the selected instant. The actual
  // ray, orbital positions, orientation and plasma time follow the tape.
  function playback(f:Flight){
    if(previousRecording===f.tape&&Math.abs(previousSlice-f.w)<.003)return
    previousRecording=f.tape;previousSlice=f.w
    const frames=f.tape
    const time=f.recordTime()
    let j=0
    while(j<frames.length-2&&frames[j+1].t<time)j++
    const a=frames[j],b=frames[j+1]??a
    const u=skyMat.uniforms,k=(time-a.t)/Math.max(.00001,b.t-a.t)
    const p=new V().lerpVectors(a.p,b.p,k)
    playbackCamera.quaternion.slerpQuaternions(a.q,b.q,k)
    playbackCamera.fov=49;playbackCamera.aspect=16/9
    pastSystem.at(time)
    u.eye.value.copy(p).divideScalar(MASS)
    u.pole.value.copy(normal)
    lens.update(u.eye.value.length())
    u.critical.value=lens.angle
    u.frame.value.setFromMatrix4(new T.Matrix4().makeRotationFromQuaternion(playbackCamera.quaternion))
    u.plane.value.set(.456*16/9,.456)
    u.time.value=time;u.warp.value=0;u.phase.value=0;u.jump.value=0;u.fold.value=0
    gpu.setRenderTarget(archiveBodies);gpu.setClearColor(0,0);gpu.clear()
    u.matter.value=archiveBodies.texture;u.pathZ.value=archiveBodies.depthTexture
    u.pixels.value=640;u.quality.value=3
    geodesicScale.value=MASS
    objects.draw(gpu,playbackCamera,p,0,time,lens.angle,pastSystem,f.eventAge(time))
    u.uFed.value=discFraction(f.eventAge(time))
    u.archive.value=null
    draw(archive,skyMat)
    u.matter.value=bodies.texture;u.pathZ.value=bodies.depthTexture
    u.pixels.value=main.width;u.quality.value=scale>.88?6:scale>.68?4:3
  }
  function render(f:Flight,time:number,dt:number,keys:Set<string>){
    gpu.info.reset()
    diagnostics.begin()
    applyView()
    stars.advance(rt=>draw(rt,background))
    skyMat.uniforms.sky.value=stars.texture
    const ultra=quality===4
    const t=f.transit
    const progress=t/f.crossing
    const returning=!!t&&f.world===7&&f.dest===1
    const leavingTess=!!t&&f.world===7&&f.dest!==1
    const entering=!!t&&f.world===0,leaving=!!t&&f.world===1,leavingVesper=!!t&&f.world===2,leavingWhite=!!t&&f.world===3,leavingFractal=!!t&&f.world===4,leavingQuasar=!!t&&f.world===5,leavingSupernova=!!t&&f.world===6,leavingManifold=!!t&&f.world===8
    const toWhite=(leaving||leavingTess)&&f.dest===3, toFractal=(leaving||leavingTess)&&f.dest===4, toQuasar=(leaving||leavingTess)&&f.dest===5, toSupernova=(leaving||leavingTess)&&f.dest===6, toManifold=(leaving||leavingTess)&&f.dest===8
    const interlace=returning?M.smoothstep(progress,.025,.97):entering&&f.dest===1?M.smoothstep(progress,.46,.985):leaving||leavingTess?1-M.smoothstep(progress,.025,.97):+(f.world===1)
    const intoHub=entering&&f.dest===7
    const opening=intoHub?M.smootherstep(progress,.51,.95):0
    // A single frozen optical frame supplies the matter inside the tunnel.
    // Avoid sampling the initially empty archive or a previous flight.
    if(f.world===1||returning||(entering&&progress>.07))playback(f)
    rig.update(f,dt,keys)
    ship.quaternion.copy(f.rot).multiply(new Q().setFromAxisAngle(forward,-f.bank))
    animate(time,f.engine,f.boost)
    const u=skyMat.uniforms
    const eye=u.eye.value as T.Vector3
    worldEye.copy(f.p).addScaledVector(cam.position,f.world===7?TESSERACT_SHIP_SCALE:f.world===4?FRACTAL_SHIP_SCALE:f.world===8?MANIFOLD_SHIP_SCALE:f.world?.00018:SHIP_UNIT)
    if(f.world===7&&!t)clampTesseractCamera(worldEye)
    if(f.world===4&&!t)clampFractalCamera(f.p,worldEye,worldEye)
    if(f.world===8&&!t)clampManifoldCamera(f.p,worldEye,worldEye,time)
    eye.copy(worldEye).multiplyScalar(f.world===0?1/MASS:1)
    if(!f.world&&!t)lens.update(worldEye.length()/MASS)
    const unit=f.p.length()/f.radiusUnit
    const descent=1-M.smoothstep(unit,1.1,10)
    const phase=leaving||leavingTess?f.dest:(leavingVesper||leavingWhite||leavingFractal||leavingQuasar||leavingSupernova||leavingManifold)?0:opening>0?7:f.world
    const disk=u.pole.value as T.Vector3
    disk.copy(normal).applyAxisAngle(forward,phase*.63)
    const dir=f.p.clone().normalize().negate()
    sun.position.copy(dir).addScaledVector(disk,.63).normalize().multiplyScalar(24)
    sun.intensity=2.36+9/Math.max(2.4,unit)+descent*3
    rim.position.copy(dir).addScaledVector(disk,-.82).addScaledVector(right,.6).multiplyScalar(22)
    rim.intensity=1.45+descent*3
    const inCockpit=rig.mode===5&&!t
    cockpit.visible=inCockpit
    ship.visible=!inCockpit&&cam.position.length()<3500
    if(inCockpit){
      const m=rig.reduced?.14:1
      swayX=M.damp(swayX,M.clamp(-f.yaw*.012,-.018,.018)*m,7,dt)
      swayY=M.damp(swayY,M.clamp(-f.pitch*.012,-.016,.016)*m,7,dt)
      swayZ=M.damp(swayZ,M.clamp(f.boost*.028+f.engine*.008,0,.036)*m,5,dt)
      swayP=M.damp(swayP,M.clamp(-f.pitch*.028-f.boost*.012,-.04,.04)*m,6,dt)
      swayR=M.damp(swayR,M.clamp(-f.bank*.045,-.055,.055)*m,7,dt)
      // Anchor cockpit to the ship hull orientation (rig.follow) so right-drag
      // genuinely turns the pilot's head inside the fixed canopy!
      cockpitOff.set(swayX,swayY,swayZ).applyQuaternion(rig.follow)
      cockpit.position.copy(cam.position).add(cockpitOff)
      cockpitE.set(swayP,0,swayR+f.bank*.20*m,'YXZ')
      cockpitQ.setFromEuler(cockpitE)
      cockpit.quaternion.copy(rig.follow).multiply(cockpitQ)
    }
    scene.environmentIntensity=(.24+Math.min(.8,5/unit))*VIEWS[bhView]!.reflect
    scene.environmentRotation.y=time*.056
    scene.environmentRotation.z=tilt.z-phase*.63
    sun.color.setHex(phase===3?0xfff4e2:phase===4?0xffdfba:phase?0x9fe5ff:0xffd5a5)
    u.frame.value.setFromMatrix4(new T.Matrix4().makeRotationFromQuaternion(cam.quaternion))
    const tan=Math.tan(cam.fov*Math.PI/360)
    u.plane.value.set(tan*cam.aspect,tan)
    const near=1-M.smoothstep(unit,1.8,4.2)
    u.time.value=time;u.warp.value=rig.reduced?0:Math.min(1.15,f.boost*.73+near*.25);u.critical.value=lens.angle
    u.opening.value=opening
    u.jump.value=entering?progress:0
    u.archive.value=archive.texture
    u.reduced.value=+rig.reduced
    u.fold.value=0
    u.uFed.value=f.world===0?discFraction(f.eventAge()):1
    u.phase.value=intoHub?0:phase

    bounce.intensity=0
    hullLight.hullDiskCol.value.setRGB(0,0,0)
    hullLight.hullPlanetCol.value.setRGB(0,0,0)
    if(phase===1||entering){
      scene.environmentIntensity=.69
      scene.environmentRotation.z=tilt.z-.63
      sun.position.set(-11,14,-4)
      rim.position.set(6,8,2)
      rim.color.setHex(0x9dc8ff)
      sun.color.setHex(0xffdaac)
      sun.intensity=3.1+Math.sin(time*2.8)
      rim.intensity=1.6
      if(opening>0){
        scene.environmentRotation.z+=(Math.PI*2-6*.63)*opening
        applyTesseractLighting(tesseractSpawn,f.w,time,rig.reduced,sun,rim,bounce,ambient,scene,opening)
      }
    }else if(!phase){
      const diskHeight=disk.dot(f.p)/MASS
      const proximity=(1-M.smoothstep(Math.abs(diskHeight),.05,1.4))*(1-M.smoothstep(unit,6,11))
      sun.position.copy(dir).addScaledVector(disk,.59*(1.-proximity)-Math.tanh(diskHeight*5)*proximity).normalize().multiplyScalar(23)
      sun.intensity+=proximity*(.7+.36*Math.sin(time*3.1))
      rim.color.setHex(0xffcb91)
      scene.environmentIntensity+=proximity*.45*VIEWS[bhView]!.reflect
      const eos=f.system.bodies[5].p.clone().sub(f.p)
      const localSun=1-M.smoothstep(eos.length(),485,650)
      if(localSun>0){
        sun.position.lerp(eos.normalize().multiplyScalar(23),localSun)
        sun.color.lerp(new T.Color(0xffebce),localSun)
        sun.intensity+=localSun*2.35
        rim.color.lerp(new T.Color(0x87ceff),localSun)
      }
      const giant=f.system.bodies[1].p,ember=f.system.bodies[2].p
      const hot=f.p.distanceTo(ember),cold=f.p.distanceTo(giant)
      const lava=hot<cold*.5
      bounce.position.copy(lava?ember:giant).sub(f.p)
      bounce.color.setHex(lava?0xff5423:0x9fcfff)
      bounce.intensity=lava?Math.min(5.,29/(hot*hot)):Math.min(2.,720/(cold*cold))
      const discLight=localSun<1?illumination(f.p,f.system,disk,false):1
      const starLight=localSun>0?illumination(f.p,f.system,disk,true):1
      const light=M.lerp(discLight,starLight,localSun)
      sun.intensity*=.025+.975*light
      rim.intensity*=.16+.84*light
      ambient.intensity*=.33+.67*light
      scene.environmentIntensity*=.19+.81*light
      if(localSun>0){
        let nearest=6
        for(const i of [7,9,10,15]){
          if(f.p.distanceTo(f.system.bodies[i].p)/f.system.bodies[i].radius<
             f.p.distanceTo(f.system.bodies[nearest].p)/f.system.bodies[nearest].radius)nearest=i
        }
        const body=f.system.bodies[nearest]
        bounce.position.subVectors(body.p,f.p)
        bounce.color.setHex(nearest===15?0x65d49e:nearest===6?0x63baff:nearest===7?0x79efe8:nearest===10?0xe09b55:0xffae80)
        bounce.intensity=localSun*2.7*(body.radius/bounce.position.length())**2
      }
      bounce.position.normalize()
      bounce.intensity*=.15+.85*light
      if(ultra){
        const fill=planetLight.update(f.p,f.system)
        bounce.color.copy(fill.color)
        bounce.position.copy(fill.direction)
        bounce.intensity=fill.strength
        // Ease the static studio fill down as the planet fills the sky.
        const coverage=M.smoothstep(fill.strength,0,.65)
        ambient.intensity*=.72-.28*coverage
        rim.intensity*=.88-.25*coverage
        scene.environmentIntensity*=.78
      }
      // Compute directional off-screen hull wrap light from the accretion disk
      // and nearest lit planet so Kepler's ceramic bevels shift warmly/coolly
      // even when those sources sit off-screen (zero extra draw calls / samples).
      invCamQ.copy(cam.quaternion).invert()
      const planeH=disk.dot(f.p)
      hullPlaneVec.copy(f.p).addScaledVector(disk,-planeH)
      const planeR=hullPlaneVec.length()
      const targetR=M.clamp(planeR,3.2*MASS,7.6*MASS)
      if(planeR>.001)hullPlaneVec.multiplyScalar(targetR/planeR)
      else hullPlaneVec.set(targetR,0,0)
      hullDiskVec.subVectors(hullPlaneVec,f.p)
      const diskDist=Math.max(MASS*.45,hullDiskVec.length())
      hullDiskVec.divideScalar(diskDist).applyQuaternion(invCamQ)
      hullLight.hullDiskDir.value.copy(hullDiskVec)
      const diskPower=u.uFed.value*(.25+.75*light)/(1.+0.10*Math.max(0,diskDist/MASS-1.2))
      const nearDiskBoost=1.+0.65*(1.-M.smoothstep(Math.abs(planeH)/MASS,.15,2.4))*(1.-M.smoothstep(unit,4.,12.))
      const dGain=Math.min(1.85,diskPower*nearDiskBoost*.92)
      hullLight.hullDiskCol.value.setRGB(1.0*dGain,.56*dGain,.20*dGain)
      if(ultra||!basin.visible){
        const pFill=ultra?planetLight:planetLight.update(f.p,f.system)
        if(pFill.strength>.001){
          hullLight.hullPlanetDir.value.copy(pFill.direction).applyQuaternion(invCamQ)
          const pGain=Math.min(2.2,pFill.strength*.92)
          hullLight.hullPlanetCol.value.copy(pFill.color).multiplyScalar(pGain)
        }
        // Pull back flat studio fill so warm disk + cool planet bounce sculpt Kepler's ceramic hull.
        const wrapMix=Math.min(1.,dGain*.55+pFill.strength*.55)
        ambient.intensity*=M.lerp(1.,.54,wrapMix)
        sun.intensity*=M.lerp(1.,.78,wrapMix)
      }
    }else if(phase===3){
      scene.environmentIntensity=.82
      sun.color.setHex(0xfff6e8)
      rim.color.setHex(0xa8d8ff)
      sun.intensity=3.4+.22*Math.sin(time*2.4)
      rim.intensity=1.9
    }else if(phase===4){
      scene.environmentIntensity=.62
      sun.position.set(11,14,8)
      rim.position.set(-8,-6,-12)
      sun.color.setHex(0xffdfb4)
      rim.color.setHex(0x7fc4ff)
      sun.intensity=3.0
      rim.intensity=1.65
    }else if(phase===5){
      applyQuasarLighting(f.p,time,rig.reduced,sun,rim,bounce,ambient,scene)
    }else if(phase===7){
      applyTesseractLighting(leaving||entering?tesseractSpawn:f.p,f.w,time,rig.reduced,sun,rim,bounce,ambient,scene)
    }else if(phase===6){
      applySupernovaLighting(f.p,time,rig.reduced,sun,rim,bounce,ambient,scene)
    }else if(phase===8){
      applyManifoldLighting(time,rig.reduced,sun,rim,bounce,ambient,scene)
    }else{
      rim.color.setHex(0x89bbff)
      sun.position.copy(dir).multiplyScalar(24)
      const pulse=Math.sin(time*6.-Math.max(0,unit-.97)*2.3)
      sun.intensity*=1+(rig.reduced?.035:.17)*pulse
    }
    // The light reaching the hull continuously follows the changing source.
    const dark=f.world===0?(1-M.smoothstep(unit,1.015,2.1))*(1-M.smoothstep(progress,.11,.39)):0
    if(entering){
      const light=M.smoothstep(progress,.08,.42)
      sun.position.lerp(dir.multiplyScalar(24),1-light)
      sun.intensity=M.lerp(1.6,sun.intensity,light)
    }
    if(leaving&&phase!==7){
      const open=M.smoothstep(progress,.02,1)
      sun.position.lerpVectors(new V(-11,14,-4),new V(0,8,-21),open)
      rim.position.lerpVectors(new V(6,8,2),new V(9,-17,-22),open)
      sun.intensity=M.lerp(3.1+Math.sin(time*2.8),toWhite?3.4:toQuasar?3.6:2.74*(1+.22*Math.sin(time*6)),open)
      rim.intensity=M.lerp(1.6,toWhite?1.9:toQuasar?2.4:1.45,open)
      sun.color.setHex(0xffdaac).lerp(new T.Color(toWhite?0xfff6e8:toFractal?0xffdfb4:toQuasar?0xffd6a0:0x9fe5ff),open)
      scene.environmentIntensity=M.lerp(.69,toWhite?.82:toFractal?.62:toQuasar?.66:.45,open)
      scene.environmentRotation.z=tilt.z-.63*(1+open)
    }
    sun.intensity*=1-.96*dark
    rim.intensity*=1-.97*dark
    ambient.intensity*=1-.81*dark
    scene.environmentIntensity*=1-.96*dark
    hullLight.hullDiskCol.value.multiplyScalar(1-.95*dark)
    hullLight.hullPlanetCol.value.multiplyScalar(1-.90*dark)
    if(leavingVesper||leavingWhite||leavingFractal||leavingQuasar||leavingSupernova||leavingManifold){
      const open=M.smoothstep(progress,.05,1)
      sun.color.setHex(leavingVesper?0x9fe5ff:leavingFractal?0xffdfb4:leavingQuasar?0xffd6a0:leavingSupernova?0xd8eeff:leavingManifold?0x9be9df:0xfff6e8).lerp(new T.Color(0xffd5a5),open)
      rim.color.setHex(leavingVesper?0x89bbff:leavingFractal?0x7fc4ff:leavingQuasar?0x72b8df:leavingSupernova?0xff6c8a:leavingManifold?0xc7a3ff:0xa8d8ff).lerp(new T.Color(0xffcb91),open)
      scene.environmentIntensity=M.lerp(leavingVesper?.45:leavingFractal?.62:leavingQuasar?.64:leavingSupernova?.62:leavingManifold?.68:.82,.38,open)
      gpu.setRenderTarget(bodies)
      gpu.setClearColor(0,0)
      gpu.clear()
      eye.set(0,0,9.5+4*(1-progress)**2)
      lens.update(eye.length())
      u.critical.value=lens.angle
      u.warp.value=rig.reduced?0:(1-progress)*.65
    }
    if(!phase&&!entering&&!leavingVesper&&!leavingWhite&&!leavingFractal&&!leavingQuasar&&!leavingSupernova&&!leavingManifold){
      gpu.setRenderTarget(bodies)
      gpu.setClearColor(0,0)
      gpu.clear()
      geodesicScale.value=MASS
      objects.draw(gpu,cam,worldEye,0,f.clock,lens.angle,f.system,f.eventAge())
    }
    if(leaving||leavingTess){
      if(phase===7){
        eye.copy(tesseractSpawn).addScaledVector(cam.position,TESSERACT_SHIP_SCALE)
      }else if(toFractal){
        eye.copy(fractalSpawn).add(new V(0,0,10*(1-progress)**2))
      }else if(toQuasar){
        eye.copy(quasarSpawn).add(new V(0,18*(1-progress)**2,34*(1-progress)**2))
      }else if(toSupernova){
        eye.copy(supernovaSpawn).add(new V(0,10*(1-progress)**2,26*(1-progress)**2))
      }else if(toManifold){
        eye.copy(manifoldSpawn).add(new V(0,0,4*(1-progress)**2))
      }else{
        eye.set(0,0,24+17*(1-progress)**2)
      }
      u.warp.value=0
    }
    if(opening>0){
      eye.copy(tesseractSpawn).addScaledVector(cam.position,TESSERACT_SHIP_SCALE)
      // The entrance corridor is empty. Follow its +Z axis and brake
      // continuously to the exact chase pose at emergence.
      const remaining=1-M.clamp((progress-.51)/.49,0,1)
      eye.z-=(rig.reduced?38:123)*remaining*remaining
    }
    const drawTesseract=(target:T.WebGLRenderTarget,origin:T.Vector3)=>{
      const tu=tesseractMat.uniforms
      tu.sky.value=stars.texture
      tu.frame.value.copy(u.frame.value)
      tu.plane.value.copy(u.plane.value)
      tu.eye.value.copy(origin)
      tu.uW.value=f.w
      tu.time.value=time
      tu.reduced.value=+rig.reduced
      tu.uQuality.value=u.quality.value
      tu.uCamNear.value=cam.near
      tu.uCamFar.value=cam.far
      tu.uPixels.value=target.height
      gpu.setRenderTarget(target)
      gpu.clear(true,true,false)
      draw(target,tesseractMat)
      // Preserve real gl_FragDepth so the 6 monumental portals occlude authentically behind beams!
      geodesicScale.value=1
      objects.draw(gpu,cam,origin,7,f.clock,lens.angle,f.system)
    }
    if(phase===7){
      drawTesseract(main,eye)
      if(intoHub&&opening<1)draw(main,skyMat)
      gpu.clearDepth()
    }else if(phase===4){
      const fu=fractalMat.uniforms
      fu.frame.value.copy(u.frame.value)
      fu.plane.value.copy(u.plane.value)
      fu.eye.value.copy(eye)
      fu.time.value=time
      fu.reduced.value=+rig.reduced
      fu.uCamNear.value=cam.near
      fu.uCamFar.value=cam.far
      fu.uQuality.value=u.quality.value
      gpu.setRenderTarget(main)
      gpu.setClearColor(0x06080d,1)
      gpu.clear(true,true,false)
      draw(main,fractalMat)
      // Preserve main's real gl_FragDepth so portals, relics, AND Kepler are occluded by fractal pillars!
      geodesicScale.value=1
      objects.draw(gpu,cam,eye,4,f.clock,lens.angle,f.system)
    }else if(phase===5){
      const qu=quasarMat.uniforms
      qu.sky.value=stars.texture
      qu.frame.value.copy(u.frame.value)
      qu.plane.value.copy(u.plane.value)
      qu.eye.value.copy(eye)
      qu.time.value=time
      qu.reduced.value=+rig.reduced
      qu.uQuality.value=u.quality.value
      qu.uCamNear.value=cam.near
      qu.uCamFar.value=cam.far
      gpu.setRenderTarget(main)
      gpu.setClearColor(0x020306,1)
      gpu.clear(true,true,false)
      draw(main,quasarMat)
      geodesicScale.value=1
      objects.draw(gpu,cam,eye,5,f.clock,lens.angle,f.system)
      gpu.clearDepth()
    }else if(phase===6){
      const su=supernovaMat.uniforms
      su.sky.value=stars.texture
      su.frame.value.copy(u.frame.value)
      su.plane.value.copy(u.plane.value)
      su.eye.value.copy(eye)
      su.time.value=time
      su.reduced.value=+rig.reduced
      su.uQuality.value=u.quality.value
      su.uCamNear.value=cam.near
      su.uCamFar.value=cam.far
      gpu.setRenderTarget(main)
      gpu.setClearColor(0x020308,1)
      gpu.clear(true,true,false)
      draw(main,supernovaMat)
      geodesicScale.value=1
      objects.draw(gpu,cam,eye,6,f.clock,lens.angle,f.system)
      gpu.clearDepth()
    }else if(phase===8){
      const mu=manifoldMat.uniforms
      mu.frame.value.copy(u.frame.value)
      mu.plane.value.copy(u.plane.value)
      mu.eye.value.copy(eye)
      mu.time.value=time
      mu.reduced.value=+rig.reduced
      mu.uCamNear.value=cam.near
      mu.uCamFar.value=cam.far
      mu.uQuality.value=u.quality.value
      gpu.setRenderTarget(main)
      gpu.setClearColor(0x04050c,1)
      gpu.clear(true,true,false)
      draw(main,manifoldMat)
      geodesicScale.value=1
      objects.draw(gpu,cam,eye,8,f.clock,lens.angle,f.system)
    }else if(phase!==1){
      draw(main,skyMat)
      gpu.clearDepth()
    }
    if(ambush)ambush.group.visible=false
    if(phase===2&&f.world===2&&!f.transit&&f.defense.phase!=='idle'){
      if(!ambush){
        ambush=makeAmbush()
        ambush.group.position.copy(sites[2][1].p)
        objects.scene.add(ambush.group)
      }
      ambush.update(f.defense,rig.reduced)
    }
    if(phase===2||phase===3){
      geodesicScale.value=1
      objects.draw(gpu,cam,eye,phase,f.clock,lens.angle,f.system)
      gpu.clearDepth()
    }
    if(interlace>0){
      if(leavingTess)drawTesseract(layer,worldEye)
      else{
        u.phase.value=1;u.jump.value=0;u.warp.value=0
        draw(layer,skyMat)
        gpu.clearDepth()
        const pathEye=returning?f.continuumReturn:entering?new V(0,0,8*(1-progress)**1.45):worldEye.clone()
        if(leaving)pathEye.addScaledVector(f.v,Math.min(t,1.5))
        continuum.draw(gpu,cam,pathEye,f,time,rig.reduced,entering?M.smoothstep(progress,.45,.97):interlace)
      }
      {
        reveal.uniforms.amount.value=interlace
        reveal.uniforms.leaving.value=+(leaving||leavingTess)
        reveal.uniforms.motion.value=rig.reduced?.12:1
        draw(main,reveal)
      }
      gpu.clearDepth()
    }
    let inAir=false
    let activeAir:T.ShaderMaterial|null=null
    if(scout)scout.root.visible=false
    if(nix)nix.root.visible=false
    if(!f.landing)terrain.clear()
    else{
      const body=f.world===0?f.system.bodies[f.landing.bodyIndex]:sites[f.world][f.landing.bodyIndex]
      const shipUnit=f.world===0?SHIP_UNIT:.00018
      const altitude=(f.p.distanceTo(body.p)-body.radius)/shipUnit
      const close=altitude<5200
      let cloudShade=1
      const airProfile=AIR_PROFILES[body.id]
      if(airProfile){
        const scale=f.world===0?METRES_PER_UNIT:10/.00018
        const a=airShared
        const local=a.zenith.value as T.Vector3
        local.subVectors(worldEye,body.p)
        const h=Math.max(0,(local.length()-body.radius)*scale*.001)
        const radiusKm=body.radius*scale*.001
        const light=a.sun.value as T.Vector3
        if(f.world===0)light.subVectors(f.system.bodies[5].p,worldEye).normalize()
        else light.set(0,0,0).sub(worldEye).normalize()
        local.normalize()
        const elevation=light.dot(local)
        a.height.value=h
        a.radiusKm.value=radiusKm
        const result=airProfile.update({
          world:f.world,bodyId:body.id,local,heightKm:h,radiusKm,lightDir:light,worldEye,elevation,time:f.clock,
          weatherDrift,pixels:grain.image.data as Uint8Array,noise:atmosphereNoise,shared:a
        })
        if(result.active){
          inAir=true
          activeAir=airMaterial(airProfile)
          cloudShade=result.cloudShade
          if(result.fade!==undefined)a.fade.value=result.fade
          const influence=result.sunInfluence??0
          if(influence>0){
            sun.intensity*=M.lerp(1,cloudShade,influence)
            sun.color.lerp(sunsetLight,influence*Math.exp(-Math.abs(result.elevation??elevation)*8))
            ambient.color.lerp(skylight,influence)
          }
        }
      }
      const cruise=f.landing.pilot?.cruise??0
      terrain.update(close,cruise<=.42)
      if(close){
        const {attitude,datum}=f.landing
        if(f.onVela&&f.contact.phase!=='silent'&&!cruise){
          if(!scout){
            scout=makeScout()
            basin.add(scout.root)
          }
          scout.update(f.contact,time,rig.reduced)
        }
        basin.quaternion.copy(datum)
        basin.position.set(0,-altitude,0).applyQuaternion(attitude)
        const surface=terrain.material.uniforms
        surface.toLocal.value.setFromMatrix4(new T.Matrix4().makeRotationFromQuaternion(attitude)).transpose()
        surface.cloudShade.value=cloudShade
        surface.blend.value=(1-M.smoothstep(altitude,530,5200))*(1-M.smoothstep(cruise,.08,.42))
        surface.height.value=altitude-site.ground(0,0)/10
        surface.time.value=time
        if(body.id==='ice'&&cruise<=.42){
          const radius=body.radius/shipUnit
          if(!nix){
            nix=makeNixScene(radius,grain)
            basin.add(nix.root)
            surface.nixRange.value=nix.endpoint
            surface.nixStencil.value=nix.stencil
          }
          surface.nixMotion.value=rig.reduced?0:1
          const frame=f.landing.pilot?.frame??f.landing.frame
          surface.nixFrame.value.setFromMatrix4(new T.Matrix4().makeRotationFromQuaternion(frame))
          surface.nixOrigin.value.set(0,radius+altitude,0).applyQuaternion(frame)
          nix.update(surface.nixOrigin.value,time,rig.reduced,surface.blend.value)
        }
        surface.lightDir.value.copy(sun.position).normalize().applyMatrix3(surface.toLocal.value)
      }
    }
    dust.update(cam,f.v,dt,phase,f.boost,dark,cockpit.visible,rig.reduced,f.onGround)
    hullLight.hullGain.value=0
    if(ultra&&(ship.visible||cockpit.visible)&&phase===0&&!t&&!basin.visible){
      blurMat.uniforms.source.value=main.texture
      blurMat.uniforms.stepSize.value.set(.38/probe.width,.38/probe.height)
      draw(probe,blurMat)
      gpu.setRenderTarget(main)
      hullLight.hullPlane.value.copy(u.plane.value)
      hullLight.hullGain.value=1.65*(1-dark)
    }
    if(inAir&&activeAir){
      // Composite fog over the ground and sky, but keep the nearby cockpit clear.
      const show=basin.visible
      airShared.clip.value.set(cam.near,cam.far)
      const useHigherAir=activeAir===airMaterials.get('nereid')
      if(show)gpu.render(basin,cam)
      basin.visible=false
      // Render Nereid/Vela depth-aware clouds into the idle 0.75x layer target for
      // real physical cloud-mountain depth sorting AND noticeably cleaner silhouettes!
      const airRT=useHigherAir?layer:bloom[0]
      draw(airRT,activeAir)
      overlay.uniforms.fog.value=airRT.texture
      draw(main,overlay)
      overlay.uniforms.fog.value=bloom[0].texture
      gpu.clearDepth()
      gpu.render(scene,cam)
      basin.visible=show
    }else gpu.render(scene,cam)
    let prev=main
    for(const level of bloom){
      blurMat.uniforms.source.value=prev.texture
      blurMat.uniforms.stepSize.value.set(1.35/prev.width,1.35/prev.height)
      draw(level,blurMat)
      prev=level
    }
    finalMat.uniforms.uHalation.value=phase===0&&!t?(1-M.smoothstep(unit,14,26))*M.smoothstep(unit,1.04,1.85):0
    finalMat.uniforms.uMotion.value=rig.reduced?0:M.clamp(f.boost*.85,0,1)
    finalMat.uniforms.uTime.value=rig.reduced?0:time
    finalMat.uniforms.uGrain.value=rig.reduced?.002:.0075
    finalMat.uniforms.uDiffract.value=phase===5?.68:phase===6?.58:phase===0?.44:.32
    finalMat.uniforms.uChroma.value=(phase===5?.42:phase===6?.38:phase===0?.26:.20)*(rig.reduced?.35:1)
    if(phase===5){
      finalMat.uniforms.uExposure.value=.96
      finalMat.uniforms.uBloom.value=.62
      finalMat.uniforms.uBloomThr.value=1.0
      finalMat.uniforms.uContrast.value=1.02
      finalMat.uniforms.uSat.value=.95
    }else if(phase===6){
      finalMat.uniforms.uExposure.value=.92
      finalMat.uniforms.uBloom.value=.46
      finalMat.uniforms.uBloomThr.value=1.08
      finalMat.uniforms.uContrast.value=1.06
      finalMat.uniforms.uSat.value=1.14
    }else if(phase===7){
      const p=finalMat.uniforms,blend=intoHub?opening:1
      p.uExposure.value=M.lerp(p.uExposure.value,1.06,blend)
      p.uBloom.value=M.lerp(p.uBloom.value,.56,blend)
      p.uBloomThr.value=M.lerp(p.uBloomThr.value,.92,blend)
      p.uContrast.value=M.lerp(p.uContrast.value,1.02,blend)
      p.uSat.value=M.lerp(p.uSat.value,.92,blend)
    }else if(phase===8){
      finalMat.uniforms.uExposure.value=.98
      finalMat.uniforms.uBloom.value=.32
      finalMat.uniforms.uBloomThr.value=1.08
      finalMat.uniforms.uContrast.value=1.12
      finalMat.uniforms.uSat.value=1.18
    }
    const adapt=(quality>=3||phase===8)&&(phase===0||phase===8)&&!t
    if(adapt){
      meter.uniforms.previous.value=history.texture
      meter.uniforms.elapsed.value=dt
      meter.uniforms.resetMeter.value=+!meterReady
      draw(nextExposure,meter)
      const temp=history;history=nextExposure;nextExposure=temp
      finalMat.uniforms.metered.value=history.texture
    }
    meterReady=adapt
    // Restore the authored exposure before crossing the horizon.
    finalMat.uniforms.uUltra.value=adapt?(phase===8?.45*M.smoothstep(unit,0,.5):.85*M.smoothstep(unit,1.2,2.6)):0
    draw(null,finalMat)
    prewarm()
    const bpp=half===T.HalfFloatType?8:4
    const targetBytes=(ultra?probe.width*probe.height*bpp*4/3:0)+(main.width*main.height*(bpp*7/3+8)+(layer.width*layer.height+640*360*2)*(bpp+4)+4096*2048*bpp*4/3+1024*1024*8)
    diagnostics.end(gpu,dt,main.width,main.height,quality,stars.complete,targetBytes)
    if(!quality && !document.hidden && dt>0 && dt<.2) {
      elapsed+=dt;frames++
      if(elapsed>1.8){
        const fps=frames/elapsed
        const next=M.clamp(scale+(fps<50?-.1:fps>57?.05:0),.55,1)
        if(Math.abs(next-scale)>.01) resize(next)
        elapsed=frames=0
      }
    }
  }
  function dispose(){
    stopWorld()
    terrain.clear()
    terrain.material.dispose()
    nix?.stencil.dispose()
    window.removeEventListener('resize',handleResize)
    const resources=new Set<{dispose:()=>void}>()
    for(const root of [scene,objects.scene,continuum.scene])root.traverse(obj=>{
      if(obj instanceof T.Mesh||obj instanceof T.Line||obj instanceof T.Points){
        resources.add(obj.geometry);resources.add(obj.material)
        if(obj instanceof T.InstancedMesh)resources.add(obj)
      }
    })
    for(const res of resources)res.dispose()
    for(const res of [quad.geometry,main,probe,meter,history,nextExposure,bodies,archiveBodies,layer,reveal,archive,continuum,...bloom,stars,environment,grain,patina,lens.map,sun.shadow,dust,
      background,skyMat,...airMaterials.values(),overlay,fractalMat,manifoldMat,quasarMat,quasarTex,quasarVol,supernovaMat,tesseractMat,blurMat,finalMat,diagnostics,gpu])res.dispose()
  }
  return {site,rig,render,dispose,diagnostics,apparent:(target:T.Vector3)=>lens.apparent(worldEye,target,MASS),bhView,get view(){return bhView},setView,get views(){return VIEWS.length-1},setQuality:(n:number)=>{quality=n;resize([.85,.58,.8,1,1][n])},get scale(){return scale}}
}
