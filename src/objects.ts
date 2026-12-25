import * as T from 'three'
import { ringAxis as axis } from './eclipse.ts'
import noise from './noise.glsl?raw'
import planet from './planet.glsl?raw'
import orbitalRime from './orbital-rime.glsl?raw'
import orbitalOchre from './orbital-ochre.glsl?raw'
import orbitalPrism from './orbital-prism.glsl?raw'
import orbitalSelen from './orbital-selen.glsl?raw'
import {makeDisruption} from './disruption.ts'
import { bendGeometry } from './projection.ts'
import type { Lens } from './lens.ts'
import { Debris } from './debris.ts'
import { sites, giant, station, ember, ice, prism, vesperReturn, returnGate, relicShard, moonPosition, moons,type Orrery } from './system.ts'
import { fractalReturn, fractalCore, fractalEcho, FRACTAL_SHIP_SCALE } from './fractal.ts'
import { quasarReturn } from './quasar.ts'
import { supernovaReturn } from './supernova.ts'
import { manifoldReturn, manifoldNode, manifoldEcho, MANIFOLD_SHIP_SCALE } from './manifold.ts'
import { tesseractToContinuum, tesseractToVesper, tesseractToWhite, tesseractToFractal, tesseractToQuasar, tesseractToSupernova, tesseractToManifold, tesseractReturn } from './tesseract4d.ts'
import { makeAtmosphere } from './atmosphere.ts'
import { makeAurora } from './aurora.ts'
import { RingDebrisField, makeVulcanFragments, makeComet } from './rings.ts'
const V=T.Vector3
const planetSource=planet.replace('//__ORBITAL_SHADERS__',[orbitalRime,orbitalOchre,orbitalPrism,orbitalSelen].join('\n'))
// Redistribute the existing latitude rings around the camera's sub-point
// near a planet. Keep localP in the original planetary frame for shading.
const planetVertex=`
varying vec3 localP;
void main(){
  localP=position;
  vec3 radial=-transpose(mat3(viewMatrix))*modelViewMatrix[3].xyz;
  float range=length(radial)/length(modelMatrix[0].xyz);
  if(range<1.6){
    vec3 y=normalize(radial);
    vec3 x=normalize(cross(abs(y.z)<.96?vec3(0.,0.,1.):vec3(1.,0.,0.),y));
    vec3 z=cross(x,y);
    float t=1.-uv.y;
    float theta=3.14159265*mix(t*t*t,t,smoothstep(1.05,1.6,range)*.42);
    float phi=6.28318531*uv.x;
    localP=y*cos(theta)+(z*sin(phi)-x*cos(phi))*sin(theta);
    // Keep the distant shell below the deepest local valleys.
    localP*=1.-(1.-smoothstep(1.,1.001,range))*.00003/length(modelMatrix[0].xyz);
  }
  gl_Position=projectionMatrix*modelViewMatrix*vec4(localP,1.);
}`
const vertexShader=`
varying vec3 localP;
void main(){
  localP=position;
  gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
}`
const ringProfile=`
uniform vec4 moonDiscs[3];
float moonLight(vec3 point,vec3 sun){
  float light=1.;
  for(int i=0;i<3;i++){
    vec3 offset=moonDiscs[i].xyz-point;
    float along=dot(offset,sun);
    float radius=moonDiscs[i].w;
    float width=.004+.012*max(0.,along);
    if(along>0.)light*=.13+.87*smoothstep(radius-width,radius+width,length(offset-along*sun));
  }
  return light;
}
float ringDepth(float r,float width){
  float w=max(.001,width*.5);
  float mask=smoothstep(1.23,1.43,r)*(1.-smoothstep(2.07,2.25,r));
  // The inner moon clears a lane at 34.25 / 20 planet radii.
  mask*=smoothstep(.081-w,.09+w,abs(r-1.7125));
  mask*=smoothstep(.019-w,.019+w,abs(r-1.84))*smoothstep(.006-w,.006+w,abs(r-1.99));
  float coarse=noise3(vec3(r*34.,2.,3.));
  float fine=noise3(vec3(r*93.,1.,1.));
  float silk=noise3(vec3(r*280.,3.,5.));
  float bands=.47*coarse+.31*mix(fine,.5,smoothstep(.004,.016,width))
                       +.22*mix(silk,.5,smoothstep(.001,.006,width));
  return mask*(.65+5.1*smoothstep(.19,.74,bands));
}
`
const rings=`
varying vec3 localP;
uniform vec3 sunDir,axis;
uniform mat4 modelMatrix;
void main(){
  float r=length(localP);
  float tau=ringDepth(r,fwidth(r));
  vec3 eye=normalize(cameraPosition-(modelMatrix*vec4(localP,1.)).xyz);
  float incidence=dot(axis,eye);
  float opacity=1.-exp(-tau/max(.08,abs(incidence)));
  if(opacity<.012)discard;
  vec3 c=mix(vec3(.135,.115,.098),vec3(.85,.737,.56),tau/5.75);
  float facing=dot(localP,sunDir);
  if(facing<0.)c*=.065+.935*smoothstep(.96,1.03,length(localP-facing*sunDir));
  float lit=smoothstep(-.04,.04,incidence*dot(axis,sunDir));
  gl_FragColor=vec4(c*mix(.19,.76,lit)*moonLight(localP,sunDir),opacity);
}`

