// Orbital material for Opal (kind 11). Owned by the Opal flight profile.
float prismFbm4(vec3 p){
  float n=0.,amp=.54;
  for(int i=0;i<4;i++){
    n+=amp*noise3(p);
    p=p.yzx*2.08+vec3(3.1,-1.7,5.3);
    amp*=.49;
  }
  return n;
}
void shadePrism(in vec3 n,in vec3 p,in vec3 view,in vec3 sunDir,in vec3 axis,in float time,in float f,in float fres,inout float mu,out vec3 color,out vec3 emission,out vec3 rim){
  color=vec3(0.);emission=vec3(0.);rim=vec3(0.);
  // Stepped obsidian flow sheets. Constants mirror surface-prism.ts:
  // strata = fbm4(p*8 + f*1.7) * 5.2, risers over fract 0.08 .. 0.28.
  float strata=prismFbm4(p*8.+f*1.7)*5.2;
  float part=fract(strata);
  float riser=smoothstep(.08,.28,part);
  float terrace=(floor(strata)+riser)/5.2;
  float level=floor(strata);
  float edge=pow(riser*(1.-riser)*4.,1.35);

  // Cheap relief from the first terrain octave, sampled toward the pulsar.
  float n0=noise3(p*8.+f*1.7);
  float n1=noise3((p+sunDir*.010)*8.+f*1.7);
  mu+=clamp((n0-n1)*.95,-.18,.18)*smoothstep(-.22,.28,mu);

  float facet=noise3(p*19.+terrace*3.1);
  float det=f*.62+noise3(p*5.3+vec3(1.7,-2.3,4.1))*.38;
  float foot=length(fwidth(n));
  float nearDetail=1.-smoothstep(.00012,.0016,foot);

  // Finer secondary ledges appear only when the planet is resolved closely.
  float fineEdge=0.;
  if(nearDetail>.01){
    float fineRaw=prismFbm4(p*22.7+f*2.4)*4.2;
    float finePart=fract(fineRaw);
    float fineRiser=smoothstep(.12,.32,finePart);
    fineEdge=fineRiser*(1.-fineRiser)*4.*nearDetail;
  }

  // Crystalline conchoidal facets fade to a smooth mean when subpixel.
  float crystal=smoothstep(.54,.78,facet*.52+det*.48);
  crystal=mix(.30,crystal,.30+.70*nearDetail);

  // Rare long mineral veins in two families, kept a pixel or two wide at any range.
  float crack=abs(noise3(p*7.5+vec3(f*2.4+1.1,f*1.6+3.3,f*2.0+2.2))-.5);
  float zone=noise3(p*2.7+vec3(1.3,4.1,2.7));
  float rare=smoothstep(.68,.80,zone*.65+f*.45);
  float warm=smoothstep(.64,.80,noise3(p*3.4+vec3(9.1,2.3,5.5)));
  float lw=max(.0018,fwidth(crack)*2.0);
  float core=(1.-smoothstep(0.,lw,crack))*rare;
  float halo=(1.-smoothstep(0.,lw*3.,crack))*rare;
  float veinVis=.45+.55*nearDetail;

  // Pulsar cadence matches sun.intensity sin(time*6) in the renderer.
  float beat=.5+.5*sin(time*6.-terrace*1.8+f*1.6);
  float pulse=.55+.45*beat*sqrt(beat);

  float band=mod(level,2.);
  vec3 obsidian=mix(vec3(.006,.008,.012),vec3(.026,.032,.042),clamp(band*.54+facet*.26+det*.20,0.,1.));
  obsidian*=.82+.26*band;
  vec3 patina=vec3(.012,.050,.042);
  vec3 copper=vec3(.30,.14,.045);
  vec3 gold=vec3(.60,.42,.18);

  color=obsidian;
  // Dusty verdigris bloom on some treads.
  color=mix(color,patina,smoothstep(.58,.84,det*.7+f*.55)*.28*(1.-edge));
  // Glassy riser faces make the stepped terraces readable from orbit.
  color=mix(color,vec3(.055,.072,.088),edge*.42);
  // Oxidised copper-gold seam along rare ledges.
  float ledge=smoothstep(.88,.97,zone+f*.35);
  vec3 seamColor=mix(copper,gold,det*.7);
  color=mix(color,seamColor,edge*ledge*.40);
  // Vein albedo.
  vec3 cool=mix(vec3(.025,.40,.33),vec3(.03,.46,.44),det);
  vec3 warmCol=mix(copper,gold,det*.7);
  vec3 seamAlbedo=mix(cool,warmCol,warm);
  color=mix(color,seamAlbedo*.34,clamp(core*1.25,0.,.85)*veinVis);

  // Pulsar-lit crystal facets: broad glassy glint and sharp sparkle.
  vec3 refl=reflect(-sunDir,n);
  float glint=pow(max(0.,dot(refl,view)),36.);
  float sharp=pow(max(0.,dot(refl,view)),120.);
  vec3 sparkle=mix(vec3(.62,.94,1.),vec3(1.,.78,.42),warm);
  emission+=sparkle*((glint*.14+sharp*.30)*crystal)*(.55+.45*pulse)*(.35+.65*nearDetail)*smoothstep(-.12,.2,mu);

  // Veins and mineral ledges glow gently; clear against the dark side.
  vec3 ember=mix(vec3(.05,.62,.48),vec3(.80,.44,.13),warm);
  emission+=ember*(core*.34+halo*.05)*pulse*veinVis;
  emission+=seamColor*edge*ledge*.08*pulse;

  rim=mix(vec3(.045,.26,.24),vec3(.46,.31,.13),smoothstep(-.15,.45,mu))
    *pow(fres,3.2)*(.30+.42*smoothstep(-.25,.4,mu));
}
