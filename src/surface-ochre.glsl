// Near-field cloud deck material for Ochre (surface kind 5). Owned by the Ochre flight profile.
float ochreFbm3(vec3 p){
  float n=0.,a=.55;
  for(int i=0;i<3;i++){
    n+=a*noise3(p);
    p=p.yzx*2.08+vec3(3.1,-1.7,5.3);
    a*=.48;
  }
  return n;
}
// Coordinates are kilometres relative to the landing datum (local.xz * 0.01).
vec2 ochreSwirl(vec2 p,out float storm,out float core,out float collar,out float big){
  storm=0.;core=0.;collar=0.;big=0.;
  vec2 q=p;
  for(int i=0;i<4;i++){
    vec2 c=i==0?vec2(90.,62.):i==1?vec2(-125.,-65.):i==2?vec2(-35.,155.):vec2(170.,-120.);
    float rad=i==0?33.:i==1?22.:i==2?18.:28.;
    float ax=i==0?1.35:i==1?1.1:i==2?1.2:1.25;
    float spin=(i==0||i==2)?1.:-1.;
    vec2 d=(q-c)/vec2(rad*ax,rad);
    float r2=dot(d,d);
    if(r2>7.)continue;
    float r=sqrt(r2);
    float a=spin*2.5*exp(-r2*1.3);
    vec2 off=q-c;
    float ca=cos(a),sa=sin(a);
    q=c+vec2(ca*off.x-sa*off.y,sa*off.x+ca*off.y);
    float body=exp(-r2*1.25);
    storm+=body;
    core+=exp(-r2*16.);
    float rim=(r-.92)/.30;
    collar+=exp(-rim*rim);
    if(i==0)big+=body;
  }
  return q;
}
float ochreDome(vec2 p){
  float h=0.;
  for(int i=0;i<4;i++){
    vec2 c=i==0?vec2(90.,62.):i==1?vec2(-125.,-65.):i==2?vec2(-35.,155.):vec2(170.,-120.);
    float rad=i==0?33.:i==1?22.:i==2?18.:28.;
    float ax=i==0?1.35:i==1?1.1:i==2?1.2:1.25;
    float lift=i==0?26.:i==1?17.:i==2?13.:19.;
    vec2 d=(p-c)/vec2(rad*ax,rad);
    float r2=dot(d,d);
    if(r2>6.)continue;
    h+=lift*(exp(-r2*1.15)-.35*exp(-r2*10.));
  }
  return h*.01;
}
float ochreHigh(vec2 p){
  float speed=.105+.055*sin(p.y*.17+.6)+.025*sin(p.y*.43-1.2);
  vec2 f=vec2(p.x-time*speed,p.y);
  float a=noise3(vec3(f.x*.10,f.y*.30,.37));
  float b=noise3(vec3(f.x*.28,f.y*.62,a*1.9+1.7));
  return a*.42+b*.58;
}
float ochreBump(vec2 f){
  return noise3(vec3(f.x*1.3,f.y*1.9,2.1))*.6+noise3(vec3(f.x*4.2,f.y*6.0,6.3))*.4;
}
vec4 shadeOchre(SurfaceIn s){
  vec3 local=s.local;vec3 relative=s.relative;vec3 n=s.n;vec3 lightDir=s.lightDir;vec2 groundOffset=s.groundOffset;
  float shadow=s.shadow;float height=s.height;float d=s.d;float detailWeight=s.detailWeight;float haze=s.haze;
  vec2 p=local.xz*.01;
  float storm,core,collar,big;
  vec2 q=ochreSwirl(p,storm,core,collar,big);
  float speed=.105+.055*sin(p.y*.17+.6)+.025*sin(p.y*.43-1.2);
  vec2 f=vec2(q.x-time*speed,q.y);
  // Curl-like domain warp breaks the zonal rows into turbulent streamers.
  float bigN=noise3(vec3(f.x*.045,f.y*.16,.37));
  float wN=noise3(vec3(f.y*.11+11.,f.x*.13-7.,8.8));
  vec2 fw=vec2(f.x+(bigN-.5)*5.2+(wN-.5)*1.8,f.y-(wN-.5)*3.2+(bigN-.5)*2.4);
  float mid=ochreFbm3(vec3(fw.x*.15,fw.y*.30,bigN*1.9+1.7));
  float cell=noise3(vec3(fw.x*.45,fw.y*.72,mid*1.9+4.1));
  float d1=noise3(vec3(fw.x*3.2,fw.y*4.8,cell*1.3+5.1));
  float d2=noise3(vec3(fw.x*9.5,fw.y*13.5,d1*1.7+2.7));
  float d3=noise3(vec3(fw.x*24.,fw.y*33.,d2*1.5+4.4));
  float dw=detailWeight;
  float fp=length(fwidth(p));
  float w2=1.-smoothstep(.015,.06,fp);
  float w3=1.-smoothstep(.006,.025,fp);
  float w4=1.-smoothstep(.002,.010,fp);
  float micro=noise3(vec3(fw.x*50.,fw.y*68.,d3*1.6+4.9));
  float baseTone=.50+.17*sin(fw.y*.42+bigN*3.2+mid*.8)+.09*sin(fw.x*.31+fw.y*.95+mid*2.8+1.1)
    +.36*(mid-.48)+.20*(cell-.5);
  baseTone=clamp(baseTone,0.,1.);
  vec3 deep=vec3(.045,.018,.010);
  vec3 umber=vec3(.085,.035,.017);
  vec3 copper=vec3(.215,.082,.033);
  vec3 caramel=vec3(.46,.235,.095);
  vec3 sand=vec3(.76,.58,.36);
  vec3 ivory=vec3(.93,.84,.66);
  vec3 smoke=vec3(.37,.335,.31);
  vec3 col=mix(deep,umber,smoothstep(.08,.30,baseTone));
  col=mix(col,copper,smoothstep(.26,.46,baseTone));
  col=mix(col,caramel,smoothstep(.42,.60,baseTone));
  col=mix(col,sand,smoothstep(.56,.74,baseTone));
  col=mix(col,ivory,smoothstep(.72,.90,baseTone));
  // Deeper dark troughs & stronger multi-scale flow contrast across belts.
  float hi=clamp(.5+.76*dw*(d1-.5)+.56*dw*w2*(d2-.5)+.40*dw*w3*(d3-.5)+.26*dw*w4*(micro-.5),0.,1.);
  float crest=smoothstep(.45,.67,hi);
  float trough=smoothstep(.39,.68,1.-hi);
  col=mix(col,vec3(.94,.85,.68),crest*(.40+.30*baseTone));
  col=mix(col,vec3(.032,.014,.008),trough*.54*(1.25-.5*baseTone));
  float grey=smoothstep(.58,.84,.5+.42*sin(fw.y*.31+1.7)+.55*(cell-.5)+.2*big)*smoothstep(.35,.65,baseTone);
  col=mix(col,smoke,grey*.42);
  // Subtle under-deck lightning glow on deep twilight / night belts.
  float stormNight=1.-smoothstep(-.05,.14,lightDir.y);
  if(stormNight>.01){
    float fCell=noise3(vec3(fw.x*.22,fw.y*.22,time*.09));
    float fGate=pow(max(0.,sin(time*.58+fCell*13.1)*.5+.5),18.);
    float lGlow=smoothstep(.52,.78,fCell)*fGate*(.35+.65*storm)*stormNight;
    col+=vec3(.52,.66,1.02)*lGlow*.62;
  }
  // Vortex bodies, dark eyes and bright collars.
  col=mix(col,vec3(.30,.088,.028),clamp(storm*.62,0.,1.));
  col=mix(col,vec3(.045,.018,.009),clamp(core*(.35+.60*big),0.,1.));
  col=mix(col,vec3(.93,.84,.67),clamp(collar*.66,0.,1.));
  col*=clamp(.86+.30*hi,.55,1.35);
  // Billow bump at two scales from finite differences.
  float bh=ochreBump(f);
  float bhx=ochreBump(vec2(f.x+.08,f.y));
  float bhy=ochreBump(vec2(f.x,f.y+.06));
  float gx=(bhx-bh)*7.5*dw;
  float gy=(bhy-bh)*7.5*dw;
  vec3 nn=normalize(n+vec3(-gx,0.,-gy));
  // Directional self-shadowing of high cloud streaks and vortex domes.
  vec2 sunH=lightDir.xz;
  float sl=length(sunH);
  sunH=sl>1.e-4?sunH/sl:vec2(1.,0.);
  vec2 shift=sunH*(.75/max(.22,lightDir.y));
  float domeH=ochreDome(p);
  float h0=ochreHigh(q)+domeH*1.1;
  float hs=ochreHigh(q+shift)+ochreDome(p+shift)*1.1;
  float castSh=clamp((hs-h0)*3.2,0.,1.)*smoothstep(-.03,.12,lightDir.y);
  float wrap=clamp((dot(nn,lightDir)+.22)/1.22,0.,1.);
  float diff=wrap*(.28+.72*wrap);
  float vis=clamp(shadow,0.,1.);
  float dayT=smoothstep(-.02,.42,lightDir.y);
  vec3 sunTint=mix(vec3(1.10,.66,.34),vec3(1.25,1.01,.76),dayT);
  vec3 colLit=col*(vec3(.155,.110,.074)*mix(2.4,1.,dayT)+sunTint*diff*(.38+.62*vis)*(1.-.58*castSh));
  colLit*=mix(vec3(1.),vec3(.70,.58,.50),castSh*.7);
  vec3 toEye=normalize(vec3(-groundOffset.x,max(8.,height),-groundOffset.y));
  colLit+=vec3(.95,.70,.42)*pow(max(0.,dot(toEye,lightDir)),4.)*.14*(1.-castSh);
  // Match air-ochre horizon sky color exactly so no flat cloud seam appears.
  vec3 fogCol=mix(vec3(.020,.016,.015),vec3(.44,.31,.19),dayT);
  float fog=clamp(1.-exp(-max(0.,d-220.)*.00108),0.,.96);
  colLit=mix(colLit,fogCol,fog);
  return terrainColor(colLit,d);
}
