// Rotating dipole, optically thin polar jets and the magnetosphere.
vec3 vesper(vec3 ray){
  vec3 axis=normalize(vec3(.44+.12*cos(time*1.14),1.,.34*sin(time*1.14)));
  float d=dot(ray,-eye);
  float r=length(cross(ray,eye));
  vec3 skyDir=normalize(ray+normalize(eye)*(.16/max(.5,r))*smoothstep(0.,2.,d));
  vec3 c=skyColor(skyDir)*vec3(.52,.79,1.3);
  float nebula=fbm(ray*5.7+vec3(3.,.5,1.));
  float dust=detail(ray*34.+nebula*6.);
  float gas=exp(-abs(ray.y+ray.x*.35-.03+nebula*.5)*3.);
  c+=mix(vec3(.24,.065,.37),vec3(.035,.31,.48),dust)*gas*pow(nebula,3.);
  if(d>0.){
    float outDist=max(0.,r-.97);
    c+=vec3(.32,.68,1.)*(.92*exp(-outDist*3.1)+.14*exp(-outDist*.32));
    vec3 n=normalize(eye+ray*(d-sqrt(max(0.,.9409-r*r))));
    if(r<.97) {
      float storm=fbm(n*8.+time*.23);
      c=vec3(1.65,3.,4.7)*(.55+storm*storm*3.);
    }
    // Dipole field lines r = L sin²(theta), sampled on the sky plane.
    vec3 p=eye+ray*d;
    float lat=dot(axis,p)/max(.001,r);
    float L=r/max(.018,1.-lat*lat);
    float strand=abs(sin(L*3.5+sin(L*.76)+time*.32+2.*dust));
    float arc=exp(-16.*strand)*smoothstep(.97,1.32,r)*exp(-L*.19);
    c+=vec3(.12,.48,1.)*arc*(.05+nebula)*dust*.62;
  }
  float k=dot(axis,ray);
  float dist=(dot(axis,eye)*k-dot(eye,ray))/max(.001,1.-k*k);
  if(dist>0.){
    vec3 p=eye+ray*dist;
    float z=abs(dot(axis,p)), w=length(cross(p,axis));
    float width=.095+z*.051;
    float knot=detail(vec3(p*2.-axis*sign(dot(axis,p))*time*2.7));
    float jet=exp(-w/width)*(1.+knot*2.)*exp(-.094*z);
    c+=vec3(.14,.46,1.)*jet+vec3(.6,1.,1.)*exp(-w*5./width)*jet*2.;
  }
  return c;
}
// Advect the last exterior light on a family of bent cylindrical shells.
// A ray at radius r meets each shell at a different optical travel time.
vec3 passage(vec2 uv,float progress){
  float t=progress*13.8;
  float motion=mix(1.,.28,reduced);
  float unroll=smoothstep(.35,.91,progress);
  float pull=smoothstep(.09,.47,progress);
  vec2 bend=motion*vec2(sin(t*.83),cos(t*.68))*.12;
  vec2 p=uv+bend*.55;
  float r=max(.001,length(p));
  float square=pow(pow(abs(p.x),6.)+pow(abs(p.y),6.),1./6.);
  float rho=mix(r,square,unroll);
  vec2 dir=p/r;
  float z=1./(.032+rho);
  float a=atan(p.y,p.x);
  float advance=motion*t;
  float spin=z*.38+advance*.28;
  vec3 c=vec3(0.);
  for(int j=0;j<12;j++){
    float s=float(j)/12.;
    float depth=z*(.72+s*.88);
    float phaseZ=depth-advance*1.6;
    float angle=a+(1.-unroll)*(.34*depth+.18*advance+2.7*s);
    vec2 d=vec2(cos(angle),sin(angle));
    float flow=noise3(vec3(d*4.,phaseZ*.35+13.*s));
    float skin=noise3(vec3(d*37.+flow*1.2,phaseZ*.65));
    float ridge=abs(sin(phaseZ*2.7+flow*2.+skin*.5+s*2.));
    float lum=(.0035/(ridge+.014)+.029*pow(skin,5.))*smoothstep(.06,.32,rho);
    vec2 memory=.5+vec2(.285,.11)*d*(.8+.28*flow)+vec2(.0,.032*cos(phaseZ));
    vec3 inherited=texture2D(archive,clamp(memory,.003,.997)).rgb;
    vec3 starlight=skyColor(normalize(vec3(d*.64,sin(depth*.4)+.3)));
    vec3 scatter=mix(vec3(.18,.27,.54),vec3(.87,.64,.38),flow);
    vec3 color=mix(scatter,inherited*1.3,.57)+starlight*3.;
    c+=color*lum*(.48+skin);
  }
  float seam=noise3(vec3(dir*180.,t*.11));
  float fibers=pow(seam,10.)*smoothstep(.065,.39,r);
  vec3 matter=texture2D(archive,.5+vec2(.27,.105)*dir).rgb;
  c+=mix(vec3(.6,.81,1.),matter,.53)*fibers*(1.3+.7*cos(spin));
  float crest=abs(rho-mix(1.37,.032,pull)-.019*(1.-pull)*sin(4.*a+advance));
  c+=vec3(.92,.67,.39)*.004/(crest+.009)*(1.-unroll)*(1.-smoothstep(.72,1.,pull));
  float twist=a+spin*.6;
  vec2 slice=vec2(cos(twist),sin(twist));
  vec3 fromDisk=texture2D(archive,.5+slice*vec2(.31,.14)*(1.+.21*sin(z*1.6-advance))).rgb;
  float stream=noise3(vec3(slice*7.,z*.29-advance*.55));
  c+=fromDisk*pow(stream,4.)*smoothstep(.024,.27,rho)*1.9;
  c+=vec3(.45,.65,1.)*pow(seam,10.)*.65;
  // Light returns from the edge of the captured field, after the dark drift.
  float arrival=smoothstep(.154,.38,progress+.061*smoothstep(.0,.9,r));
  return c*arrival;
}
// Mathematically time-reversed Schwarzschild White Hole:
// Traces a real 3D null geodesic via d²p/dλ² = -1.5 * rs * |L|² * p / r⁵.
// Unlike a black hole, rays reaching r <= rs emerge from the past horizon as
// intensely blueshifted primordial light, and equatorial outflow plasma wraps
// into primary + secondary lensed arches with true Doppler redshift/blueshift.
vec3 whitePalette(float t){
  t=clamp(t,0.,1.);
  vec3 c=mix(vec3(.025,.018,.045),vec3(.12,.09,.24),smoothstep(0.,.18,t));
  c=mix(c,vec3(.24,.38,.68),smoothstep(.15,.40,t));
  c=mix(c,vec3(.56,.78,.98),smoothstep(.38,.65,t));
  c=mix(c,vec3(.92,.96,1.),smoothstep(.62,.86,t));
  c=mix(c,vec3(1.,.94,.82),smoothstep(.84,1.,t));
  return c;
}
vec4 whiteOutflow(vec3 pos,float r,vec3 axis,vec3 bx,vec3 bz,vec3 viewDir){
  // Outflowing & differentially rotating plasma sheet (time-reversed accretion).
  float rsW=1.5;
  float x=dot(pos,bx), z=dot(pos,bz);
  float ang=atan(z,x);
  // Logarithmic outward spiral advected strictly outward (+r) with time.
  float shear=log(max(1.05,r/rsW))*2.9;
  float flowT=time*.55;
  float spin=flowT*(.22+.9/max(1.5,r));
  float spiral=ang-spin-shear;
  vec2 d=vec2(cos(spiral),sin(spiral));
  float pr=r/rsW;
  float eddy=detail(vec3(d*3.4,pr*1.1-flowT*1.35));
  float streak=noise3(vec3(d*11.+vec2(eddy*1.8,0.),pr*3.2-flowT*2.1));
  float fine=detail(vec3(d*21.+vec2(streak*1.4,eddy),pr*6.4-flowT*2.8));
  float ribs=pow(max(0.,1.-abs(sin(spiral*7.+eddy*3.2+streak*.8))),3.8);
  float env=smoothstep(1.52,2.18,pr)*(1.-smoothstep(6.2,10.5,pr+(eddy-.5)*1.4));
  // Thin bright plunging-outflow jets emerging straight from the causal horizon.
  float erupt=smoothstep(1.02,1.26,pr)*(1.-smoothstep(1.9,2.8,pr))*pow(max(0.,1.-abs(sin(spiral*5.+streak*2.6))),3.6);
  float density=env*(.28+ribs*.72)*smoothstep(.22,.76,eddy*.65+fine*.35)+erupt*.68;
  // Physical outflow velocity = outward radial ejecta + orbital tangent.
  vec3 radial=normalize(pos);
  vec3 tangent=normalize(cross(axis,radial));
  vec3 velDir=normalize(radial*.58+tangent*.81);
  float beta=clamp(.62*sqrt(rsW/max(r,1.6)),0.,.62);
  float doppler=pow(1.+beta*dot(velDir,viewDir),2.4);
  float temp=clamp(pow(2.4/max(pr,1.5),1.05)*(.68+.55*eddy)+.24*(ribs-.2)+.28*(doppler-1.),0.,1.);
  // Blueshift approaching bright ice-white; receding cools to sapphire-bronze.
  vec3 col=whitePalette(temp);
  vec3 warmShift=vec3(1.,.66,.38);
  float recede=clamp(-dot(velDir,viewDir),0.,1.);
  col=mix(col,col*warmShift+.14*vec3(.62,.24,.09),recede*.62*smoothstep(1.8,5.2,pr));
  float lum=density*doppler*(.68+1.55*exp(-max(0.,pr-1.45)*.34));
  float alpha=clamp(density*(.38+.48*smoothstep(1.4,4.2,pr)+.32*erupt),0.,.90);
  return vec4(col*lum/(1.+.28*lum),alpha);
}
vec3 whiteHole(vec3 ray){
  const float rsW=1.5;
  vec3 axis=normalize(vec3(-.22,1.,.14));
  vec3 bx=normalize(cross(axis,vec3(0.,0.,1.)));
  vec3 bz=normalize(cross(bx,axis));
  vec3 p=eye;
  vec3 dir=normalize(ray);
  vec3 L=cross(p,dir);
  float h2=dot(L,L);
  // Real impact parameter b = |L| / sqrt(1 - rs/rEye) for the exact photon ring.
  float rEye=length(eye);
  float crit=sqrt(27.)*.5*rsW;
  float b=length(L)/sqrt(max(.01,1.-rsW/max(rEye,rsW+.01)));
  vec3 light=vec3(0.);
  float trans=1.;
  float prevH=dot(p,axis);
  bool hitPast=false;
  vec3 hitN=normalize(-eye);
  float minR=rEye;
  for(int i=0;i<44;i++){
    float r=length(p);
    minR=min(minR,r);
    if(r<=rsW*1.015){hitPast=true;hitN=p/max(r,.001);break;}
    if(r>36.&&dot(p,dir)>0.)break;
    if(trans<.02)break;
    // Adaptive step keeping curvature tight near the photon sphere (1.5 rs).
    float dt=clamp((r-rsW*.86)*.22,.055,1.55);
    // Midpoint RK2 integration of Schwarzschild geodesic acceleration.
    float invR5=1./max(.05,r*r*r*r*r);
    vec3 acc=-1.5*rsW*h2*p*invR5;
    vec3 pMid=p+dir*(dt*.5);
    vec3 dMid=normalize(dir+acc*(dt*.5));
    float rMid=length(pMid);
    float invRM5=1./max(.05,rMid*rMid*rMid*rMid*rMid);
    vec3 accMid=-1.5*rsW*h2*pMid*invRM5;
    vec3 nextP=p+dMid*dt;
    vec3 nextD=normalize(dir+accMid*dt);
    // Exact equatorial plane crossing test for crisp primary & secondary arches.
    float currH=dot(nextP,axis);
    if(prevH*currH<=0.){
      float k=abs(prevH)/max(1e-5,abs(prevH-currH));
      vec3 crossP=mix(p,nextP,k);
      float cr=length(crossP);
      if(cr>rsW*1.02&&cr<15.5){
        vec4 s=whiteOutflow(crossP,cr,axis,bx,bz,-dir);
        light+=s.rgb*(trans*s.a);
        trans*=1.-s.a;
      }
    }
    // Delicate polar relativistic outflow beams (volumetric chord sampling).
    float zAxis=dot(nextP,axis);
    float wAxis=length(cross(nextP,axis));
    float beamW=.28+abs(zAxis)*.11;
    if(abs(zAxis)>rsW*.7&&wAxis<beamW*2.2){
      float knot=noise3(vec3(nextP*.9-axis*sign(zAxis)*time*2.2));
      float jet=exp(-wAxis*wAxis/(beamW*beamW*.42))*exp(-abs(zAxis)*.14)*(.35+.65*knot);
      light+=vec3(.52,.78,1.)*jet*dt*.085*trans;
    }
    p=nextP;dir=nextD;prevH=currH;
  }
  // Exit sky with authentic gravitational deflection & Einstein ring compression.
  vec3 sky=skyColor(dir)*vec3(.88,.94,1.12)*.78;
  float neb=fbm(dir*4.1+vec3(-2.4,1.2,.9));
  float wisp=detail(dir*15.+neb*3.-time*.02);
  sky+=mix(vec3(.009,.014,.032),vec3(.06,.09,.17),wisp)*pow(neb,2.6)*.52;
  vec3 c=sky;
  if(hitPast){
    // Past event horizon: richly textured blueshifted primordial plasma & caustic veins
    // emerging outward. Use the bent geodesic direction -dir (not the unbent ray)
    // so limb brightening stays tight on the causal horizon edge.
    float cells=detail(hitN*6.8-vec3(0.,time*.48,time*.18));
    float warpN=detail(hitN*3.6+vec3(cells*1.5,-time*.25,0.));
    float fine=noise3(hitN*18.-vec3(warpN*2.4,time*1.0,0.));
    float vein=pow(max(0.,1.-abs(sin(warpN*9.+cells*5.-time*.4))),4.8);
    float viewCos=max(0.,dot(hitN,-dir));
    float limb=pow(1.-viewCos,4.2);
    vec3 base=mix(vec3(.04,.14,.38),vec3(.28,.62,.98),smoothstep(.28,.82,cells*.62+warpN*.38));
    vec3 ridge=vec3(.92,1.12,1.38)*vein*(.42+.68*fine);
    vec3 edgeGlow=vec3(1.18,1.14,1.02)*limb*.85;
    c=base*(.58+.52*fine)+ridge+edgeGlow;
  }
  // Razor-thin inverted photon ring & Einstein caustic at b == b_crit.
  float gap=abs(b-crit);
  float ring=exp(-gap/.075)*1.05+exp(-gap/.020)*.85;
  float halo=exp(-gap/.58)*.12;
  float graze=exp(-max(0.,minR-rsW*1.5)/.35)*.10;
  vec3 causticTint=mix(vec3(.66,.86,1.),vec3(1.,.94,.82),exp(-gap/.16));
  c=c*trans+light;
  c+=causticTint*(ring+halo+graze)*trans;
  // Crisp chromatic prism hint right on the critical separatrix.
  float prismB=exp(-pow((b-crit-.06)/.06,2.));
  float prismR=exp(-pow((b-crit+.05)/.06,2.));
  c+=(vec3(.25,.55,1.)*prismB+vec3(1.,.66,.36)*prismR)*.36*trans;
  return c;
}
