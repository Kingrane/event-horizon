import * as T from 'three'
import noise from './noise.glsl?raw'
import metal from './metal.glsl?raw'
import sweep from './sweep.glsl?raw'
import { buildSweep,History } from './sweep.ts'
import { exit } from './system.ts'
import type { Flight } from './flight.ts'

export class Continuum {
  scene=new T.Scene()
  camera=new T.PerspectiveCamera(49,1,.115,98)
  private history=new History()
  private slice={value:0}
  private weave={value:1}
  private clock={value:0}
  private gate=new T.Group()
  private aperture={value:1}
  private strands:T.Mesh
  constructor(grain:T.Texture,ship:T.Group,station:T.Group,archive:T.Texture){
    const uniforms={aperture:this.aperture,archive:{value:archive},grain:{value:grain},slice:this.slice,weave:this.weave,
      elapsed:this.clock,historyMap:{value:this.history.texture}}
    const metalShader=new T.ShaderMaterial({vertexShader:sweep,fragmentShader:noise+metal,uniforms})
    const strands=this.strands=new T.Mesh(buildSweep(ship,station),metalShader)
    strands.frustumCulled=false
    this.scene.add(strands,this.gate)
    this.gate.position.copy(exit)
    // An opening in the material. No key, alignment threshold or puzzle.
    const film=new T.ShaderMaterial({
      uniforms,transparent:true,depthWrite:false,side:T.DoubleSide,
      vertexShader:`varying vec3 viewN; varying vec3 local;
        void main(){local=position;viewN=normalMatrix*normal;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
      fragmentShader:noise+`varying vec3 viewN; varying vec3 local; uniform float elapsed,slice,aperture;
        void main(){
          float limb=1.-abs(normalize(viewN).z);
          float caustic=noise3(local*4.+elapsed*.24+slice);
          float arc=pow(limb,2.4);
          vec3 gas=mix(vec3(.046,.15,.23),vec3(.28,.65,.96),caustic);
          gl_FragColor=vec4(gas*(.28+arc*4.),(.48+.38*arc)*aperture);
        }`})
    // A continuous vertical slit scan of the selected moment. Offset each
    // profile along the direction recorded at that instant, including thrust.
    const filmGeometry=new T.PlaneGeometry(1,1,1,32)
    const exposure=new T.InstancedMesh(filmGeometry,new T.ShaderMaterial({
      uniforms,side:T.DoubleSide,transparent:true,depthWrite:false,
      vertexShader:`
        uniform sampler2D historyMap;
        uniform float slice,weave;
        varying vec2 scan;
        varying float lip,glint;
        void main(){
          float strip=float(gl_InstanceID);
          float x=(strip+uv.x)/240.;
          float y=uv.y;
          float index=clamp(.5+.5*slice+.13*(x-.5),0.,1.)*510.;
          vec4 state=mix(texelFetch(historyMap,ivec2(int(index),0),0),texelFetch(historyMap,ivec2(int(index)+1,0),0),fract(index));
          vec3 pos=vec3((x-.5)*8.,(y-.5)*4.5,-8.25);
          float curve=(x-.5)*(x-.5);
          pos.z+=curve*6.+state.z*.88+.045*sin(strip*8.);
          pos.xy+=state.xy+vec2(.12*slice, .1+.22*state.w);
          scan=vec2(x,y);lip=uv.x;glint=state.w;
          gl_Position=projectionMatrix*viewMatrix*vec4(pos,1.);
        }`,
      fragmentShader:`
        uniform sampler2D archive;uniform float weave;
        varying vec2 scan; varying float lip,glint;
        void main(){
          vec3 col=texture2D(archive,scan).rgb;
          float coverage=smoothstep(.04,.31,min(scan.y,1.-scan.y))*smoothstep(.0,.17,min(scan.x,1.-scan.x));
          float edge=pow(lip,8.);
          gl_FragColor=vec4(col*(.73+.16*glint)+vec3(.11,.076,.044)*edge,coverage*(.58+.22*edge)*weave);
        }`
    }),240)
    exposure.frustumCulled=false
    this.scene.add(exposure)
    this.gate.add(new T.Mesh(new T.SphereGeometry(1.55,48,30),film))
  }
  draw(gpu:T.WebGLRenderer,cam:T.PerspectiveCamera,eye:T.Vector3,f:Flight,time:number,reduced:boolean,unfold=1){
    this.history.capture(f)
    this.camera.position.copy(eye);this.camera.quaternion.copy(cam.quaternion)
    this.camera.aspect=cam.aspect;this.camera.fov=cam.fov;this.camera.updateProjectionMatrix()
    this.clock.value=time*(reduced?.22:1)
    this.slice.value=f.w
    this.weave.value=unfold
    this.aperture.value=T.MathUtils.smoothstep(unfold,.65,1.)
    this.gate.visible=this.aperture.value>.001
    this.strands.rotation.set(.044,-.086,.027)
    gpu.render(this.scene,this.camera)
  }
  dispose(){this.history.texture.dispose()}
}