// One draw per material for the truss, pressurised modules and broken solar wings.
function outpost(beacon=false){
  const root=new T.Group()
  const finish=[
    new T.MeshStandardMaterial({color:0xb8b3a5,metalness:.43,roughness:.48}),
    new T.MeshStandardMaterial({color:0x48515e,metalness:.7,roughness:.31}),
    new T.MeshStandardMaterial({color:0x314263,metalness:.57,roughness:.25}),
    new T.MeshStandardMaterial({color:0xb16c2e,metalness:.6,roughness:.36}),
    new T.MeshBasicMaterial({color:new T.Color(.7,1.5,2.4)}),
    new T.MeshBasicMaterial({color:new T.Color(3,.32,.01)})
  ]
  const sections=finish.map(()=>[] as T.Matrix4[])
  const cube=new T.BoxGeometry()
  const o=new T.Object3D()
  function panel(mat:number,x:number,y:number,z:number,w:number,h:number,l:number,roll=0){
    o.position.set(x,y,z);o.rotation.set(0,0,roll);o.scale.set(w,h,l)
    o.updateMatrix();sections[mat].push(o.matrix.clone())
  }
  const cylinder=new T.CylinderGeometry(1,1,1,24)
  function drum(mat:number,z:number,r:number,d:number){
    const c=new T.Mesh(cylinder,finish[mat])
    c.position.z=z;c.rotation.x=Math.PI*.5;c.scale.set(r,d,r);root.add(c)
  }
  drum(1,0,.056,.68)
  for(let i=0;i<6;i++){
    const z=-.3+i*.126
    drum(i%2?0:1,z,.082,.107)
    drum(i===2?3:1,z+.037,.09,.019)
    for(let s=-1;s<2;s+=2){
      panel(1,s*.069,0,z,.037,.084,.085)
      panel(4,s*.09,.014,z,.006,.009,.05)
    }
  }
  drum(1,.389,.072,.054);drum(3,.423,.064,.016);drum(1,.434,.05,.01)
  if(!beacon){
    for(let k=0;k<52;k++){
      const a=k*Math.PI/26,x=Math.cos(a),y=Math.sin(a)
      if(k>38&&k<43)continue
      panel(k%5===1?3:k%2,.36*x,.36*y,-.086,.072,.042,.087,a)
      for(const z of [-.134,-.036]){
        panel(1,.37*x,.37*y,z,.017,.05,.021,a)
        panel(k%7===0?5:4,.333*x,.333*y,z,.004,.023,.009,a)
      }
      if(k%4===0){
        panel(1,.198*x,.198*y,-.085,.316,.016,.034,a)
        for(let i=0;i<6;i++){
          const r=.092+.041*i
          panel(0,r*x,r*y,-.06,.029,.022,.007,a)
        }
      }
    }
  }
  for(const s of [-1,1]){
    panel(1,s*.35,0,.211,.61,.025,.02)
    for(const dy of [-1,1]){
      const length=dy===-1&&s===1?5:11
      for(let j=0;j<length;j++){
        const x=s*(.159+j*.044)
        panel(2,x,dy*.095,.208,.042,.145,.009)
        panel(3,x+s*.021,dy*.095,.213,.002,.148,.003)
        for(let d=0;d<7;d++)panel(1,x,dy*(.035+d*.02),.214,.042,.0014,.003)
      }
    }
    panel(5,s*.66,0,.21,.014,.014,.014)
    panel(1,.035*s,s*.22,.111,.008,.37,.012)
    panel(4,.035*s,s*.41,.111,.014,.019,.016)
  }
  sections.forEach((list,i)=>{
    const inst=new T.InstancedMesh(cube,finish[i],list.length)
    list.forEach((m,index)=>inst.setMatrixAt(index,m))
    root.add(inst)
  })
  root.rotation.set(-.34,.42,-.22)
  root.scale.setScalar(beacon?.46:1)
  return root
}
export class Objects {
  scene=new T.Scene()
  camera=new T.PerspectiveCamera(49,1,.001,4800)
  private primary=new T.Group()
  private disruption:ReturnType<typeof makeDisruption>
  private beyond=new T.Group()
  get outerWorld(){return this.beyond}
  private whiteGroup=new T.Group()
  private whiteParts:T.Object3D[]=[]
  private fractalGroup=new T.Group()
  private fractalParts:T.Object3D[]=[]
  private quasarGroup=new T.Group()
  private supernovaGroup=new T.Group()
  private manifoldGroup=new T.Group()
  private manifoldParts:T.Object3D[]=[]
  private tesseractGroup=new T.Group()
  private tesseractRings:T.Group[]=[]
  private debris:Debris
  private ringDebris:RingDebrisField
  private vulcanSlabs:T.Group
  private cometGroup:T.Group
  private atmos:T.Mesh<T.SphereGeometry,T.ShaderMaterial>[]=[]
  private planets:T.Mesh[]=[]
  private stream:T.LineSegments
  private eos:T.Mesh<T.SphereGeometry,T.ShaderMaterial>[]
  private sable:T.Mesh<T.SphereGeometry,T.ShaderMaterial>
  private nereidMoon!:T.Mesh<T.SphereGeometry,T.ShaderMaterial>
  private moonDiscs=moons.map(()=>new T.Vector4())
  private satellites:T.Mesh[]=[]
  readonly relay=outpost()
  private refuge=outpost(true)
  private now={value:0}
  private light=new T.DirectionalLight(0xffdfbe,3.8)
  private occluder=new T.Mesh(new T.SphereGeometry(1,48,32),new T.MeshBasicMaterial({colorWrite:false}))
  private edge:{value:number}
  constructor(grain:T.Texture,environment:T.Texture,lens:Lens){
    const surface=(p:T.Vector3,r:number,kind:number)=>{
      const sunDir=p.clone().negate().normalize()
      const m=new T.ShaderMaterial({vertexShader:planetVertex,fragmentShader:'uniform mat4 modelMatrix,modelViewMatrix;\n'+noise+ringProfile+planetSource,
        uniforms:{grain:{value:grain},kind:{value:kind},moonDiscs:{value:this.moonDiscs},time:this.now,axis:{value:axis},sunDir:{value:sunDir}}})
      const g=new T.SphereGeometry(1,kind===2?40:112,kind===2?28:72)
      const mesh=new T.Mesh(g,m)
      mesh.position.copy(p);mesh.scale.setScalar(r)
      return mesh
    }
    const gas=surface(giant,sites[0][1].radius,0)
    const gasAtmo=makeAtmosphere(1.045,0x82b8ee,0xe8b07a,1.05,grain,this.now)
    gas.add(gasAtmo)
    this.atmos.push(gasAtmo)
    const ring=new T.Mesh(new T.RingGeometry(1.22,2.27,224,12).rotateX(-Math.PI/2)
      .applyQuaternion(new T.Quaternion().setFromUnitVectors(new V(0,1,0),axis)),
      new T.ShaderMaterial({vertexShader,fragmentShader:noise+ringProfile+rings,transparent:true,side:T.DoubleSide,
        depthWrite:true,uniforms:{grain:{value:grain},axis:{value:axis},moonDiscs:{value:this.moonDiscs},sunDir:{value:giant.clone().negate().normalize()}}}))
    gas.add(ring)
    this.satellites=moons.map((m,i)=>surface(giant,m.r,13+i))
    this.relay.position.copy(station)
    this.refuge.position.copy(sites[2][1].p)
    const light=new T.PointLight(0xffe6c1,.44,3.8,2)
    light.position.set(.4,.42,.76)
    this.relay.add(light)
    const rescueLight=new T.PointLight(0x99ceff,.5,2.4)
    rescueLight.position.set(.3,.5,.5);this.refuge.add(rescueLight)
    const cracked=surface(ember,sites[0][2].radius,1)
    // Stretch the disrupted hemisphere into the stream of stripped debris.
    const facing=ember.clone().normalize().negate()
    const vertices=cracked.geometry.attributes.position
    const vertex=new V()
    for(let i=0;i<vertices.count;i++){
      vertex.fromBufferAttribute(vertices,i)
      const stress=Math.max(0,vertex.dot(facing))
      const fracture=.5+.5*Math.sin(22*vertex.y+11*vertex.x)*Math.cos(14*vertex.z-6*vertex.x)
      vertex.addScaledVector(facing,Math.pow(stress,9)*(.14+.27*fracture))
      vertices.setXYZ(i,vertex.x,vertex.y,vertex.z)
    }
    const filaments:T.Vector3[]=[]
    for(let k=0;k<44;k++){
      for(let j=0;j<=96;j++){
        const t=j/96, a=k*1.93+t*(k%5+1)*1.3
        const point=ember.clone().multiplyScalar(.999-t*.22)
        point.x-=17.*Math.sin(t*3.1)+Math.cos(a)*(.34+t*.58)
        point.z+=4.7*t*t+Math.sin(k*33.4)*.26
        point.y+=Math.sin(a)*(.22+.39*t)
        if(j>0)filaments.push(point)
        if(j<96)filaments.push(point)
      }
    }
    const stream=new T.LineSegments(new T.BufferGeometry().setFromPoints(filaments),
      new T.LineBasicMaterial({color:new T.Color(.91,.182,.026),transparent:true,opacity:.066,depthWrite:false,blending:T.AdditiveBlending}))
    this.stream=stream
    this.planets=[gas,cracked]
    this.sable=surface(sites[0][4].p,sites[0][4].radius,4)
    this.nereidMoon=surface(sites[0][14].p,sites[0][14].radius,12)
    // Material 15 belongs to the third Lyra moon. Keep body and shader indices separate.
    this.eos=[5,6,7,9,10,15].map(i=>{
      const mesh=surface(sites[0][i].p,sites[0][i].radius,i===15?16:i)
      mesh.userData.bodyIndex=i
      return mesh
    })
    for(const [index,shell] of [
      [3,makeAtmosphere(1.021,0xb7d8ff,0xffccb3,.73,grain,this.now)],
      [5,makeAtmosphere(1.046,0x68d4df,0xffbc83,1.16,grain,this.now)]
    ] as const){
      this.eos[index].add(shell)
      shell.material.uniforms.sunDir=this.eos[index].material.uniforms.sunDir
    }
    const ochreAir=makeAtmosphere(1.026,0xffdca4,0xe37236,.84,grain,this.now)
    this.eos[4].add(ochreAir)
    ochreAir.material.uniforms.sunDir=this.eos[4].material.uniforms.sunDir
    const cirrusAir=makeAtmosphere(1.038,0x83deff,0xd1c4f6,.87,grain,this.now)
    this.eos[2].add(cirrusAir)
    cirrusAir.material.uniforms.sunDir=this.eos[2].material.uniforms.sunDir
    this.eos[2].add(makeAurora(grain,this.eos[2].material.uniforms.sunDir,this.now))
    // 03.2 Rayleigh/Mie atmospheres on Nereid (eos[1]) and Vulcan/Cinder (cracked).
    const nerAtmo=makeAtmosphere(1.055,0x4da8ff,0xffb878,1.25,grain,this.now)
    this.eos[1].add(nerAtmo)
    this.atmos.push(nerAtmo)
    const vulAtmo=makeAtmosphere(1.06,0xff5a1f,0xffa64d,0.85,grain,this.now)
    cracked.add(vulAtmo)
    this.atmos.push(vulAtmo)
    // An optically thin limb, projected and depth-tested with the photosphere.
    const corona=new T.Mesh(new T.SphereGeometry(1,96,64),new T.ShaderMaterial({
      vertexShader,transparent:true,depthWrite:false,side:T.BackSide,
      uniforms:{grain:{value:grain},time:this.now},
      fragmentShader:'uniform mat4 modelMatrix;\n'+noise+`
        varying vec3 localP;
        uniform float time;
        void main(){
          vec3 center=modelMatrix[3].xyz;
          vec3 ray=normalize((modelMatrix*vec4(localP,1.)).xyz-cameraPosition);
          vec3 impact=center-cameraPosition;
          impact-=ray*dot(impact,ray);
          float r=length(impact)/22.;
          vec3 dir=normalize(impact+vec3(1e-6));
          // Soft low-frequency volumetric corona (no 32x/84x high-frequency rays that
          // race across the disc like a 2.5D sticker when strafing past Eos).
          float stream=fbm(dir*3.2+time*.010);
          float soft=fbm(dir*6.5+stream*1.4+time*.018);
          float h=max(0.,r-1.);
          float a=(1.-smoothstep(1.22,1.58,r))*(.92*exp(-h*20.)+.28*exp(-h*(7.5-4.5*stream)));
          gl_FragColor=vec4(vec3(2.1,.96,.34),a*(.34+.66*soft));
        }`
    }))
    corona.scale.setScalar(1.6)
    this.eos[0].add(corona)
    // Magnetic arcades share one draw and are occluded by the photosphere.
    const arcs=new T.InstancedBufferGeometry()
    const ribbon=new T.PlaneGeometry(1,1,48,1)
    arcs.setIndex(ribbon.index)
    arcs.setAttribute('position',ribbon.attributes.position)
    arcs.setAttribute('uv',ribbon.attributes.uv)
    arcs.instanceCount=48
    const loops=new T.Mesh(arcs,new T.ShaderMaterial({
      uniforms:{time:this.now},side:T.DoubleSide,transparent:true,depthWrite:false,blending:T.AdditiveBlending,
      vertexShader:`uniform float time;
        varying vec2 st;
        varying float gain;
        void main(){
          float id=float(gl_InstanceID),group=floor(id/8.),thread=mod(id,8.);
          float longitude=group*2.39996-time*.013;
          float lat=.47*sin(group*7.);
          vec3 n=normalize(vec3(cos(longitude),lat,sin(longitude)));
          vec3 tangent=normalize(cross(n,vec3(.18,1.,.55*sin(group))));
          float a=uv.x*3.141593;
          float h=(.096+.012*thread)*(.85+.28*sin(group*15.+time*.17));
          vec3 loc=n*(.985+h*sin(a))+tangent*h*cos(a);
          loc+=normalize(loc-n*.985)*position.y*.012;
          loc+=cross(n,tangent)*.012*sin(thread*2.+a*2.+time*.22);
          vec4 wp=modelMatrix*vec4(loc,1.);
          st=uv;
          gain=.59+.37*sin(a*5.-time*.6+thread*.45)+.3*pow(abs(cos(a)),6.);
          gl_Position=projectionMatrix*viewMatrix*wp;
        }`,
      fragmentShader:`varying vec2 st;varying float gain;
        void main(){gl_FragColor=vec4(1.8,.51,.092,gain*.51*(1.-abs(st.y*2.-1.)));}`
    }))
    loops.frustumCulled=false
    this.eos[0].add(loops)
    this.primary.add(...this.eos)
    // 03.5 3D fly-through ring boulders around Aurelia/Lyra (frustum & distance gated).
    this.ringDebris=new RingDebrisField(sites[0][1].radius,axis)
    // 04.3 Detached tumbling fractured crust slabs beside Vulcan/Cinder.
    this.vulcanSlabs=makeVulcanFragments(ember,sites[0][2].radius)
    // 05.2 Long-period comet drifting cleanly in outer space (far from BH hero view).
    this.cometGroup=makeComet(sites[0][8].p,grain,this.now)
    this.primary.add(gas,this.sable,this.nereidMoon,cracked,stream,this.relay,...this.satellites,this.ringDebris.group,this.vulcanSlabs,this.cometGroup)
    const opalMesh=surface(prism,sites[2][4].radius,11)
    const opalAtmo=makeAtmosphere(1.045,0x3de8d2,0xdca64e,.72,grain,this.now)
    opalAtmo.material.uniforms.sunDir=opalMesh.material.uniforms.sunDir
    opalMesh.add(opalAtmo)
    this.beyond.add(surface(ice,2.23,3),opalMesh,this.refuge)
    // White Hole landmarks: miniature real 3D Schwarzschild geodesic black hole
    // sharing the primary black hole's champagne/bronze palette and double-arch optics.
    const foldMat=new T.ShaderMaterial({
      uniforms:{grain:{value:grain},time:this.now},transparent:true,depthWrite:false,depthTest:true,side:T.DoubleSide,
      vertexShader:`varying vec2 uv0;
        void main(){
          uv0=uv*2.-1.;
          vec4 mv=modelViewMatrix*vec4(0.,0.,0.,1.);
          mv.xy+=position.xy;
          gl_Position=projectionMatrix*mv;
        }`,
      fragmentShader:noise+`varying vec2 uv0;uniform float time;
        vec3 miniPalette(float t){
          t=clamp(t,0.,1.);
          vec3 c=mix(vec3(.020,.013,.009),vec3(.086,.046,.029),smoothstep(0.,.14,t));
          c=mix(c,vec3(.215,.118,.070),smoothstep(.11,.32,t));
          c=mix(c,vec3(.42,.255,.150),smoothstep(.30,.52,t));
          c=mix(c,vec3(.70,.44,.27),smoothstep(.50,.70,t));
          c=mix(c,vec3(.88,.66,.44),smoothstep(.68,.86,t));
          c=mix(c,vec3(.97,.81,.61),smoothstep(.84,.96,t));
          c=mix(c,vec3(1.,.94,.86),smoothstep(.95,1.,t));
          return c;
        }
        vec4 miniDisk(vec3 pos,float r,vec3 axis,vec3 eyeDir){
          float rs=.115;
          float ang=atan(pos.z,pos.x)-time*.95;
          vec2 d=vec2(cos(ang),sin(ang));
          float pr=r/rs;
          float eddy=fbm(vec3(d*pr*.65,pr*1.6+time*.18));
          float fil=noise3(vec3(d*4.5,pr*7.5+eddy*2.2-time*.35));
          float fine=noise3(vec3(d*11.+eddy,pr*17.+fil*1.4));
          float strands=clamp(eddy*.5+fil*.32+fine*.18,0.,1.);
          float edge=smoothstep(1.95,2.85,pr)*(1.-smoothstep(4.5,7.9,pr+(eddy-.5)*1.4));
          float spiral=atan(pos.z,pos.x)-time*1.3-log(max(1.02,pr))*3.2;
          float plunge=smoothstep(1.04,1.35,pr)*(1.-smoothstep(1.95,2.85,pr))*pow(max(0.,1.-abs(sin(spiral*5.+eddy*2.4))),4.8)*smoothstep(.35,.78,fil);
          float vel=dot(normalize(cross(axis,normalize(pos))),eyeDir);
          float doppler=pow(1.+vel*.55/sqrt(max(pr,1.8)),2.3);
          float heat=pow(3.1/max(pr,2.25),1.95)*doppler;
          float temp=clamp(sqrt(heat)*.95+.42*(strands-.5),0.,1.);
          vec3 col=miniPalette(temp)*heat*(.45+pow(strands,1.6)*2.1);
          col+=vec3(1.,.76,.46)*plunge*doppler*1.4;
          float a=clamp((edge*(.22+.78*pow(strands,1.2))+plunge*.55),0.,1.);
          return vec4(col/(1.+.22*col.r),a);
        }
        void main(){
          float uvR=length(uv0);
          if(uvR>1.)discard;
          float rs=.115;
          vec3 eye=vec3(0.,0.,1.25);
          vec3 fwd=normalize(-eye);
          vec3 p=eye;
          vec3 dir=normalize(fwd+vec3(uv0*.82,0.));
          vec3 axis=normalize(vec3(-.16,1.,.18));
          vec3 L=cross(p,dir);
          float h2=dot(L,L);
          float b=length(L);
          float crit=sqrt(27.)*.5*rs;
          vec3 light=vec3(0.);
          float trans=1.;
          float prevH=dot(p,axis);
          bool hit=false;
          for(int i=0;i<44;i++){
            float r=length(p);
            if(r<=rs*1.01){hit=true;break;}
            if(r>1.7&&dot(p,dir)>0.)break;
            if(trans<.025)break;
            float dt=clamp((r-rs*.84)*.18,.009,.13);
            float invR5=1./max(1e-6,r*r*r*r*r);
            vec3 acc=-1.5*rs*h2*p*invR5;
            vec3 pMid=p+dir*(dt*.5);
            vec3 dMid=dir+acc*(dt*.5);
            float rM=length(pMid);
            vec3 accM=-1.5*rs*h2*pMid/max(1e-6,rM*rM*rM*rM*rM);
            vec3 nextP=p+dMid*dt;
            vec3 nextD=dir+accM*dt;
            float currH=dot(nextP,axis);
            if(prevH*currH<=0.){
              float k=abs(prevH)/max(1e-5,abs(prevH-currH));
              vec3 cp=mix(p,nextP,k);
              float cr=length(cp);
              if(cr>rs*1.04&&cr<rs*8.4){
                vec4 s=miniDisk(cp,cr,axis,-normalize(dir));
                light+=s.rgb*(trans*s.a);
                trans*=1.-s.a;
              }
            }
            p=nextP;dir=nextD;prevH=currH;
          }
          // Razor-sharp photon ring aligned 1:1 with the true Schwarzschild shadow boundary!
          float gap=abs(b-crit);
          float ring=exp(-gap/.0028)*1.45+exp(-gap/.012)*.24;
          float halo=exp(-gap/.05)*.11;
          float outerFade=1.-smoothstep(.64,.98,uvR);
          vec3 col=light;
          float shadowAlpha=hit?1.:0.;
          col+=mix(vec3(1.,.94,.82),vec3(.96,.72,.44),clamp(gap*22.,0.,1.))*(ring+halo)*(1.-shadowAlpha*.85);
          float alpha=clamp(max(shadowAlpha,max(1.-trans,ring*.85+halo))*outerFade,0.,1.);
          gl_FragColor=vec4(col*outerFade,alpha);
        }`
    })
    const returnRingMat=new T.MeshBasicMaterial({color:new T.Color(0xffc978).multiplyScalar(1.25)})
    const makeReturnFold=(pos:T.Vector3,size:number,ringRadius:number)=>{
      const g=new T.Group()
      g.position.copy(pos)
      const core=new T.Mesh(new T.PlaneGeometry(size,size),foldMat)
      core.renderOrder=4
      core.frustumCulled=false
      const ring=new T.Mesh(new T.TorusGeometry(ringRadius,Math.max(.04,ringRadius*.022),12,64),returnRingMat)
      ring.rotation.x=Math.PI*.12
      g.add(core,ring)
      return g
    }
    const vFold=makeReturnFold(vesperReturn,7.2,3.0)
    this.beyond.add(vFold)
    const foldGroup=makeReturnFold(returnGate,7.4,3.1)
    const shardGroup=new T.Group()
    shardGroup.position.copy(relicShard)
    const shardMat=new T.MeshStandardMaterial({color:0xb8c2d0,metalness:.72,roughness:.30})
    const shardTrim=new T.MeshStandardMaterial({color:0x424a58,metalness:.82,roughness:.24})
    const shardEdge=new T.MeshBasicMaterial({color:new T.Color(1.65,1.3,.82)})
    const hull=new T.Mesh(new T.CylinderGeometry(.24,.46,1.25,6),shardMat)
    const cap=new T.Mesh(new T.CylinderGeometry(.08,.24,.42,6),shardTrim)
    cap.position.y=.83
    const base=new T.Mesh(new T.CylinderGeometry(.46,.14,.38,6),shardTrim)
    base.position.y=-.81
    const band=new T.Mesh(new T.CylinderGeometry(.41,.41,.09,6),shardEdge)
    band.position.y=-.24
    const collar=new T.Mesh(new T.TorusGeometry(1.22,.034,12,64),shardTrim)
    const accent=new T.Mesh(new T.TorusGeometry(1.48,.015,10,64),shardEdge)
    accent.rotation.x=Math.PI*.35
    shardGroup.add(hull,cap,base,band,collar,accent)
    this.whiteParts=[shardGroup]
    this.whiteGroup.add(foldGroup,shardGroup)
    // Fractal Vault landmarks: shared geodesic mini black hole for the return
    // fold + two brass/opal harmonic lattice nodes framed inside the arches.
    const fFold=makeReturnFold(fractalReturn,6.0,2.5)
    const makeRelic=(pos:T.Vector3,tint:number)=>{
      const g=new T.Group()
      g.position.copy(pos)
      const shellMat=new T.MeshStandardMaterial({color:0xb89a74,metalness:.86,roughness:.22})
      const trimMat=new T.MeshStandardMaterial({color:0x2b313d,metalness:.82,roughness:.28})
      const glowMat=new T.MeshBasicMaterial({color:new T.Color(tint).multiplyScalar(1.35)})
      const core=new T.Mesh(new T.SphereGeometry(.14,24,16),glowMat)
      const cage=new T.Mesh(new T.OctahedronGeometry(.26,0),new T.MeshStandardMaterial({color:0xd9c2a0,metalness:.88,roughness:.20,wireframe:true}))
      const r1=new T.Mesh(new T.TorusGeometry(.44,.014,12,64),shellMat)
      const r2=new T.Mesh(new T.TorusGeometry(.56,.010,12,64),glowMat)
      r2.rotation.x=Math.PI*.38
      const r3=new T.Mesh(new T.TorusGeometry(.68,.012,12,64),trimMat)
      r3.rotation.y=Math.PI*.42
      const pin=new T.Mesh(new T.CylinderGeometry(.009,.009,1.18,12),shellMat)
      g.add(core,cage,r1,r2,r3,pin)
      return g
    }
    const fNodeA=makeRelic(fractalCore,0x5fd0ff)
    const fNodeB=makeRelic(fractalEcho,0xffb45c)
    this.fractalParts=[fNodeA,fNodeB]
    this.fractalGroup.add(fFold,fNodeA,fNodeB)
    // Quasar return fold reuses the shared geodesic mini black hole.
    const qFold=makeReturnFold(quasarReturn,14.0,5.8)
    this.quasarGroup.add(qFold)
    const sFold=makeReturnFold(supernovaReturn,14.0,5.8)
    this.supernovaGroup.add(sFold)
    // Manifold return fold & glowing pearlescent resonator relics (world 8).
    const mFold=makeReturnFold(manifoldReturn,5.6,2.35)
    const makeManifoldOrb=(pos:T.Vector3,hex:number)=>{
      const g=new T.Group();g.position.copy(pos)
      const core=new T.Mesh(new T.SphereGeometry(.20,24,16),new T.MeshBasicMaterial({color:hex}))
      const rA=new T.Mesh(new T.TorusGeometry(.56,.016,10,48),new T.MeshBasicMaterial({color:hex,transparent:true,opacity:.78}))
      const rB=new T.Mesh(new T.TorusGeometry(.78,.010,8,48),new T.MeshBasicMaterial({color:0xdfe8ff,transparent:true,opacity:.52}))
      rB.rotation.x=Math.PI*.42
      g.add(core,rA,rB)
      return g
    }
    const mNodeA=makeManifoldOrb(manifoldNode,0x6ae6dc)
    const mNodeB=makeManifoldOrb(manifoldEcho,0xc5a2ff)
    this.manifoldParts=[mNodeA,mNodeB]
    this.manifoldGroup.add(mFold,mNodeA,mNodeB)
    // Six monumental 3D portals inside the Tesseract hub (world 7).
    const makeTessPortal=(pos:T.Vector3,cInner:number,cOuter:number)=>{
      const g=new T.Group()
      g.position.copy(pos)
      const irisMat=new T.ShaderMaterial({
        transparent:true,depthWrite:false,side:T.DoubleSide,
        uniforms:{uTime:this.now,uA:{value:new T.Color(cInner)},uB:{value:new T.Color(cOuter)}},
        vertexShader:`varying vec2 uv0;
          void main(){
            uv0=uv*2.-1.;
            vec4 mv=modelViewMatrix*vec4(0.,0.,0.,1.);
            mv.xy+=position.xy;
            gl_Position=projectionMatrix*mv;
          }`,
        fragmentShader:`varying vec2 uv0;uniform float uTime;uniform vec3 uA,uB;
          void main(){
            float r=length(uv0);
            if(r>1.)discard;
            float a=atan(uv0.y,uv0.x);
            float swirl=.5+.5*sin(a*6.+r*11.-uTime*2.2);
            float rx=(r-.52)/.09;
            float ring=exp(-rx*rx)*(.55+.75*swirl);
            float core=exp(-r*3.6)*1.45;
            vec3 col=mix(uB,uA,clamp(swirl*.7+core*.5,0.,1.))*(ring*1.45+core);
            float alpha=clamp((ring*.92+core*.78)*(1.-smoothstep(.76,.99,r)),0.,1.);
            gl_FragColor=vec4(col,alpha);
          }`})
      irisMat.forceSinglePass=true
      const iris=new T.Mesh(new T.PlaneGeometry(48.0,48.0),irisMat)
      iris.renderOrder=4
      const ringSet=new T.Group()
      const frameMat=new T.MeshStandardMaterial({color:0x232730,metalness:.88,roughness:.24})
      const trimMat=new T.MeshBasicMaterial({color:new T.Color(cInner).multiplyScalar(1.15)})
      const r1=new T.Mesh(new T.TorusGeometry(20.5,.58,12,72),frameMat)
      const r2=new T.Mesh(new T.TorusGeometry(22.5,.20,10,72),trimMat)
      const r3=new T.Mesh(new T.TorusGeometry(18.0,.16,10,72),trimMat)
      r3.rotation.x=Math.PI*.36
      ringSet.add(r1,r2,r3)
      g.add(iris,ringSet)
      this.tesseractRings.push(ringSet)
      return g
    }
    this.tesseractGroup.add(
      makeTessPortal(tesseractToContinuum,0xffcf88,0x496889),
      makeTessPortal(tesseractToVesper,0x7ee8ff,0x2a66b8),
      makeTessPortal(tesseractToWhite,0xeef6ff,0x7cb8e8),
      makeTessPortal(tesseractToFractal,0xf7c488,0x6e4a2b),
      makeTessPortal(tesseractToQuasar,0xffbd62,0x3a88cc),
      makeTessPortal(tesseractToSupernova,0xff8ca8,0x3298b8),
      makeTessPortal(tesseractToManifold,0x4ce8c4,0x8a4ca8),
      makeReturnFold(tesseractReturn,44.0,18.0)
    )
    this.debris=new Debris(grain)
    this.primary.add(this.debris.group)
    this.disruption=makeDisruption(grain)
    this.primary.add(this.disruption.group)
    this.edge=bendGeometry(this.primary,lens)
    this.occluder.renderOrder=-10
    this.scene.environment=environment;this.scene.environmentIntensity=.21
    this.scene.add(this.primary,this.beyond,this.whiteGroup,this.fractalGroup,this.quasarGroup,this.supernovaGroup,this.manifoldGroup,this.tesseractGroup,this.light,new T.HemisphereLight(0xe4f0ff,0x35384c,.54),this.occluder)
  }
  draw(gpu:T.WebGLRenderer,cam:T.PerspectiveCamera,eye:T.Vector3,world:number,time:number,critical:number,system:Orrery,eventAge=-1){
    const camera=this.camera
    camera.position.copy(eye);camera.quaternion.copy(cam.quaternion)
    camera.aspect=cam.aspect;camera.fov=cam.fov
    camera.near=world===0?.00025:world===4?cam.near*FRACTAL_SHIP_SCALE:world===8?cam.near*MANIFOLD_SHIP_SCALE:(world===5||world===6||world===7)?cam.near:.001
    camera.far=world===4?cam.far*FRACTAL_SHIP_SCALE:world===8?cam.far*MANIFOLD_SHIP_SCALE:(world===5||world===6||world===7)?cam.far:4800
    camera.updateProjectionMatrix()
    camera.updateMatrixWorld()
    if(world===0){
      this.disruption.update(eventAge)
      this.debris.update(camera,time,system)
      this.ringDebris.update(eye,system.bodies[1].p,time)
      this.vulcanSlabs.position.copy(system.bodies[2].p)
      this.vulcanSlabs.rotation.y=time*.024
      this.cometGroup.position.copy(system.bodies[8].p)
      this.cometGroup.children[1].quaternion.setFromUnitVectors(new V(0,1,0),this.cometGroup.position.clone().normalize())
      this.cometGroup.children[0].rotation.set(time*.06,time*.09,time*.04)
      this.stream.rotation.y=system.streamAngle
      this.eos.forEach((m,i)=>{
        m.position.copy(system.bodies[m.userData.bodyIndex].p)
        if(i)m.material.uniforms.sunDir.value.copy(system.bodies[5].p).sub(m.position).normalize()
      })
      this.sable.position.copy(system.bodies[4].p)
      this.sable.material.uniforms.sunDir.value.copy(this.sable.position).negate().normalize()
      this.nereidMoon.position.copy(system.bodies[14].p)
      this.nereidMoon.material.uniforms.sunDir.value.copy(system.bodies[5].p).sub(this.nereidMoon.position).normalize()
      this.relay.position.copy(system.bodies[0].p)
      this.planets.forEach((m,i)=>{
        m.position.copy(system.bodies[i+1].p)
        ;(m.material as T.ShaderMaterial).uniforms.sunDir.value.copy(m.position).normalize().negate()
      })
      // Sync Rayleigh/Mie atmospheric sun vectors with their parent bodies.
      this.atmos[0].material.uniforms.sunDir.value.copy(system.bodies[1].p).normalize().negate()
      this.atmos[1].material.uniforms.sunDir.value.copy(system.bodies[5].p).sub(system.bodies[6].p).normalize()
      this.atmos[2].material.uniforms.sunDir.value.copy(system.bodies[2].p).normalize().negate()
      const ring=this.planets[0].children[1] as T.Mesh<T.BufferGeometry,T.ShaderMaterial>
      ring.material.uniforms.sunDir.value.copy(system.bodies[1].p).normalize().negate()
    }
    this.primary.visible=world===0;this.beyond.visible=world===2;this.whiteGroup.visible=world===3;this.fractalGroup.visible=world===4;this.quasarGroup.visible=world===5;this.supernovaGroup.visible=world===6;this.tesseractGroup.visible=world===7;this.manifoldGroup.visible=world===8
    if(world===7){
      this.tesseractRings.forEach((r,i)=>r.rotation.set(time*(.12+i*.03),time*(.18-i*.04),time*.05))
    }
    if(world===3){
      this.whiteParts[0].rotation.set(time*.09,time*.16,time*.06)
    }
    if(world===4){
      this.fractalParts[0].rotation.set(time*.22,time*.31,time*.08)
      this.fractalParts[1].rotation.set(-time*.18,time*.27,-time*.11)
    }
    if(world===8){
      this.manifoldParts[0].rotation.set(time*.19,time*.28,time*.11)
      this.manifoldParts[1].rotation.set(-time*.15,time*.23,-time*.09)
    }
    this.relay.visible=eye.distanceToSquared(this.relay.position)<940**2
    this.refuge.visible=eye.distanceToSquared(this.refuge.position)<55**2
    this.relay.rotation.z=-.22+time*.018
    this.now.value=time
    if(world===0)this.satellites.forEach((mesh,i)=>{
      const {p,radius}=system.bodies[1]
      const pos=moonPosition(moons[i],time,mesh.position,p)
      this.moonDiscs[i].set(pos.x-p.x,pos.y-p.y,pos.z-p.z,moons[i].r).divideScalar(radius)
      ;(mesh.material as T.ShaderMaterial).uniforms.sunDir.value.copy(pos).normalize().negate()
    })
    this.light.position.copy(eye).negate().normalize()
    this.relay.rotation.y=.27+Math.sin(time*.039)*.15
    this.light.color.setHex(world===0?0xffdca9:world===3?0xfff5e4:world===4?0xffdfba:world===5?0xffdca8:world===6?0xeedfc8:world===8?0x9be9df:0x98cfff)
    // Match the White Hole's apparent optical shadow radius (sqrt(27)/2 * rs = 3.897)
    // so objects behind its glowing horizon are properly occluded instead of showing through.
    const whiteDist=eye.length()
    const whiteOcc=Math.min(whiteDist*.99,1.5*Math.sqrt(27)/2*Math.sqrt(Math.max(.01,1-1.5/Math.max(1.51,whiteDist))))
    this.occluder.scale.setScalar(world===2?.97:world===3?whiteOcc:world===5?Math.min(whiteDist*.99,2.598*Math.sqrt(Math.max(.01,1-1/Math.max(1.01,whiteDist)))):Math.min(whiteDist*.998,Math.sin(critical)*whiteDist))
    this.occluder.visible=world===2||world===3||world===5
    this.edge.value=critical
    gpu.render(this.scene,camera)
  }
}
