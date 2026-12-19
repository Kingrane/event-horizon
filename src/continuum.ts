import * as T from 'three'
import noise from './noise.glsl?raw'
import metal from './metal.glsl?raw'
import sweep from './sweep.glsl?raw'
import { buildSweep,History } from './sweep.ts'
import { exit } from './system.ts'
import type { Flight } from './flight.ts'

export class Continuum {
  scene=new T.Scene()
  camera=new T.PerspectiveCamera(49,1,.008,98)
  private history=new History()
  private slice={value:0}
  private weave={value:1}
  private clock={value:0}
  private gate=new T.Group()
  private strands:T.Mesh
  constructor(grain:T.Texture,ship:T.Group,station?:T.Group){
    const uniforms={grain:{value:grain},slice:this.slice,weave:this.weave,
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
      fragmentShader:noise+`varying vec3 viewN; varying vec3 local; uniform float elapsed,slice;
        void main(){
          float limb=1.-abs(normalize(viewN).z);
          float caustic=noise3(local*4.+elapsed*.24+slice);
          float arc=pow(limb,2.4);
          vec3 gas=mix(vec3(.046,.15,.23),vec3(.28,.65,.96),caustic);
          gl_FragColor=vec4(gas*(.28+arc*4.),.48+.38*arc);
        }`})
    this.gate.add(new T.Mesh(new T.SphereGeometry(1.55,48,30),film))
  }
  draw(gpu:T.WebGLRenderer,cam:T.PerspectiveCamera,eye:T.Vector3,f:Flight,time:number,reduced:boolean,unfold=1){
    this.history.capture(f)
    this.camera.position.copy(eye);this.camera.quaternion.copy(cam.quaternion)
    this.camera.aspect=cam.aspect;this.camera.fov=cam.fov;this.camera.updateProjectionMatrix()
    this.clock.value=time*(reduced?.22:1)
    this.slice.value=f.w
    this.weave.value=unfold
    this.gate.visible=unfold>.97
    this.strands.rotation.set(.019,.052,.085)
    gpu.render(this.scene,this.camera)
  }
  dispose(){this.history.texture.dispose()}
}
