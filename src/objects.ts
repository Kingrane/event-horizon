import * as T from 'three'
import noise from './noise.glsl?raw'
import planet from './planet.glsl?raw'
import { bendGeometry } from './projection.ts'
import type { Lens } from './lens.ts'
import { Debris } from './debris.ts'
import { sites, giant, station, ember, ice, returnGate, relicShard, moonPosition, moons,type Orrery } from './system.ts'
const V=T.Vector3
const vertexShader=`
varying vec3 localP;
void main(){
  localP=position;
  gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
}`
const rings=`
varying vec3 localP;
uniform vec3 sunDir;
void main(){
  float r=length(localP);
  float bands=noise3(vec3(r*34.,2.,3.))*.4+noise3(vec3(r*93.,1.,1.))*.26+noise3(vec3(r*280.,3.,5.))*.34;
  float a=smoothstep(.15,.55,bands)*smoothstep(1.22,1.57,r)*(1.-smoothstep(1.91,2.25,r));
  a*=smoothstep(.018,.022,abs(r-1.84))*smoothstep(.003,.008,abs(r-1.99));
  vec3 c=mix(vec3(.18,.16,.145),vec3(.85,.706,.48),bands);
  float facing=dot(localP,sunDir);
  if(facing<0.)c*=.09+.91*smoothstep(.96,1.03,length(localP-facing*sunDir));
  if(a<.012)discard;
  gl_FragColor=vec4(c*.62,.81*a);
}`
const axis=new V(-.25,1,-.32).normalize()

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
  private beyond=new T.Group()
  private whiteGroup=new T.Group()
  private whiteParts:T.Object3D[]=[]
  private debris:Debris
  private planets:T.Mesh[]=[]
  private stream:T.LineSegments
  private sable:T.Mesh<T.SphereGeometry,T.ShaderMaterial>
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
      const m=new T.ShaderMaterial({vertexShader,fragmentShader:'uniform mat4 modelMatrix;\n'+noise+planet,
        uniforms:{grain:{value:grain},kind:{value:kind},time:this.now,axis:{value:axis},sunDir:{value:sunDir}}})
      const g=new T.SphereGeometry(1,kind===2?40:112,kind===2?28:72)
      const mesh=new T.Mesh(g,m)
      mesh.position.copy(p);mesh.scale.setScalar(r)
      return mesh
    }
    const gas=surface(giant,sites[0][1].radius,0)
    const ring=new T.Mesh(new T.RingGeometry(1.22,2.27,224).rotateX(-Math.PI/2)
      .applyQuaternion(new T.Quaternion().setFromUnitVectors(new V(0,1,0),axis)),
      new T.ShaderMaterial({vertexShader,fragmentShader:noise+rings,transparent:true,side:T.DoubleSide,
        depthWrite:true,uniforms:{grain:{value:grain},sunDir:{value:giant.clone().negate().normalize()}}}))
    gas.add(ring)
    this.satellites=moons.map(m=>surface(giant,m.r,2))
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
    this.primary.add(gas,this.sable,cracked,stream,this.relay,...this.satellites)
    this.beyond.add(surface(ice,2.23,3),this.refuge)
    // White Hole landmarks: miniature raytraced black-hole return fold and relic shard.
    const foldGroup=new T.Group()
    foldGroup.position.copy(returnGate)
    const foldMat=new T.ShaderMaterial({
      uniforms:{time:this.now},transparent:true,depthWrite:false,side:T.DoubleSide,
      vertexShader:`varying vec2 uv0;
        void main(){
          uv0=uv*2.-1.;
          // Camera-facing billboard so the lensed mini black hole works from every angle.
          vec4 mv=modelViewMatrix*vec4(0.,0.,0.,1.);
          mv.xy+=position.xy;
          gl_Position=projectionMatrix*mv;
        }`,
      fragmentShader:noise+`varying vec2 uv0;uniform float time;
        void main(){
          float r=length(uv0);
          if(r>1.)discard;
          // Slight tilt matching Event Horizon's primary disk silhouette.
          vec2 p=mat2(.985,.174,-.174,.985)*uv0;
          float ang=atan(p.y,p.x);
          float rs=.26;
          // Main warped disk plane crossing (tilted ellipse)
          vec2 dUv=vec2(p.x,p.y*3.9);
          float dr=length(dUv);
          float dAng=atan(dUv.y,dUv.x);
          float swirl=dAng-time*.95-log(max(.08,dr))*3.6;
          float n1=fbm(vec3(cos(swirl)*3.2,sin(swirl)*3.2,dr*9.-time*.5));
          float n2=noise3(vec3(cos(swirl)*8.,sin(swirl)*8.,dr*20.+n1*2.));
          float fil=pow(max(0.,1.-abs(sin(swirl*5.+n1*2.8))),2.6);
          float diskEnv=smoothstep(rs*.96,rs*1.32,dr)*(1.-smoothstep(.48,.96,dr));
          float disk=diskEnv*(.38+.62*fil)*(.55+.65*n1+.35*n2);
          // Doppler asymmetry: left side bright champagne, right side deep amber-bronze.
          float doppler=mix(.55,1.55,smoothstep(-.55,.55,-p.x));
          // Secondary gravitationally lensed upper & lower arches hugging the shadow!
          float archR=abs(r-rs*1.12-.022*sin(ang*3.+time*.6));
          float archBand=exp(-pow(archR/.068,2.))*smoothstep(.04,.45,abs(p.y));
          float archFil=fbm(vec3(cos(ang)*5.,sin(ang)*5.,r*18.-time*.8));
          float arch=archBand*(.55+.85*archFil)*mix(.65,1.3,smoothstep(-.4,.4,-p.x));
          // Razor-sharp photon ring right around the dark shadow core.
          float ring=exp(-pow((r-rs)/.014,2.))*2.2+exp(-pow((r-rs)/.048,2.))*.65;
          // Crisp dark event horizon shadow (occludes the far half of the disk, NOT the front!)
          float frontDisk=disk*smoothstep(-.04,.06,-p.y);
          float backDisk=disk*(1.-smoothstep(-.04,.06,-p.y));
          float shadow=1.-smoothstep(rs-.015,rs+.012,r);
          float outerFade=1.-smoothstep(.76,.99,r);
          // Subtle warm-bronze gravitational lensing halo.
          float halo=exp(-max(0.,r-rs)*6.5)*.22*outerFade;
          vec3 hotCol=mix(vec3(.65,.28,.09),vec3(1.,.86,.62),clamp(fil*.7+n2*.35,0.,1.));
          vec3 coreCol=mix(vec3(.88,.54,.24),vec3(1.,.95,.84),clamp(ring*.45+arch*.4,0.,1.));
          vec3 col=vec3(.004,.003,.002)*shadow;
          col+=hotCol*backDisk*doppler*(1.-shadow)*1.35;
          col+=coreCol*(arch*1.15+ring+halo)*(1.-shadow*.92);
          col+=hotCol*frontDisk*doppler*1.45;
          float alpha=clamp(max(shadow*.98,max(disk*1.25,max(arch*1.1,ring*.9+halo)))*outerFade,0.,1.);
          gl_FragColor=vec4(col,alpha);
        }`
    })
    const foldCore=new T.Mesh(new T.PlaneGeometry(5.6,5.6),foldMat)
    foldCore.renderOrder=4
    foldGroup.add(foldCore)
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
    this.debris=new Debris(grain)
    this.primary.add(this.debris.group)
    this.edge=bendGeometry(this.primary,lens)
    this.occluder.renderOrder=-10
    this.scene.environment=environment;this.scene.environmentIntensity=.21
    this.scene.add(this.primary,this.beyond,this.whiteGroup,this.light,new T.HemisphereLight(0xe4f0ff,0x35384c,.54),this.occluder)
  }
  draw(gpu:T.WebGLRenderer,cam:T.PerspectiveCamera,eye:T.Vector3,world:number,time:number,critical:number,system:Orrery){
    const camera=this.camera
    camera.position.copy(eye);camera.quaternion.copy(cam.quaternion)
    camera.aspect=cam.aspect;camera.fov=cam.fov;camera.updateProjectionMatrix()
    camera.updateMatrixWorld()
    if(world===0){
      this.debris.update(camera,time,system)
      this.stream.rotation.y=system.streamAngle
      this.sable.position.copy(system.bodies[4].p)
      this.sable.material.uniforms.sunDir.value.copy(this.sable.position).negate().normalize()
      this.relay.position.copy(system.bodies[0].p)
      this.planets.forEach((m,i)=>{
        m.position.copy(system.bodies[i+1].p)
        ;(m.material as T.ShaderMaterial).uniforms.sunDir.value.copy(m.position).normalize().negate()
      })
      const ring=this.planets[0].children[0] as T.Mesh<T.BufferGeometry,T.ShaderMaterial>
      ring.material.uniforms.sunDir.value.copy(system.bodies[1].p).normalize().negate()
    }
    this.primary.visible=world===0;this.beyond.visible=world===2;this.whiteGroup.visible=world===3
    if(world===3){
      this.whiteParts[0].rotation.set(time*.09,time*.16,time*.06)
    }
    this.relay.visible=eye.distanceToSquared(this.relay.position)<940**2
    this.refuge.visible=eye.distanceToSquared(this.refuge.position)<55**2
    this.relay.rotation.z=-.22+time*.018
    this.now.value=time
    this.satellites.forEach((mesh,i)=>moonPosition(moons[i],time,mesh.position,system.bodies[1].p))
    this.light.position.copy(eye).negate().normalize()
    this.relay.rotation.y=.27+Math.sin(time*.039)*.15
    this.light.color.setHex(world===0?0xffdca9:world===3?0xfff5e4:0x98cfff)
    this.occluder.scale.setScalar(world===2?.97:world===3?1.5:Math.min(eye.length()*.998,Math.sin(critical)*eye.length()))
    this.occluder.visible=world===2||world===3
    this.edge.value=critical
    gpu.render(this.scene,camera)
  }
}
