// Integrate the equatorial wind only inside its finite emitting slab.
// The rotation axis stays fixed while the inclined magnetic poles sweep.
vec3 vesperWind(vec3 ray,vec3 spin,float d,float r,float limit){
  if(r>=10.)return vec3(0.);
  float chord=sqrt(100.-r*r);
  float lo=max(0.,d-chord),hi=min(limit,d+chord);
  float slope=dot(ray,spin),height=dot(eye,spin);
  if(abs(slope)>.0001){
    float mid=-height/slope,halfSpan=2.3/abs(slope);
    lo=max(lo,mid-halfSpan);
    hi=min(hi,mid+halfSpan);
  }
  if(hi<=lo)return vec3(0.);
  float stepSize=(hi-lo)/14.;
  vec3 light=vec3(0.);
  for(int i=0;i<14;i++){
    vec3 p=eye+ray*(lo+(float(i)+.5)*stepSize);
    float h=dot(spin,p);
    vec3 radial=p-spin*h;
    float rho=length(radial);
    if(rho<1.12)continue;
    vec3 n=radial/rho;
    float swirl=detail(n*3.1+vec3(rho*.34-time*.32,h*.67,0.));
    float layer=h+.31*(swirl-.5)+.095*sin(1.7*rho-time*1.6+n.x*3.);
    float spread=.19+.053*rho;
    float sheet=exp(-layer*layer/(spread*spread+.07*stepSize*stepSize*slope*slope));
    float shock=rho+(swirl-.5)*.81;
    float crest=exp(-abs(shock-3.85)*2.9)+.43*exp(-abs(shock-6.1)*1.6);
    float wave=.5+.5*cos(shock*5.2-time*4.3+n.z*2.);
    float intensity=sheet*(.04+crest)*(.26+wave*wave)*swirl*swirl;
    intensity*=smoothstep(1.12,2.5,rho)*(1.-smoothstep(7.,10.,rho));
    float approach=clamp(.5-.5*dot(ray,n),0.,1.);
    light+=mix(vec3(.39,.21,.38),vec3(.11,.53,.85),approach)*intensity*(.44+1.9*approach);
  }
  return light*stepSize*(.62+.38*abs(slope));
}
vec3 vRot(vec3 v,vec3 k,float a){           // поворот Родрига
  return v*cos(a)+cross(k,v)*sin(a)+k*dot(k,v)*(1.-cos(a));
}

