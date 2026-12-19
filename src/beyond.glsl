// Photorealistic magnetized neutron star / relativistic pulsar (Chandra Crab-inspired):
// Deep-contrast obsidian-cobalt crust with blazing twin magnetic polar caps & auroral rings,
// silky zero-stipple analytic equatorial pulsar-wind torus, smooth collimated twin jets
// with standing Mach-diamond shock knots and Doppler beaming, and lighthouse-swept nebula.
vec3 vesper(vec3 ray){
  float spinT=time*1.02;
  vec3 axis=normalize(vec3(.50*cos(spinT),.82,.50*sin(spinT)));
  vec3 bx=normalize(cross(axis,abs(axis.y)>.9?vec3(1.,0.,0.):vec3(0.,1.,0.)));
  vec3 bz=normalize(cross(bx,axis));
  vec3 spinAxis=normalize(vec3(.06,1.,.08));
  vec3 sx=normalize(cross(spinAxis,vec3(0.,0.,1.)));
  vec3 sz=normalize(cross(sx,spinAxis));
  float R=.97;
  vec3 rDir=normalize(ray);
  float d=dot(rDir,-eye);
  vec3 closest=eye+rDir*max(0.,d);
  float r=length(closest);

  // Subtle gravitational light bending around the compact neutron star.
  float bend=smoothstep(0.,1.6,d)*(.28/max(.5,r*r));
  vec3 cDir=r>.001?closest/r:vec3(1.,0.,0.);
  vec3 skyDir=normalize(rDir-cDir*bend*(r<R?0.:1.));
  // Rich deep obsidian-indigo cosmos so pulsar jets & rings pop dramatically.
  vec3 sky=skyColor(skyDir)*vec3(.50,.72,1.18)*.58;

  // Crab-like supernova remnant filaments dynamically swept by the rotating beams.
  float neb=fbm(skyDir*4.4+vec3(2.8,.4,-1.2));
  float nebF=detail(skyDir*16.+neb*3.4-vec3(0.,0.,time*.016));
  float web=pow(max(0.,1.-abs(nebF*2.-1.)),4.2);
  float band=exp(-abs(skyDir.y+skyDir.x*.34-.04+(neb-.5)*.45)*2.9);
  float sweepLit=pow(abs(dot(skyDir,axis)),5.2);
  vec3 nebCol=mix(vec3(.025,.045,.12),vec3(.085,.22,.46),nebF)*band*pow(neb,2.3)*.48;
  nebCol+=mix(vec3(.20,.06,.24),vec3(.14,.56,1.),sweepLit)*web*band*(.09+.52*sweepLit);
  vec3 c=sky+nebCol;

  float starT=1e5;
  if(d>0.&&r<R) starT=d-sqrt(max(0.,R*R-r*r));

  vec3 vol=vec3(0.);
  float trans=1.;

  // 1) Silky continuous equatorial pulsar-wind torus (Crab Chandra look, zero hard slices)
  float hEye=dot(eye,spinAxis);
  float slope=dot(rDir,spinAxis);
  if(abs(slope)>.008){
    for(int layer=-2;layer<=2;layer++){
      float offset=float(layer)*.09;
      float tEq=(offset-hEye)/slope;
      if(tEq>0.&&tEq<starT){
        vec3 pe=eye+rDir*tEq;
        float eqR=length(pe-spinAxis*dot(pe,spinAxis));
        if(eqR>1.45&&eqR<7.6){
          float eqAng=atan(dot(pe,sz),dot(pe,sx));
          float n1=fbm(vec3(cos(eqAng)*2.4,sin(eqAng)*2.4,(eqR-time*.55)*.65));
          float wispT=eqR-time*.58+n1*.95;
          float n2=detail(vec3(cos(eqAng)*5.8+n1*1.8,sin(eqAng)*5.8+n1*1.8,wispT*1.35));
          float rings=pow(max(0.,1.-abs(sin(wispT*2.6+n1*1.9))),3.1);
          float innerGlow=exp(-pow((eqR-2.08)/.48,2.))*1.18;
          float midEnv=smoothstep(1.48,2.15,eqR)*(1.-smoothstep(4.5,7.4,eqR));
          float layerW=exp(-float(layer*layer)*.36);
          float edgeSoft=smoothstep(.008,.18,abs(slope));
          float lum=midEnv*layerW*edgeSoft*(rings*(.36+.78*n2)+innerGlow*(.42+.58*n1)+.08*n2);
          vec3 col=mix(vec3(.07,.24,.72),vec3(.42,.78,1.),clamp(rings*.6+innerGlow*.55,0.,1.));
          col=mix(col,vec3(.88,.96,1.),clamp(rings*n2*.75+innerGlow*.35,0.,1.));
          vol+=col*lum*.19*trans;
        }
      }
    }
  }

  // 2) Smooth zero-stipple 3D magnetic dipole arcs (real curved r = L * sin^2(theta) loops)
  float tS=max(0.,d-6.2), tE=min(starT,d+6.2);
  if(tE>tS){
    const int ARC_STEPS=22;
    float dt=(tE-tS)/float(ARC_STEPS);
    for(int i=0;i<ARC_STEPS;i++){
      float tt=tS+(float(i)+.5)*dt;
      vec3 p=eye+rDir*tt;
      float rp=length(p);
      if(rp<R*1.02||rp>6.1)continue;
      float lat=dot(p,axis)/rp;
      float sin2=max(.02,1.-lat*lat);
      float L=rp/sin2;
      if(L>1.7&&L<5.6){
        float phi=atan(dot(p,bz),dot(p,bx));
        float shell=exp(-pow((L-2.35)/.095,2.))+exp(-pow((L-3.85)/.12,2.))*.72+exp(-pow((L-5.1)/.14,2.))*.42;
        float strand=pow(max(0.,1.-abs(sin(phi*5.+time*.22))),6.5);
        float w=shell*(.08+strand*.92)*smoothstep(1.04,1.5,rp)*exp(-(rp-1.)*.45);
        vec3 ac=mix(vec3(.12,.34,.92),vec3(.72,.92,1.),strand);
        vol+=ac*w*dt*.22*trans;
      }
    }
  }

  // 3) Razor-smooth collimated twin relativistic jets (analytic closest approach, zero stipple!)
  float k=dot(axis,rDir);
  float denom=max(.0005,1.-k*k);
  float jetDot=dot(axis,-rDir);
  for(int s=-1;s<=1;s+=2){
    float sgn=float(s);
    float dist=(dot(axis,eye)*k-dot(eye,rDir))/denom;
    float bestT=clamp(dist,0.,starT);
    vec3 pj=eye+rDir*bestT;
    float z=dot(pj,axis)*sgn;
    if(bestT>0.&&z>R*.72&&z<34.){
      vec3 perp=pj-axis*(z*sgn);
      float w=length(perp);
      float beamW=.085+z*.044;
      float pAng=atan(dot(perp,bz),dot(perp,bx));
      float flow=z*1.1-time*4.5;
      float knot=detail(perp*3.1+axis*(sgn*flow*.55));
      float helix=pow(max(0.,1.-abs(sin(pAng*2.+z*1.65-time*3.4+knot*2.2))),4.2);
      // Standing Mach-diamond shock nodes along the launch spine
      float mach=pow(max(0.,cos(z*2.9-time*1.4)),6.0)*exp(-z*.18);
      float spine=exp(-w*w/(beamW*beamW*.16))*exp(-z*.11);
      float sheath=exp(-w*w/(beamW*beamW*.95))*exp(-z*.13);
      float outer=exp(-w/(beamW*1.6))*exp(-z*.085);
      // Soft cone widening away from pole
      float launch=smoothstep(R*.72,R*1.28,z);
      float dopp=pow(1.+.48*sgn*jetDot,2.1);
      float lum=(spine*(1.15+mach*1.65+knot*.65)+sheath*(.32+helix*.68)*(.55+.75*knot)+outer*.12)*launch*dopp;
      vec3 jCol=mix(vec3(.16,.24,.78),vec3(.38,.78,1.),clamp(spine*1.2+sheath*.5,0.,1.));
      jCol=mix(jCol,vec3(.96,.99,1.),clamp(spine*(.58+mach*.6),0.,1.));
      vol+=jCol*lum*1.12/sqrt(max(.55,denom));
    }
  }

  // High-contrast photorealistic neutron star crust + blazing polar caps & auroral rings
  if(d>0.&&r<R){
    vec3 hitP=eye+rDir*starT;
    vec3 n=normalize(hitP);
    float viewCos=max(0.,dot(n,-rDir));
    float lat=dot(n,axis);
    float absLat=abs(lat);
    float lon=atan(dot(n,bz),dot(n,bx));
    vec3 q=vec3(cos(lon)*3.0,sin(lon)*3.0,lat*3.4);
    float w1=fbm(q*1.18+vec3(time*.16,0.,-time*.12));
    float w2=detail(q*2.9+vec3(w1*2.5,-w1*1.7,time*.30));
    float ridge=pow(max(0.,1.-abs(w2*2.-1.)),5.2);
    float polarCap=smoothstep(.76,.96,absLat+w1*.07);
    float aurora=exp(-pow((absLat-.72-.025*sin(lon*3.+time*1.4))/.032,2.))*(.55+.45*w2);
    // Deep sapphire-obsidian valleys make the glowing veins & polar hotspots truly photoreal!
    vec3 crustDark=vec3(.014,.038,.16);
    vec3 crustMid=vec3(.12,.38,.82);
    vec3 crustHot=vec3(1.50,1.86,2.45);
    vec3 surf=mix(crustDark,crustMid,smoothstep(.34,.84,w1*.62+w2*.38));
    surf+=vec3(.45,.88,1.40)*ridge*1.22;
    surf=mix(surf,crustHot*1.55,polarCap);
    surf+=vec3(.52,.94,1.85)*aurora*1.55;
    float limbDark=pow(viewCos,.52);
    float rim=pow(1.-viewCos,3.8);
    c=surf*(.32+.88*limbDark)+vec3(.46,.82,1.55)*rim*1.15;
  }

  // Restrained optical corona + subtle diffraction spikes
  if(d>0.){
    float outDist=max(0.,r-R);
    float corona=.62*exp(-outDist*4.2)+.16*exp(-outDist*.55)+.04*exp(-outDist*.12);
    float angS=atan(dot(closest,bx),dot(closest,bz));
    float spike=pow(max(0.,abs(cos(angS*2.))),72.)*exp(-outDist*1.05)*smoothstep(.08,.7,outDist);
    vec3 haloCol=mix(vec3(.20,.50,1.),vec3(.88,.96,1.),exp(-outDist*2.6));
    float occ=r<R?0.:1.;
    c=c*trans+vol+haloCol*(corona*.72+spike*.24)*occ;
  }else{
    c=c+vol;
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
// Super-shader time-reversed Schwarzschild White Hole:
// Exact unnormalized RK2 geodesic integration (conserves L = p x d so the
// photon ring aligns 1:1 with the causal horizon boundary) with linearly
// interpolated past-horizon hits (zero step banding), silky outward vortex
// filaments, iridescent thin-film Fresnel caustics, double-helix polar jets,
// and Doppler-shifted multi-arch outflow plasma.
vec3 whitePalette(float t){
  t=clamp(t,0.,1.);
  vec3 c=mix(vec3(.014,.018,.048),vec3(.065,.11,.28),smoothstep(0.,.18,t));
  c=mix(c,vec3(.14,.34,.68),smoothstep(.16,.40,t));
  c=mix(c,vec3(.42,.74,.98),smoothstep(.38,.64,t));
  c=mix(c,vec3(.92,.95,1.),smoothstep(.62,.85,t));
  c=mix(c,vec3(1.,.86,.68),smoothstep(.83,1.,t));
  return c;
}
vec3 thinFilm(float x){
  // Restrained pearl-sapphire-champagne-iris optical interference sheen.
  return .5+.5*cos(6.28318*(x+vec3(.0,.12,.28)));
}
vec4 whiteOutflow(vec3 pos,float r,vec3 axis,vec3 bx,vec3 bz,vec3 viewDir){
  float rsW=1.5;
  float x=dot(pos,bx), z=dot(pos,bz);
  float ang=atan(z,x);
  float pr=r/rsW;
  // Strictly outward-advected logarithmic spiral shear.
  float shear=log(max(1.05,pr))*3.2;
  float flowT=time*.52;
  float spin=flowT*(.18+.85/max(1.4,r));
  float spiral=ang-spin-shear;
  vec2 d=vec2(cos(spiral),sin(spiral));
  // Layered anisotropic ridge noise for crisp hairline plasma fibers.
  float eddy=detail(vec3(d*3.2,pr*1.05-flowT*1.2));
  float warpA=noise3(vec3(d*5.6+eddy*.9,pr*2.2-flowT*1.6));
  float rWarp=pr+.42*(eddy-.5)+.22*(warpA-.5);
  float f0=pow(max(0.,1.-abs(noise3(vec3(d*3.4,rWarp*4.5-flowT*1.8))*2.-1.)),5.);
  float f1=pow(max(0.,1.-abs(noise3(vec3(d*7.5+warpA,rWarp*10.5-flowT*2.5))*2.-1.)),10.);
  float f2=pow(max(0.,1.-abs(noise3(vec3(d*14.+eddy*1.4,rWarp*22.-flowT*3.2))*2.-1.)),14.);
  float fibers=f0*.45+f1*.48+f2*.38;
  float env=smoothstep(1.38,2.08,pr)*(1.-smoothstep(6.2,11.2,pr+(eddy-.5)*1.6));
  // Fierce braided outflow tongues erupting off the causal photon edge.
  float erupt=smoothstep(1.02,1.22,pr)*(1.-smoothstep(1.8,2.75,pr))*pow(max(0.,1.-abs(sin(spiral*6.+warpA*3.2))),4.4);
  float density=env*(.14+.86*fibers)*smoothstep(.16,.78,eddy*.65+warpA*.35)+erupt*.72;
  // Physical outflow velocity = outward radial ejecta + orbital tangent.
  vec3 radial=normalize(pos);
  vec3 tangent=normalize(cross(axis,radial));
  vec3 velDir=normalize(radial*.62+tangent*.78);
  float beta=clamp(.64*sqrt(rsW/max(r,1.55)),0.,.64);
  float dv=dot(velDir,viewDir);
  float doppler=pow(1.+beta*dv,2.45);
  float temp=clamp(pow(2.5/max(pr,1.45),1.1)*(.55+.65*eddy)+.42*fibers+.26*(doppler-1.),0.,1.);
  vec3 col=whitePalette(temp);
  // Subtle rose-gold/copper redshift on receding outflow; crisp cyan-white approaching.
  vec3 warm=vec3(1.,.58,.32);
  col=mix(col,col*warm+vec3(.24,.09,.04),clamp(-dv,0.,1.)*.56*smoothstep(1.7,5.2,pr));
  col+=thinFilm(pr*.22+eddy*.6)*f1*.16;
  float lum=density*doppler*(.62+1.65*exp(-max(0.,pr-1.4)*.32));
  float alpha=clamp(density*(.34+.52*smoothstep(1.35,4.2,pr)+.34*erupt),0.,.90);
  return vec4(col*lum/(1.+.26*lum),alpha);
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
  // Exact conserved impact parameter matching unnormalized geodesic integration.
  float rEye=length(eye);
  float crit=sqrt(27.)*.5*rsW;
  float b=length(L);
  vec3 light=vec3(0.);
  float trans=1.;
  float prevH=dot(p,axis);
  float prevR=rEye;
  bool hitPast=false;
  vec3 hitN=normalize(-eye);
  vec3 hitDir=dir;
  float minR=rEye;
  for(int i=0;i<58;i++){
    float r=length(p);
    minR=min(minR,r);
    if(r<=rsW*1.015){
      // Linearly interpolate exact horizon hit to eliminate concentric step banding.
      float k=clamp((prevR-rsW*1.015)/max(1e-5,prevR-r),0.,1.);
      hitN=normalize(mix(p-dir*.05,p,k));
      hitDir=normalize(dir);
      hitPast=true;
      break;
    }
    if(r>38.&&dot(p,dir)>0.)break;
    if(trans<.018)break;
    float dt=clamp((r-rsW*.85)*.16,.04,1.35);
    float invR5=1./max(1e-4,r*r*r*r*r);
    vec3 acc=-1.5*rsW*h2*p*invR5;
    vec3 pMid=p+dir*(dt*.5);
    vec3 dMid=dir+acc*(dt*.5);
    float rM=length(pMid);
    vec3 accM=-1.5*rsW*h2*pMid/max(1e-4,rM*rM*rM*rM*rM);
    vec3 nextP=p+dMid*dt;
    vec3 nextD=dir+accM*dt;
    float currH=dot(nextP,axis);
    if(prevH*currH<=0.){
      float k=abs(prevH)/max(1e-5,abs(prevH-currH));
      vec3 cp=mix(p,nextP,k);
      float cr=length(cp);
      if(cr>rsW*1.02&&cr<16.8){
        vec4 s=whiteOutflow(cp,cr,axis,bx,bz,-normalize(dir));
        light+=s.rgb*(trans*s.a);
        trans*=1.-s.a;
      }
    }
    // Sculpted double-helix relativistic jets erupting out of both poles.
    float zAxis=dot(nextP,axis);
    float absZ=abs(zAxis);
    if(absZ>rsW*.88&&absZ<22.){
      vec3 perp=nextP-axis*zAxis;
      float wAxis=length(perp);
      float beamW=.22+absZ*.095;
      if(wAxis<beamW*2.6){
        float pAng=atan(dot(perp,bz),dot(perp,bx));
        float helix=abs(sin(pAng+absZ*1.35-time*2.6));
        float knot=noise3(perp*2.2+axis*(absZ*.65-time*2.4));
        float coreBeam=exp(-wAxis*wAxis/(beamW*beamW*.28))*exp(-absZ*.13);
        float braid=pow(max(0.,1.-helix),4.5)*exp(-abs(wAxis-beamW*.72)/(beamW*.36))*exp(-absZ*.12);
        vec3 jCol=mix(vec3(.34,.68,1.),vec3(.96,.88,.76),knot*.45);
        light+=jCol*(coreBeam*(.22+.38*knot)+braid*(.55+.65*knot))*dt*.11*trans;
      }
    }
    prevR=r;prevH=currH;p=nextP;dir=nextD;
  }
  vec3 exitDir=normalize(dir);
  // Crisp deep obsidian-indigo cosmos with authentic Einstein lensing deflection.
  vec3 sky=skyColor(exitDir)*vec3(.88,.94,1.14)*.72;
  float neb=fbm(exitDir*4.3+vec3(-2.4,1.2,.9));
  float wisp=detail(exitDir*15.+neb*3.-time*.02);
  sky+=mix(vec3(.006,.010,.026),vec3(.045,.075,.15),wisp)*pow(neb,2.8)*.46;
  vec3 c=sky;
  if(hitPast){
    // Silky, deeply layered outward-flowing polar vortex (zero chunky contour blobs!).
    vec3 n=hitN;
    float lat=dot(n,axis);
    float lon=atan(dot(n,bz),dot(n,bx));
    float viewCos=max(0.,dot(n,-hitDir));
    // Deep parallax warp simulates looking straight down into a boiling luminous throat.
    float swirlAngle=lon-time*.42-log(max(.18,1.-lat*lat))*1.65;
    vec3 q1=vec3(cos(swirlAngle)*2.8,sin(swirlAngle)*2.8,lat*3.6-time*.35);
    float w1=fbm(q1);
    float w2=fbm(q1*1.9+vec3(w1*2.1,-w1*1.4,time*.28));
    vec3 q2=vec3(cos(swirlAngle+w1*1.2)*5.8,sin(swirlAngle+w1*1.2)*5.8,lat*6.4+w2*1.8-time*.72);
    float silk=detail(q2);
    // Razor-thin luminous filaments twisting across deep abyssal sapphire troughs.
    float arc1=pow(max(0.,1.-abs(sin(swirlAngle*5.+w1*4.2+silk*1.8))),4.8);
    float arc2=pow(max(0.,1.-abs(w2*2.-1.)),5.5);
    float filament=clamp(arc1*.75+arc2*.62,0.,1.);
    // Polar crown glow brightens where jets erupt from the causal horizon.
    float polar=pow(abs(lat),3.6)*(.45+.55*w2);
    float depthShade=pow(viewCos,.55);
    vec3 abyss=vec3(.018,.048,.145);
    vec3 midSapphire=vec3(.12,.38,.82);
    vec3 pearl=vec3(.92,.97,1.);
    vec3 goldVein=vec3(1.,.82,.56);
    vec3 core=mix(abyss,midSapphire,smoothstep(.22,.82,w1*.55+w2*.45)*(.55+.45*depthShade));
    core+=mix(vec3(.38,.78,1.),pearl,smoothstep(.35,.88,silk))*filament*(.62+.75*depthShade);
    core+=goldVein*pow(arc2,2.2)*smoothstep(.35,.85,silk)*.55;
    core+=vec3(.65,.88,1.)*polar*.85;
    // Iridescent thin-film Fresnel dispersion hugging the exact causal horizon edge.
    float limb=pow(1.-viewCos,3.8);
    core+=mix(thinFilm(viewCos*1.4+w1*.55+time*.04),vec3(1.,.96,.90),.38)*limb*1.15;
    // Subtle dark vignette at grazing angle so the razor photon ring pops fiercely.
    c=core*(.88+.24*depthShade);
  }
  // Exact Einstein / photon ring with razor-thin chromatic prism dispersion.
  float gap=abs(b-crit);
  float ringSharp=exp(-gap/.018)*1.55;
  float ringSoft=exp(-gap/.085)*.62;
  float halo=exp(-gap/.56)*.14;
  float prismB=exp(-pow((b-crit-.045)/.042,2.));
  float prismC=exp(-pow((b-crit)/.035,2.));
  float prismG=exp(-pow((b-crit+.048)/.045,2.));
  vec3 prism=vec3(.22,.56,1.)*prismB+vec3(.94,.98,1.)*prismC+vec3(1.,.74,.42)*prismG;
  c=c*trans+light;
  c+=prism*(ringSharp*.52+ringSoft*.45)*trans;
  c+=mix(vec3(.66,.86,1.),vec3(1.,.95,.86),exp(-gap/.14))*(ringSharp*.48+halo)*trans;
  return c;
}
