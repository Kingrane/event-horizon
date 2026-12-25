import * as T from 'three'
import noise from './noise.glsl?raw'
import metal from './metal.glsl?raw'
import sweep from './sweep.glsl?raw'
import { buildSweep,History } from './sweep.ts'
import { exit, whiteExit, fractalExit, quasarExit, supernovaExit, manifoldExit, tesseractExit, WHITE_W, FRACTAL_W } from './system.ts'
import type { Flight } from './flight.ts'

export class Continuum {
  scene=new T.Scene()
  camera=new T.PerspectiveCamera(49,1,.115,98)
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
  private tessGate=new T.Group()
  private supernovaGate=new T.Group()
  private supernovaRings:T.Mesh[]=[]
  private manifoldGate=new T.Group()
  private manifoldRings:T.Mesh[]=[]
  private aperture={value:1}
  private whiteOpen={value:0}
  private fractalOpen={value:0}
  private strands:T.Mesh
  constructor(grain:T.Texture,ship:T.Group,station:T.Group,archive:T.Texture){
    const latticeFrame=new T.Matrix3().setFromMatrix4(
      new T.Matrix4().makeRotationFromEuler(new T.Euler(-.13,.24,.14)))
    const uniforms={gates:{value:[exit,whiteExit,fractalExit,quasarExit,supernovaExit,tesseractExit]},latticeFrame:{value:latticeFrame},aperture:this.aperture,whiteOpen:this.whiteOpen,fractalOpen:this.fractalOpen,archive:{value:archive},grain:{value:grain},slice:this.slice,weave:this.weave,
      elapsed:this.clock,historyMap:{value:this.history.texture}}
    const metalShader=new T.ShaderMaterial({vertexShader:sweep,fragmentShader:noise+metal,uniforms})
    const strands=this.strands=new T.Mesh(buildSweep(ship,station),metalShader)
    strands.frustumCulled=false
    // Clean Continuum: keep ONLY the return fold (black hole back to Tesseract).
    // All dimension portals live inside the Tesseract hub (world 7).
    this.scene.add(strands,this.tessGate)
    this.tessGate.position.copy(tesseractExit)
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
    // Supernova aperture: expanding crimson/cyan/gold nebula iris with bright remnant star.
    const supernovaIrisMat=new T.ShaderMaterial({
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
          float a=atan(uv0.y,uv0.x);
          float fil=.5+.5*sin(a*7.+elapsed*1.1+sin(r*14.-elapsed*1.6));
          float rx=(r-.46)/.09;
          float shell=exp(-rx*rx)*(.45+.75*fil);
          float ox=(r-.24)/.06;
          float cavity=exp(-ox*ox)*.65;
          float star=exp(-r*11.)*2.2;
          vec3 col=mix(vec3(1.02,.24,.38),vec3(1.08,.72,.28),fil)*shell+vec3(.18,.82,1.02)*cavity+vec3(1.1,1.15,1.35)*star;
          float alpha=clamp((shell*.9+cavity*.65+star*.8)*(1.-smoothstep(.76,.99,r))*aperture,0.,1.);
          gl_FragColor=vec4(col,alpha);
        }`})
    const sCore=new T.Mesh(new T.PlaneGeometry(5.2,5.2),supernovaIrisMat)
    sCore.renderOrder=5
    const sRingMat=new T.ShaderMaterial({
      uniforms,transparent:true,depthWrite:false,side:T.DoubleSide,
      vertexShader:`varying vec2 uv0;void main(){uv0=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
      fragmentShader:`varying vec2 uv0;uniform float elapsed,aperture;
        void main(){
          float pulse=.45+.55*sin(uv0.x*6.28318*7.+elapsed*2.4);
          vec3 col=mix(vec3(1.02,.32,.44),vec3(.32,.86,1.08),pulse);
          gl_FragColor=vec4(col*1.2,(.28+.42*pulse)*aperture);
        }`})
    const sRingA=new T.Mesh(new T.TorusGeometry(1.78,.020,10,72),sRingMat)
    const sRingB=new T.Mesh(new T.TorusGeometry(2.16,.014,10,72),sRingMat)
    sRingB.rotation.x=Math.PI*.42
    this.supernovaRings=[sRingA,sRingB]
    this.supernovaGate.add(sCore,sRingA,sRingB)
    // Manifold aperture: pearlescent obsidian-jade-indigo thin-film portal (open at any W).
    const manifoldIrisMat=new T.ShaderMaterial({
      uniforms,transparent:true,depthWrite:false,side:T.DoubleSide,
      vertexShader:supernovaIrisMat.vertexShader,
      fragmentShader:`varying vec2 uv0; uniform float elapsed,aperture;
        void main(){
          float r=length(uv0);
          if(r>1.)discard;
          float a=atan(uv0.y,uv0.x);
          float w=.5+.5*sin(a*5.+r*12.-elapsed*1.4);
          vec3 iri=.42+.36*cos(6.28318*(vec3(w*.7+r*.9+elapsed*.08)+vec3(.02,.24,.48)));
          float rx=(r-.45)/.10;
          float shell=exp(-rx*rx)*(.5+.65*w);
          float core=exp(-r*4.2)*1.5;
          vec3 col=mix(vec3(.08,.18,.26),iri,clamp(shell+.35*core,0.,1.))*(shell*1.4+core);
          float alpha=clamp((shell*.88+core*.80)*(1.-smoothstep(.76,.99,r))*aperture,0.,1.);
          gl_FragColor=vec4(col,alpha);
        }`})
    const mCore=new T.Mesh(new T.PlaneGeometry(5.0,5.0),manifoldIrisMat)
    mCore.renderOrder=5
    const mRingMat=new T.ShaderMaterial({
      uniforms,transparent:true,depthWrite:false,side:T.DoubleSide,
      vertexShader:`varying vec2 uv0;void main(){uv0=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
      fragmentShader:`varying vec2 uv0;uniform float elapsed,aperture;
        void main(){
          float p=.5+.5*sin(uv0.x*6.28318*6.+elapsed*1.8);
          vec3 c=.48+.36*cos(6.28318*(vec3(p*.65+elapsed*.06)+vec3(.02,.24,.48)));
          gl_FragColor=vec4(c*1.25,(.34+.42*p)*aperture);
        }`})
    const mRingA=new T.Mesh(new T.TorusGeometry(1.75,.024,10,72),mRingMat)
    const mRingB=new T.Mesh(new T.TorusGeometry(2.12,.016,10,72),mRingMat)
    mRingB.rotation.y=Math.PI*.38
    this.manifoldRings=[mRingA,mRingB]
    this.manifoldGate.add(mCore,mRingA,mRingB)
    const fold=new T.ShaderMaterial({
      uniforms,transparent:true,depthWrite:false,blending:T.AdditiveBlending,
      vertexShader:supernovaIrisMat.vertexShader,
      fragmentShader:`varying vec2 uv0;
        uniform float aperture,slice,elapsed;
        void main(){
          vec3 light=vec3(0.);
          float pixel=max(fwidth(uv0.x),.002);
          for(int i=0;i<10;i++){
            float z=float(i)/10.;
            float a=.12+z*(.29+slice*.66)+.07*sin(elapsed*.28+z*4.);
            vec2 p=abs(mat2(cos(a),sin(a),-sin(a),cos(a))*uv0);
            float d=abs(max(p.x,p.y)-.67*exp(-2.35*z));
            vec3 tint=mix(vec3(1.,.61,.28),vec3(.65,.84,1.),z);
            light+=tint*(.003/max(pixel,d)+.12*exp(-d*43.))*(1.-smoothstep(.72,.94,length(p)));
          }
          gl_FragColor=vec4(light,aperture);
        }`
    })
    // Clean black-hole return fold back to the Tesseract hub (replaces flat slit plane).
    const tessBhMat=new T.ShaderMaterial({
      uniforms:{grain:{value:grain},elapsed:this.clock,aperture:this.aperture},
      transparent:true,depthWrite:false,side:T.DoubleSide,
      vertexShader:supernovaIrisMat.vertexShader,
      fragmentShader:noise+`varying vec2 uv0;uniform float elapsed,aperture;
        void main(){
          float r=length(uv0);
          if(r>1.)discard;
          float ang=atan(uv0.y,uv0.x);
          float spin=ang-elapsed*1.2-log(max(.08,r))*2.8;
          float n=fbm(vec3(cos(spin)*2.8,sin(spin)*2.8,r*5.-elapsed*.5));
          float ring=exp(-pow((r-.30)/.022,2.))*2.2;
          float disk=exp(-abs(uv0.y*2.6))*smoothstep(.24,.34,r)*(1.-smoothstep(.55,.98,r))*(.45+.9*n)*1.8;
          float shadow=1.-smoothstep(.26,.31,r);
          float halo=exp(-max(0.,r-.30)*5.5)*.45;
          vec3 col=mix(vec3(.24,.12,.06),vec3(1.,.86,.64),n)*disk+vec3(1.,.94,.82)*(ring+halo);
          float alpha=clamp(max(shadow*.98,max(ring*.95,disk*.88+halo))*(1.-smoothstep(.76,.99,r))*aperture,0.,1.);
          gl_FragColor=vec4(col*(1.-shadow*.96),alpha);
        }`})
    const tCore=new T.Mesh(new T.PlaneGeometry(5.2,5.2),tessBhMat)
    tCore.renderOrder=5
    tCore.material.forceSinglePass=true
    this.tessGate.add(tCore)
    for(const core of [wCore,fCore,qCore,sCore,mCore])core.material.forceSinglePass=true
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
    // Hide all old portals in Continuum; keep only the return black hole to Tesseract.
    this.gate.visible=false
    this.whiteGate.visible=false
    this.fractalGate.visible=false
    this.quasarGate.visible=false
    this.supernovaGate.visible=false
    this.manifoldGate.visible=false
    this.tessGate.visible=this.aperture.value>.001
    const s=T.MathUtils.lerp(.72,1.18,open)
    this.whiteGate.scale.setScalar(s)
    this.fractalGate.scale.setScalar(T.MathUtils.lerp(.72,1.18,fOpen))
    this.whiteRings[0].rotation.set(time*.22,time*.31,0)
    this.whiteRings[1].rotation.set(-time*.17+Math.PI*.36,time*.19,time*.14)
    this.fractalRings[0].rotation.set(-time*.18,time*.24,time*.08)
    this.fractalRings[1].rotation.set(time*.15+Math.PI*.32,-time*.21,0)
    this.quasarRings[0].rotation.set(time*.26,-time*.22,time*.10)
    this.quasarRings[1].rotation.set(-time*.20+Math.PI*.38,time*.29,0)
    this.supernovaRings[0].rotation.set(-time*.24,time*.32,0)
    this.supernovaRings[1].rotation.set(time*.19+Math.PI*.42,-time*.26,time*.12)
    this.manifoldRings[0].rotation.set(time*.21,-time*.28,time*.09)
    this.manifoldRings[1].rotation.set(-time*.16+Math.PI*.38,time*.24,-time*.11)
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