vec3 vesper(vec3 ray){
  const float R=.97;                         // видимый радиус звезды
  const float U=.32;                         // компактность rs/R (сила GR-эффектов)

  // --- геометрия пульсара: магнитная ось наклонена к оси вращения и вращается вместе с корой
  float w=time*1.3;
  vec3 spin=normalize(vec3(.44,1.,.36));
  vec3 mag0=normalize(spin+normalize(cross(spin,vec3(0,0,1)))*.75);  // наклон ≈37°
  vec3 axis=vRot(mag0,spin,w);
  vec3 e=normalize(eye);

  float d=dot(ray,-eye);
  float r=length(cross(ray,eye));
  float gap=max(0.,r-R);

  // «маяк»: вспышка, когда луч смотрит в сторону наблюдателя
  float beat=smoothstep(.1,.8,abs(dot(axis,e)));

  // --- гравитационная линза: берём фон из направления, смещённого к звезде
  vec3 pr=-e-ray*dot(-e,ray);
  vec3 skyDir=normalize(ray+normalize(pr+1e-5)*(.16/max(.5,r))*smoothstep(0.,2.,d));

  vec3 c=skyColor(skyDir)*vec3(.52,.79,1.3);
  float nebula=fbm(skyDir*5.7+vec3(3.,.5,1.));
  float dust=detail(skyDir*34.+nebula*6.);
  float gas=exp(-abs(skyDir.y+skyDir.x*.35-.03+nebula*.5)*3.);
  c+=mix(vec3(.24,.065,.37),vec3(.035,.31,.48),dust)*gas*pow(nebula,3.);

  float limit=1e5;
  if(d>0.){
    if(r<R){
      limit=d-sqrt(R*R-r*r);
      vec3 n=normalize(eye+ray*limit);
      float mu=max(dot(n,-ray),0.);

      // GR-аппроксимация Белоборова: видна больше половины поверхности,
      // детали у лимба сжимаются
      float cp=clamp(1.-(1.-dot(n,e))/(1.-U),-1.,1.);
      vec3 m=e*cp+normalize(n-e*dot(n,e)+1e-5)*sqrt(1.-cp*cp);
      vec3 b=vRot(m,spin,-w);                 // система координат коры

      float spot=pow(abs(dot(b,mag0)),60.);   // горячие полярные пятна
      float cell=fbm(b*6.);                   // мягкие вариации температуры
      float ld=(1.+2.06*mu)/3.06;             // потемнение к краю (электронное рассеяние)
      vec3 v=cross(spin,m)*.25;               // допплеровское усиление от вращения
      float dop=pow(max(.2,1.+dot(v,-ray)),3.);

      c=vec3(.55,.8,1.3)*(1.3+.6*cell)*ld*dop;
      c+=vec3(.85,1.,1.2)*spot*(2.+3.*beat)*ld;
    }else{
      c+=vec3(.3,.65,1.)*(.5*exp(-gap*5.)+.08*exp(-gap*.5))*(.85+.3*beat);
    }
    c+=vec3(.55,.84,1.)*.3*exp(-abs(r-R)*45.);   // тонкий ореол края
  }
  c+=vesperWind(ray,spin,d,r,limit);

  // --- джеты: интеграция по конечному отрезку луча
  float k=dot(axis,ray);
  float sin2=max(1e-5,1.-k*k);
  float closest=(dot(axis,eye)*k+d)/sin2;
  float end=min(limit,d+36.);
  if(end>0.){
    float centre=clamp(closest,0.,end);
    vec3 q=eye+ray*centre;
    float width=.07+abs(dot(axis,q))*.045;
    float span=min(32.,4.8*width/sqrt(sin2));
    float lo=max(0.,centre-span),hi=min(end,centre+span);
    if(length(cross(axis,q))<width*8.){
      float dt=(hi-lo)/10.;
      vec3 beam=vec3(0.);
      for(int i=0;i<10;i++){
        vec3 p=eye+ray*(lo+(float(i)+.5)*dt);
        float z=abs(dot(axis,p));
        float jw=.07+z*.045;
        float x=length(cross(p,axis))/jw;
        float knot=noise3(p*2.-axis*sign(dot(axis,p))*time*2.7);
        float pulse=.5+.5*sin(w*4.-max(0.,z-R)*2.3);
        float jet=(exp(-x*1.8)+.35*exp(-x*x*.25))*(.6+knot*1.6)*smoothstep(.74,1.05,z);
        vec3 glow=(vec3(.1,.35,1.)+vec3(.6,.85,1.)*exp(-x*x*2.))*jet*(.5+.6*pulse+.8*beat);
        beam+=glow*exp(-z*.12)*dt/jw;
      }
      c+=beam/(1.+.23*beam.b);
    }
  }
  return c;
}
// Advect the last exterior light on a family of bent cylindrical shells.
// A ray at radius r meets each shell at a different optical travel time.
// Bound highlights from the recorded disc before they are sampled along
// many moving paths. Otherwise a single HDR knot floods the entire tunnel.
vec3 tunnelLight(vec2 st){
  vec3 c=texture2D(archive,st).rgb;
  return c/(1.+.58*max(c.x,max(c.y,c.z)));
}
vec3 passage(vec2 uv,float progress){
  float t=progress*13.8;
  float motion=mix(1.,.28,reduced);
  float unroll=smoothstep(.35,.91,progress);
  float pull=smoothstep(.09,.47,progress);
  vec2 bend=motion*vec2(sin(t*.83),cos(t*.68))*.12;
  vec2 p=uv+bend*.55*(1.-opening);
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
    float lum=(.0045/(ridge+.035)+.029*pow(skin,5.))*smoothstep(.06,.32,rho);
    vec2 memory=.5+vec2(.285,.11)*d*(.8+.28*flow)+vec2(.0,.032*cos(phaseZ));
    vec3 inherited=tunnelLight(clamp(memory,.003,.997));
    vec3 starlight=skyColor(normalize(vec3(d*.64,sin(depth*.4)+.3)));
    vec3 scatter=mix(vec3(.18,.27,.54),vec3(.87,.64,.38),flow);
    vec3 color=mix(scatter,inherited*1.3,.57)+starlight*3.;
    c+=color*lum*(.48+skin);
  }
  float seam=noise3(vec3(dir*180.,t*.11));
  float fibers=pow(seam,10.)*smoothstep(.065,.39,r);
  vec3 matter=tunnelLight(.5+vec2(.27,.105)*dir);
  c+=mix(vec3(.6,.81,1.),matter,.53)*fibers*(1.3+.7*cos(spin));
  float crest=abs(rho-mix(1.37,.032,pull)-.019*(1.-pull)*sin(4.*a+advance));
  c+=vec3(.92,.67,.39)*.004/(crest+.009)*(1.-unroll)*(1.-smoothstep(.72,1.,pull));
  float twist=a+spin*.6;
  vec2 slice=vec2(cos(twist),sin(twist));
  vec3 fromDisk=tunnelLight(.5+slice*vec2(.31,.14)*(1.+.21*sin(z*1.6-advance)));
  float stream=noise3(vec3(slice*7.,z*.29-advance*.55));
  c+=fromDisk*pow(stream,4.)*smoothstep(.024,.27,rho)*1.9;
  c+=vec3(.45,.65,1.)*pow(seam,10.)*.65;
  // Light returns from the edge of the captured field, after the dark drift.
  float arrival=smoothstep(.154,.38,progress+.061*smoothstep(.0,.9,r));
  // Light from the axial ribs takes over from the spinning sky.
  vec2 spine=p/max(.025,rho);
  float ribs=noise3(vec3(spine*56.,2.));
  float reveal=smoothstep(.35,.76,progress);
  vec3 bronze=mix(vec3(.24,.27,.31),vec3(1.,.72,.42),ribs);
  c=mix(c,c*bronze*1.25+bronze*pow(ribs,6.)*.4,reveal);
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
