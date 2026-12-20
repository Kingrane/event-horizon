import * as T from 'three'
import noise from './noise.glsl?raw'
import metal from './metal.glsl?raw'
import junctions from './junctions.glsl?raw'
import foliation from './foliation.glsl?raw'
import sweep from './sweep.glsl?raw'
import { buildSweep,History } from './sweep.ts'
import { exit, whiteExit, fractalExit, quasarExit, binaryExit, WHITE_W, FRACTAL_W } from './system.ts'
import type { Flight } from './flight.ts'

export class Continuum {
  scene=new T.Scene()
  camera=new T.PerspectiveCamera(49,1,1.35,98)
  private history=new History()
  private slice={value:0}
  private weave={value:1}
  private clock={value:0}
  private gate=new T.Group()
  private whiteGate=new T.Group()
  private whiteRings:T.Mesh[]=[]
  private fractalGate=new T.Group()
  private fractalRings:T.Mesh[]=[]
  private quasarGate=new T.Group()
  private quasarRings:T.Mesh[]=[]
  private binaryGate=new T.Group()
  private binaryRings:T.Mesh[]=[]
  private aperture={value:1}
  private whiteOpen={value:0}
  private fractalOpen={value:0}
  private strands:T.Mesh
  constructor(grain:T.Texture,ship:T.Group,station:T.Group,archive:T.Texture){
    const latticeFrame=new T.Matrix3().setFromMatrix4(
      new T.Matrix4().makeRotationFromEuler(new T.Euler(-.13,.24,.14)))
    const uniforms={gates:{value:[exit,whiteExit,fractalExit,quasarExit,binaryExit]},latticeFrame:{value:latticeFrame},aperture:this.aperture,whiteOpen:this.whiteOpen,fractalOpen:this.fractalOpen,archive:{value:archive},grain:{value:grain},slice:this.slice,weave:this.weave,
      elapsed:this.clock,historyMap:{value:this.history.texture}}
    const metalShader=new T.ShaderMaterial({vertexShader:sweep,fragmentShader:noise+metal,uniforms})
    const strands=this.strands=new T.Mesh(buildSweep(ship,station),metalShader)
    strands.frustumCulled=false
    const ring=new T.PlaneGeometry(1,1,80,1)
    const leaves=new T.InstancedBufferGeometry()
    leaves.setIndex(ring.index)
    leaves.setAttribute('position',ring.attributes.position)
    leaves.setAttribute('uv',ring.attributes.uv)
    leaves.instanceCount=3*128
    const archiveShells=new T.Mesh(leaves,new T.ShaderMaterial({
      vertexShader:foliation,fragmentShader:noise+metal,uniforms,side:T.DoubleSide
    }))
    archiveShells.frustumCulled=false
    this.scene.add(archiveShells)
    const plate=new T.BoxGeometry()
    const runs=new T.InstancedBufferGeometry()
    runs.setIndex(plate.index)
    runs.setAttribute('position',plate.attributes.position)
    runs.setAttribute('normal',plate.attributes.normal)
    runs.instanceCount=6**3*3*11
    const lattice=new T.Mesh(runs,new T.ShaderMaterial({
      vertexShader:junctions,fragmentShader:noise+metal,uniforms
    }))
    lattice.frustumCulled=false
    this.scene.add(lattice)
    this.scene.add(strands,this.gate,this.whiteGate,this.fractalGate,this.quasarGate,this.binaryGate)
    this.gate.position.copy(exit)
    this.whiteGate.position.copy(whiteExit)
    this.fractalGate.position.copy(fractalExit)
    this.quasarGate.position.copy(quasarExit)
    this.binaryGate.position.copy(binaryExit)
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
    const filmGeometry=new T.PlaneGeometry(1,1,1,6)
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
          // Separate the exposure into two swept fans. The gap down the
          // middle lets the pilot see the deeper crossing and fly between.
          float side=strip<120.?-1.:1.;
          float v=abs(x-.5)*2.;
          float depth=1.-v;
          float fold=sin(v*3.14159);
          vec3 pos=vec3(side*(2.35+v*3.8),(y-.5)*3.1,-5.-depth*10.);
          pos.y+=side*(.8+1.3*slice)+fold*state.z;
          pos.z+=state.z*1.6+.095*sin(strip*8.);
          pos.xy+=state.xy+vec2(.45*slice, .1+.22*state.w);
          pos.x+=side*(y-.5)*fold*(.8+slice);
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
          gl_FragColor=vec4(col*(.73+.16*glint)+vec3(.11,.076,.044)*edge,coverage*(.30+.24*edge)*weave);
        }`
    }),240)
    exposure.frustumCulled=false
    exposure.material.forceSinglePass=true
    this.scene.add(exposure)
    this.gate.add(new T.Mesh(new T.SphereGeometry(1.55,48,30),film))
    // White Hole inverse aperture: multi-layered caustic iris with outward light shafts
    // that stays dormant as a cool sapphire knot until W <= WHITE_W.
    const whiteIrisMat=new T.ShaderMaterial({
      uniforms,transparent:true,depthWrite:false,side:T.DoubleSide,
      vertexShader:`varying vec2 uv0;
        void main(){
          uv0=uv*2.-1.;
          vec4 mv=modelViewMatrix*vec4(0.,0.,0.,1.);
          mv.xy+=position.xy;
          gl_Position=projectionMatrix*mv;
        }`,
      fragmentShader:noise+`varying vec2 uv0; uniform float elapsed,slice,aperture,whiteOpen;
        void main(){
          float r=length(uv0);
          if(r>1.)discard;
          float ang=atan(uv0.y,uv0.x);
          float spin=ang-elapsed*mix(.25,.95,whiteOpen)-log(max(.08,r))*mix(1.2,2.8,whiteOpen);
          vec2 sd=vec2(cos(spin),sin(spin));
          float n1=fbm(vec3(sd*3.5,r*5.2-elapsed*.55+slice));
          float n2=noise3(vec3(sd*9.+n1*1.4,r*11.-elapsed*1.1));
          // Radial light filaments erupting outward when open.
          float rays=pow(max(0.,sin(ang*9.+n1*3.4-elapsed*.65)),4.);
          float rs=mix(.19,.30,whiteOpen);
          // Swirling inner core (deep cobalt-sapphire when closed, blazing opal-ice when open).
          float coreMask=1.-smoothstep(rs*.78,rs*1.04,r);
          float vein=pow(max(0.,1.-abs(sin(n1*7.+n2*4.-elapsed*.7))),4.2);
          vec3 coreClosed=mix(vec3(.04,.09,.19),vec3(.24,.46,.78),n1*.7+vein*.4);
          vec3 coreOpen=mix(vec3(.12,.38,.78),vec3(.92,.98,1.),n1*.55+vein*.65);
          vec3 core=mix(coreClosed,coreOpen,whiteOpen)*(0.65+0.75*n2);
          // Sharp Einstein / iris caustic ring + warm champagne outer accent.
          float ring=exp(-pow((r-rs)/.016,2.))*mix(.9,2.35,whiteOpen);
          float ring2=exp(-pow((r-(rs+.14+.025*sin(ang*4.-elapsed*.8)))/.034,2.))*mix(.18,.78,whiteOpen)*(0.5+0.7*n1);
          // Spiral outflow plumes peeling away from the iris.
          float plumeEnv=smoothstep(rs*.92,rs*1.18,r)*(1.-smoothstep(.48,.96,r));
          float plumes=plumeEnv*pow(max(0.,1.-abs(sin(spin*5.+n1*2.5))),3.2)*(.4+.8*n2);
          float corona=exp(-max(0.,r-rs)*mix(7.5,4.2,whiteOpen))*mix(.22,.62,whiteOpen)*(0.65+0.45*rays);
          float outerFade=1.-smoothstep(.74,.99,r);
          vec3 cTint=mix(vec3(.45,.72,1.),vec3(1.,.90,.72),clamp(ring2*.8+plumes*.45,0.,1.));
          vec3 col=core*coreMask;
          col+=cTint*(ring+ring2+plumes*mix(.32,1.15,whiteOpen)+corona);
          col+=vec3(.78,.92,1.)*rays*plumeEnv*whiteOpen*.55;
          float alpha=clamp(max(coreMask*.92,max(ring*.95,max(ring2*.7,plumes*.75+corona)))*outerFade*aperture,0.,1.);
          gl_FragColor=vec4(col,alpha);
        }`})
    const wCore=new T.Mesh(new T.PlaneGeometry(5.8,5.8),whiteIrisMat)
    wCore.renderOrder=5
    const ringMatA=new T.ShaderMaterial({
      uniforms,transparent:true,depthWrite:false,side:T.DoubleSide,
      vertexShader:`varying vec2 uv0;void main(){uv0=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
      fragmentShader:`varying vec2 uv0;uniform float elapsed,aperture,whiteOpen;
        void main(){
          float pulse=.45+.55*sin(uv0.x*6.28318*6.-elapsed*2.4);
          vec3 col=mix(vec3(.65,.82,1.),vec3(1.,.92,.76),pulse*.5+whiteOpen*.3);
          float a=mix(.14,.72,whiteOpen)*(.38+.62*pulse)*aperture;
          gl_FragColor=vec4(col*(1.+whiteOpen*.9),a);
        }`})
    const ringMatB=new T.ShaderMaterial({
      uniforms,transparent:true,depthWrite:false,side:T.DoubleSide,
      vertexShader:`varying vec2 uv0;void main(){uv0=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
      fragmentShader:`varying vec2 uv0;uniform float elapsed,aperture,whiteOpen;
        void main(){
          float pulse=.45+.55*sin(uv0.x*6.28318*9.+elapsed*1.8);
          vec3 col=mix(vec3(.38,.66,1.),vec3(.88,.96,1.),pulse);
          float a=mix(.10,.55,whiteOpen)*(.25+.75*pulse)*aperture;
          gl_FragColor=vec4(col*(.8+whiteOpen*.85),a);
        }`})
    const ringA=new T.Mesh(new T.TorusGeometry(1.92,.024,10,84),ringMatA)
    const ringB=new T.Mesh(new T.TorusGeometry(2.34,.016,10,84),ringMatB)
    ringB.rotation.x=Math.PI*.36
    this.whiteRings=[ringA,ringB]
    this.whiteGate.add(wCore,ringA,ringB)
    // Fractal Vault aperture: live miniature raymarch peering directly into
    // David Hoskins' cathedral, blooming open as W rises toward +0.50.
    const fractalIrisMat=new T.ShaderMaterial({
      uniforms,transparent:true,depthWrite:false,side:T.DoubleSide,
      vertexShader:`varying vec2 uv0;
        void main(){
          uv0=uv*2.-1.;
          vec4 mv=modelViewMatrix*vec4(0.,0.,0.,1.);
          mv.xy+=position.xy;
          gl_Position=projectionMatrix*mv;
        }`,
      fragmentShader:noise+`varying vec2 uv0; uniform float elapsed,aperture,fractalOpen;
        float fMap(vec3 p){
          p=p.xzy;
          float sc=1.;
          vec3 cs=vec3(1.,1.,1.3);
          for(int i=0;i<8;i++){
            p=2.*clamp(p,-cs,cs)-p;
            float r2=dot(p,p);
            float k=max(2./max(1e-5,r2),.027);
            p*=k; sc*=k;
          }
          float l=length(p.xy);
          float rxy=max(l-4.,-l*p.z*.25);
          return rxy/abs(sc);
        }
        void main(){
          float r=length(uv0);
          if(r>1.)discard;
          float rs=mix(.30,.46,fractalOpen);
          float edgeFade=1.-smoothstep(rs*.9,rs*1.12,r);
          vec3 ro=vec3(1.,-1.3,1.-elapsed*.24);
          vec3 rd=normalize(vec3(uv0*1.45,-1.));
          float ca=cos(elapsed*.16),sa=sin(elapsed*.16);
          rd.xz=mat2(ca,sa,-sa,ca)*rd.xz;
          float t=.04;
          bool hit=false;
          vec3 p=ro;
          if(edgeFade>0.)for(int i=0;i<36;i++){
            p=ro+rd*t;
            float d=fMap(p);
            if(d<.006){hit=true;break;}
            t+=d*.95;
            if(t>7.5)break;
          }
          vec3 inside=vec3(.02,.03,.055);
          if(hit){
            float f=clamp(1.-t/7.5,0.,1.);
            float n=noise3(p*3.5);
            vec3 stone=mix(vec3(.12,.09,.07),vec3(.88,.66,.38),f*f*.85+n*.3);
            inside=mix(vec3(.06,.16,.28),stone,smoothstep(.1,.75,f));
            inside+=vec3(.32,.78,1.)*pow(max(0.,1.-abs(n-.5)*6.),4.)*f*.6;
          }
          float rim=exp(-pow((r-rs)/.022,2.))*mix(.85,2.2,fractalOpen);
          float outer=exp(-pow((r-(rs+.14))/.045,2.))*mix(.18,.65,fractalOpen);
          float halo=exp(-max(0.,r-rs)*6.)*mix(.15,.48,fractalOpen);
          vec3 ringCol=mix(vec3(.88,.62,.28),vec3(.42,.82,1.),.25+.25*sin(atan(uv0.y,uv0.x)*6.-elapsed*1.4));
          vec3 col=inside*edgeFade*mix(.42,1.25,fractalOpen)+ringCol*(rim+outer+halo);
          float alpha=clamp(max(edgeFade*.95,max(rim*.92,outer*.7+halo))*(1.-smoothstep(.76,.99,r))*aperture,0.,1.);
          gl_FragColor=vec4(col,alpha);
        }`})
    const fCore=new T.Mesh(new T.PlaneGeometry(5.6,5.6),fractalIrisMat)
    fCore.renderOrder=5
    const fRingMat=new T.ShaderMaterial({
      uniforms,transparent:true,depthWrite:false,side:T.DoubleSide,
      vertexShader:`varying vec2 uv0;void main(){uv0=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
      fragmentShader:`varying vec2 uv0;uniform float elapsed,aperture,fractalOpen;
        void main(){
          float pulse=.48+.52*sin(uv0.x*6.28318*8.+elapsed*2.0);
          vec3 col=mix(vec3(.92,.64,.28),vec3(1.,.92,.72),pulse*.5+fractalOpen*.35);
          float a=mix(.16,.78,fractalOpen)*(.35+.65*pulse)*aperture;
          gl_FragColor=vec4(col*(.9+fractalOpen*.85),a);
        }`})
    const fRingA=new T.Mesh(new T.TorusGeometry(1.96,.024,10,6),fRingMat)
    const fRingB=new T.Mesh(new T.TorusGeometry(2.38,.018,10,8),fRingMat)
    fRingB.rotation.x=Math.PI*.32
    this.fractalRings=[fRingA,fRingB]
    this.fractalGate.add(fCore,fRingA,fRingB)
    // Quasar aperture: ultra-cheap analytic miniature quasar iris (blazing white-gold
    // disc + twin piercing cyan-turquoise micro-jets, zero raymarching cost in Continuum).
    const quasarIrisMat=new T.ShaderMaterial({
      uniforms,transparent:true,depthWrite:false,side:T.DoubleSide,
      vertexShader:`varying vec2 uv0;
        void main(){
          uv0=uv*2.-1.;
          vec4 mv=modelViewMatrix*vec4(0.,0.,0.,1.);
          mv.xy+=position.xy;
          gl_Position=projectionMatrix*mv;
        }`,
      fragmentShader:noise+`varying vec2 uv0; uniform float elapsed,aperture;
        void main(){
          float r=length(uv0);
          if(r>1.)discard;
          mat2 rot=mat2(.98,-.18,.18,.98);
          vec2 p=rot*uv0;
          float shadow=1.-smoothstep(.045,.072,length(p));
          float swirl=noise3(vec3(p*vec2(5.,18.),elapsed*.7));
          float disc=exp(-pow((abs(p.y)/.075),1.5))*exp(-abs(p.x)*2.4)*smoothstep(.05,.14,length(p));
          disc*=(.55+.95*swirl);
          float ring=exp(-pow((length(p)-.078)/.018,2.))*1.8;
          float jWidth=.022+.12*abs(p.y);
          float jet=exp(-pow(p.x/jWidth,2.))*smoothstep(.06,.16,abs(p.y))*(1.-smoothstep(.55,.98,abs(p.y)));
          float jStreak=.6+.6*sin(abs(p.y)*34.-elapsed*5.5+swirl*3.);
          float aura=exp(-r*3.8)*.36;
          vec3 col=mix(vec3(.88,.48,.16),vec3(1.,.94,.82),clamp(ring*.8+disc*.5,0.,1.))*(disc*1.55+ring+aura);
          col+=mix(vec3(.12,.62,.88),vec3(.78,.96,1.),exp(-abs(p.x)/(.014+.04*abs(p.y))))*jet*jStreak*1.55;
          col*=1.-shadow*.96;
          float fade=1.-smoothstep(.76,.99,r);
          float a=clamp(max(shadow*.95,max(disc*.95,max(ring,jet*.85+aura)))*fade*aperture,0.,1.);
          gl_FragColor=vec4(col*fade,a);
        }`})
    const qCore=new T.Mesh(new T.PlaneGeometry(5.2,5.2),quasarIrisMat)
    qCore.renderOrder=5
    const qRingMat=new T.ShaderMaterial({
      uniforms,transparent:true,depthWrite:false,side:T.DoubleSide,
      vertexShader:`varying vec2 uv0;void main(){uv0=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
      fragmentShader:`varying vec2 uv0;uniform float elapsed,aperture;
        void main(){
          float pulse=.45+.55*sin(uv0.x*6.28318*7.-elapsed*2.6);
          vec3 col=mix(vec3(.24,.78,.96),vec3(1.,.82,.52),pulse);
          gl_FragColor=vec4(col*1.25,(.28+.44*pulse)*aperture);
        }`})
    const qRingA=new T.Mesh(new T.TorusGeometry(1.72,.020,10,72),qRingMat)
    const qRingB=new T.Mesh(new T.TorusGeometry(2.14,.014,10,72),qRingMat)
    qRingB.rotation.x=Math.PI*.38
    this.quasarRings=[qRingA,qRingB]
    this.quasarGate.add(qCore,qRingA,qRingB)
    // Billboard planes have one facing sheet, unlike the spherical aperture.
    // Binary aperture: ultra-cheap analytic orbiting twin-shadow iris (pearl/silver/gold).
    const binaryIrisMat=new T.ShaderMaterial({
      uniforms,transparent:true,depthWrite:false,side:T.DoubleSide,
      vertexShader:`varying vec2 uv0;
        void main(){
          uv0=uv*2.-1.;
          vec4 mv=modelViewMatrix*vec4(0.,0.,0.,1.);
          mv.xy+=position.xy;
          gl_Position=projectionMatrix*mv;
        }`,
      fragmentShader:`varying vec2 uv0; uniform float elapsed,aperture;
        void main(){
          float r=length(uv0);
          if(r>1.)discard;
          float a=elapsed*.9;
          vec2 c1=vec2(cos(a),sin(a)*.45)*.16;
          vec2 c2=-c1*1.35;
          float d1=length(uv0-c1), d2=length(uv0-c2);
          float s1=1.-smoothstep(.065,.085,d1), s2=1.-smoothstep(.045,.062,d2);
          float pr1=exp(-abs(d1-.085)/.014)*1.6, pr2=exp(-abs(d2-.062)/.012)*1.4;
          float ring=exp(-pow((r-.42)/.028,2.))*.85;
          float bridge=exp(-pow(abs(uv0.y-sin(uv0.x*9.-a)*.04)/.028,2.))*exp(-r*4.2)*.8;
          vec3 col=vec3(.96,.90,.80)*(pr1+bridge)+vec3(.86,.92,1.08)*pr2+vec3(.78,.64,.46)*ring;
          float alpha=clamp(max(max(s1,s2),max(pr1+pr2,ring+bridge*.8))*(1.-smoothstep(.74,.99,r))*aperture,0.,1.);
          gl_FragColor=vec4(col*(1.-max(s1,s2)*.95),alpha);
        }`})
    const bCore=new T.Mesh(new T.PlaneGeometry(5.0,5.0),binaryIrisMat)
    bCore.renderOrder=5
    const bRingMat=new T.ShaderMaterial({
      uniforms,transparent:true,depthWrite:false,side:T.DoubleSide,
      vertexShader:`varying vec2 uv0;void main(){uv0=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
      fragmentShader:`varying vec2 uv0;uniform float elapsed,aperture;
        void main(){
          float pulse=.45+.55*sin(uv0.x*6.28318*6.+elapsed*2.1);
          vec3 col=mix(vec3(.84,.72,.56),vec3(.92,.95,1.05),pulse);
          gl_FragColor=vec4(col*1.15,(.28+.40*pulse)*aperture);
        }`})
    const bRingA=new T.Mesh(new T.TorusGeometry(1.74,.020,10,72),bRingMat)
    const bRingB=new T.Mesh(new T.TorusGeometry(2.12,.014,10,72),bRingMat)
    bRingB.rotation.x=Math.PI*.42
    this.binaryRings=[bRingA,bRingB]
    this.binaryGate.add(bCore,bRingA,bRingB)
    for(const core of [wCore,fCore,qCore,bCore])core.material.forceSinglePass=true
  }
  draw(gpu:T.WebGLRenderer,cam:T.PerspectiveCamera,eye:T.Vector3,f:Flight,time:number,reduced:boolean,unfold=1){
    this.history.capture(f)
    this.camera.position.copy(eye);this.camera.quaternion.copy(cam.quaternion)
    this.camera.aspect=cam.aspect;this.camera.fov=cam.fov;this.camera.updateProjectionMatrix()
    this.clock.value=time*(reduced?.22:1)
    this.slice.value=f.w
    this.weave.value=unfold
    this.aperture.value=T.MathUtils.smoothstep(unfold,.65,1.)
    const open=1-T.MathUtils.smoothstep(f.w,WHITE_W,-.06)
    const fOpen=T.MathUtils.smoothstep(f.w,.06,FRACTAL_W)
    this.whiteOpen.value=open
    this.fractalOpen.value=fOpen
    this.gate.visible=this.aperture.value>.001
    this.whiteGate.visible=this.aperture.value>.001
    this.fractalGate.visible=this.aperture.value>.001
    this.quasarGate.visible=this.aperture.value>.001
    this.binaryGate.visible=this.aperture.value>.001
    const s=T.MathUtils.lerp(.72,1.18,open)
    this.whiteGate.scale.setScalar(s)
    this.fractalGate.scale.setScalar(T.MathUtils.lerp(.72,1.18,fOpen))
    this.whiteRings[0].rotation.set(time*.22,time*.31,0)
    this.whiteRings[1].rotation.set(-time*.17+Math.PI*.36,time*.19,time*.14)
    this.fractalRings[0].rotation.set(-time*.18,time*.24,time*.08)
    this.fractalRings[1].rotation.set(time*.15+Math.PI*.32,-time*.21,0)
    this.quasarRings[0].rotation.set(time*.26,-time*.22,time*.10)
    this.quasarRings[1].rotation.set(-time*.20+Math.PI*.38,time*.29,0)
    this.binaryRings[0].rotation.set(-time*.24,time*.32,0)
    this.binaryRings[1].rotation.set(time*.19+Math.PI*.42,-time*.26,time*.12)
    this.strands.rotation.set(.044,-.086,.027)
    gpu.render(this.scene,this.camera)
  }
  dispose(){
    this.history.texture.dispose()
    this.scene.traverse(o=>{
      if(o instanceof T.Mesh){
        o.geometry.dispose()
        o.material.dispose()
        if(o instanceof T.InstancedMesh)o.dispose()
      }
    })
  }
}
