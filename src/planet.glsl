varying vec3 localP;
uniform float time,kind;
uniform vec3 sunDir, axis;
float ridges(vec3 p){
  float n=0.,amp=.54;
  for(int i=0;i<5;i++){
    n+=amp*(1.-abs(noise3(p)*2.-1.));
    p=p.yzx*2.15+1.6;
    amp*=.49;
  }
  return n;
}
//__ORBITAL_SHADERS__
void main(){
  vec3 n=normalize(localP),view=normalize(-transpose(mat3(viewMatrix))*(modelViewMatrix*vec4(localP,1.)).xyz);
  float mu=dot(n,sunDir);
  float fres=1.-clamp(dot(view,n),0.,1.);
  vec3 p=n;
  // Keep solid geography locked to the same planetary frame as landing sites.
  float angle=kind==0.?time*.024:(kind==5.||kind==7.||kind==10.)?time*.013:0.;
  p.xz=mat2(cos(angle),sin(angle),-sin(angle),cos(angle))*p.xz;
  float f=fbm(p*4.);
  vec3 color=vec3(0.),emission=vec3(0.),rim=vec3(0.);
  if(kind==11.){
    shadePrism(n,p,view,sunDir,axis,time,f,fres,mu,color,emission,rim);
  } else if(kind==12.){
    shadeSelen(n,p,view,sunDir,axis,time,f,fres,mu,color,emission,rim);
  } else if(kind==5.){
    // 06.1 Stellar Surface: multi-scale convection granulation, magnetic sunspot
    // umbra/penumbra filaments, active chromospheric flares, and limb darkening.
    float macro=fbm(p*6.5+vec3(0.,time*.04,0.));
    float cell=ridges(p*38.+f*3.8+vec3(time*.09,-time*.07,time*.05));
    float micro=noise3(p*115.+cell*4.2+time*.22);
    float spots=fbm(p*9.2+2.6*f+vec3(time*.008,0.,0.));
    float umbra,penumbra;
    float flare=pow(max(0.,macro*cell),4.2)*smoothstep(.35,.72,spots);
    float granules=smoothstep(.22,.78,cell*.72+micro*.28);
    // Dark intergranular lanes and active regions drift with the star.
    vec3 gran=p*154.+(macro-.5)*3.+vec3(time*.14,0.,0.);
    float lane=abs(noise3(gran)-.49);
    float resolved=1.-smoothstep(.3,1.3,length(fwidth(gran)));
    granules=mix(granules,.22+.78*smoothstep(.018,.21,lane),.78*resolved);
    float flux=fbm(p*3.1+macro*.67);
    float field=spots+.42*(flux-.5)+.055*(micro-.5);
    umbra=smoothstep(.188,.266,field);
    penumbra=smoothstep(.245,.342,field);
    // Gentle solar limb darkening so Eos reads as a blazing flat solar disc, not a shaded 3D sphere.
    float limb=.62+.38*pow(max(.0,1.-fres),.55);
    vec3 coolSpot=vec3(.18,.048,.018);
    vec3 photo=mix(vec3(.96,.38,.085),vec3(1.22,.84,.48),granules);
    vec3 chromo=vec3(1.38,.60,.20)*flare*2.0;
    // Narrow fibrils fan out along the margins of cooler magnetic islands.
    float activity=exp(-abs(field-.33)*15.);
    float fibrils=noise3(p*64.+vec3(flux,macro,spots)*7.+time*.07);
    float faculae=activity*smoothstep(.34,.79,fibrils+.22*(cell-.5));
    photo*=.84+.20*macro+.14*granules;
    vec3 surface=mix(coolSpot,photo,mix(.34,1.,umbra)*(.58+.42*penumbra))+chromo;
    surface+=vec3(1.44,.78,.31)*faculae*(.35+.45*fres);
    surface*=.90+.10*smoothstep(.23,.71,flux);
    // Crisp bright solar edge corona rim flattens 3D spherical impression
    surface+=vec3(1.05,.62,.28)*pow(fres,2.8)*.36;
    surface+=vec3(1.,.62,.29)*exp(-abs(field-.34)*18.)*(.06+.32*fres);
    gl_FragColor=vec4(surface*(.16+1.04*limb),1.);
    return;
  }else if(kind==10.){
    shadeOchre(n,p,view,sunDir,axis,time,f,fres,mu,color,emission,rim);
  }else if(kind==9.){
    shadeRime(n,p,view,sunDir,axis,time,f,fres,mu,color,emission,rim);
  }else if(kind==6.||kind==16.){
    // 04.2 NEREID + 03.4 Ocean Rendering + 03.3 Cloud deck with surface shadows!
    float height=fbm(p*2.8+vec3(f,f*.34,0.)+8.)+.15*(ridges(p*18.)-.5);
    // Primarily deep ocean world with subtle submerged shelves & tiny volcanic archipelagos.
    bool living=kind==16.;
    float land=living?smoothstep(.473,.492,height):smoothstep(.545,.562,height);
    float slope=ridges(p*36.);
    float polar=smoothstep(.76,.93,abs(p.y)+.18*(f-.5));
    float shelf=smoothstep(.45,.548,height);
    vec3 deepSea=vec3(.005,.026,.068);
    vec3 shallow=vec3(.018,.22,.28);
    vec3 sea=mix(deepSea,shallow,shelf*.75);
    // Multi-scale animated wave normal perturbation for live ocean specular glints!
    float w1=noise3(p*68.+vec3(time*.35,0.,-time*.22));
    float w2=noise3(p*148.+vec3(-time*.55,time*.28,0.));
    vec3 waveN=normalize(n+vec3(w1-.5,w2-.5,(w1+w2-1.)*.5)*.065*(1.-land));
    vec3 terrain=mix(vec3(.042,.11,.052),vec3(.28,.19,.11),smoothstep(.56,.72,height+.14*(slope-.5)));
    terrain=mix(terrain,vec3(.82,.84,.82),smoothstep(.72,.82,height+.12*(slope-.5)));
    if(living){
      float wet=1.-smoothstep(.48,.64,height+.08*(slope-.5));
      terrain=mix(vec3(.25,.135,.066),vec3(.039,.145,.054),wet);
      float delta=abs(fbm(p*23.+f*4.)-.49);
      terrain=mix(terrain,vec3(.011,.082,.083),wet*(1.-smoothstep(.002,.021,delta)));
      sea=mix(vec3(.007,.033,.062),vec3(.028,.21,.17),smoothstep(.38,.49,height));
    }
    color=mix(mix(sea,terrain,land),vec3(.76,.85,.92),polar);
    // Swirling upper cloud deck + cyclone + subtle shadow cast onto the ocean below!
    vec3 air=p;
    float wind=.012*time+.15*sin(p.y*9.)+.26*(f-.5);
    air.xz=mat2(cos(wind),sin(wind),-sin(wind),cos(wind))*air.xz;
    vec3 stormAxis=normalize(vec3(.37,-.31,.91));
    float radius=length(air-stormAxis);
    float twist=4.2*exp(-radius*7.);
    air=air*cos(twist)+cross(stormAxis,air)*sin(twist)+stormAxis*dot(stormAxis,air)*(1.-cos(twist));
    float cloudA=fbm(air*5.4+1.9*fbm(air*12.+time*.016));
    float cloudSh=fbm((air+sunDir*.018)*5.4+1.9*fbm((air+sunDir*.018)*12.+time*.016));
    float eyeWall=exp(-abs(radius-.081)*28.);
    float cirrus=fbm(air*46.+cloudA*4.);
    // Transition to the local weather pass as the camera crosses the atmosphere.
    float airDistance=length(modelViewMatrix[3].xyz)/length(modelMatrix[0].xyz)-1.;
    float orbital=smoothstep(.00030,.0010,airDistance);
    float bands=fbm(air*135.+cirrus*2.9);
    float close=1.-smoothstep(.035,.19,airDistance);
    // Keep fine-scale weather off subpixel orbital targets.
    if(close>.001){
      float cells=fbm(air*421.+bands*2.);
      bands+=close*(cells-.5)*1.55;
      color*=1.+close*(cells-.5)*.48;
    }
    float coverage=smoothstep(.55,.88,cloudA+.26*(cirrus-.5)+.23*(bands-.5)+.19*eyeWall)
                  *.83*smoothstep(.022,.055,radius)*orbital;
    float shadowMask=1.-.55*orbital*smoothstep(.48,.74,cloudSh)*(1.-coverage*.5);
    // Subtle storm lightning inside dense convective cyclone cores.
    float bolt=pow(max(0.,sin(time*17.+p.x*41.)*cos(time*11.+p.z*29.)),24.)*smoothstep(.68,.84,cloudA)*(1.-smoothstep(-.2,.15,mu));
    color*=shadowMask;
    color=mix(color,vec3(.82,.86,.90)*(.82+.18*clamp(mu+.2,0.,1.)),coverage);
    // Ocean Fresnel reflection & crisp shimmering sun/disk specular glint.
    float fOcean=pow(1.-max(0.,dot(view,waveN)),4.2)*(1.-coverage)*(1.-land);
    color+=vec3(.12,.26,.48)*fOcean*smoothstep(-.25,.45,mu)*.85;
    float glint=pow(max(0.,dot(reflect(-sunDir,waveN),view)),110.);
    emission=vec3(1.,.82,.60)*2.4*glint*(1.-coverage)*(1.-land)*smoothstep(-.02,.28,mu);
    emission+=vec3(.62,.84,1.2)*bolt*1.6;
    if(living){
      float estuary=1.-smoothstep(.002,.019,abs(height-.484));
      emission+=vec3(.015,.38,.30)*estuary*(1.-coverage)*(1.-smoothstep(-.32,.08,mu))*
        smoothstep(.44,.72,bands)*(.63+.37*cos(time*1.5+f*10.));
    }
    rim=vec3(.075,.20,.43)*orbital*pow(fres,2.8)*smoothstep(-.32,.48,mu);
  }else if(kind==7.){
    float lat=dot(n,normalize(vec3(.36,.88,.29)));
    float shear=lat+.012*sin(35.*lat+f*7.)+.073*(f-.5);
    float gust=.18*sin(lat*12.)+.26*(f-.5);
    p.xz=mat2(cos(gust),sin(gust),-sin(gust),cos(gust))*p.xz;
    float storm=length((p-normalize(vec3(.9,.26,.23)))*vec3(1.,2.,1.));
    shear+=.047*exp(-storm*4.)*sin(storm*31.+f*6.);
    float bands=fbm(vec3(p.xz*2.3,shear*49.+time*.04));
    float crest=fbm(vec3(p.xz*26.,lat*95.)+bands*6.);
    float spiral=exp(-storm*5.)*sin(storm*61.+f*5.-time*.23);
    color=mix(vec3(.014,.046,.16),vec3(.15,.55,.63),smoothstep(.26,.64,bands+.16*spiral));
    color=mix(color,vec3(.87,.86,.75),smoothstep(.56,.82,bands+.35*(crest-.5)+spiral*.27));
    float haze=smoothstep(.73,.98,abs(lat)+.042*(crest-.5));
    color=mix(color,vec3(.37,.69,.8),.54*haze);
    color*=.78+.36*noise3(vec3(p.xz*8.,shear*180.+2.*crest));
    rim=vec3(.1,.31,.52)*pow(fres,3.)*smoothstep(-.35,.27,mu);
  }else if(kind==0.){
    // 04.1 AURELIA (Lyra): rich champagne/cream/bronze/ochre convective bands,
    // swirling giant anticyclone, subtle polar aurora veil, ring & moon shadows!
    float lat=dot(n,axis);
    float jet=.047*sin(lat*18.+.3*time)+.2*lat;
    p.xz=mat2(cos(jet),sin(jet),-sin(jet),cos(jet))*p.xz;
    float cyclone=length((p-vec3(.27,-.23,.94))*vec3(1.,2.2,1.));
    float flow=exp(-cyclone*7.)*3.2;
    float swirl=fbm(p*17.+f*4.+vec3(time*.03,lat*17.,flow*9.));
    float y=lat+.028*(f-.5)+.043*(swirl-.5)+.009*sin(cyclone*70.+time*.27)*flow;
    float bands=noise3(vec3(5.,y*16.,.2))*.72+noise3(vec3(1.,y*74.,3.))*.28;
    float foam=fbm(vec3(p.xz*43.,y*174.+swirl*6.));
    float front=clamp(bands*.9+.58*(foam-.44)+.36*(swirl-.5),0.,1.);
    color=mix(vec3(.042,.07,.095),vec3(.32,.43,.48),smoothstep(.1,.57,front));
    color=mix(color,vec3(.92,.78,.57),smoothstep(.55,.88,front));
    color*=.41+.32*foam;
    color=mix(color,vec3(.43,.2,.08),.67*exp(-cyclone*cyclone*80.));
    color*=moonLight(n,sunDir);
    float tilt=dot(axis,sunDir);
    float shadow=-lat/(abs(tilt)<.0001?.0001:tilt);
    float rad=length(n+sunDir*shadow);
    float width=fwidth(rad);
    if(shadow>0. && rad<2.26)color*=.18+.82*exp(-ringDepth(rad,width)/max(.08,abs(tilt)));
    // Subtle shimmering polar aurora oval on the dark high-latitude limbs.
    float curtain=atan(n.z,n.x);
    float arc=abs(lat)-.846+.02*(swirl-.5)+.01*sin(curtain*8.+time*.13);
    float aurX=arc/.024;
    float aurBand=exp(-aurX*aurX);
    float aurWave=smoothstep(.35,.85,noise3(vec3(p.xz*11.,time*.28)));
    emission=mix(vec3(.12,.58,.48),vec3(.24,.56,.92),aurWave)*aurBand*aurWave*.25*(1.-smoothstep(-.35,.25,mu))
      *(.48+.52*noise3(vec3(n.xz*73.,time*.24)));
    rim=vec3(.26,.48,.76)*pow(fres,2.9)*smoothstep(-.4,.52,mu);
  } else if(kind==1.){
    // 04.3 VULCAN (Cinder): fractured basalt crust, glowing multi-tier magma canyons,
    // incandescent inner rifts, and drifting fiery ash haze.
    vec3 plate=p*4.1+f*1.75;
    float fissure=abs(fbm(plate)-.52);
    float stone=ridges(p*30.+f*2.2);
    float lava=1.-smoothstep(.008,.075,fissure+.026*(stone-.52));
    float vein=exp(-abs(noise3(p*21.+stone*.92)-.52)*44.);
    float pulse=fbm(p*6.4+time*.075);
    float ash=smoothstep(.42,.82,fbm(p*8.5-vec3(0.,time*.04,0.)));
    color=mix(vec3(.020,.013,.011),vec3(.36,.20,.12),stone*stone);
    color=mix(color,vec3(.08,.045,.035),ash*.38);
    emission=vec3(1.,.11,.006)*(lava*.62+vein*.22)*pulse*1.9;
    emission+=vec3(2.2,.68,.12)*pow(lava,4.5)*smoothstep(.18,.62,pulse);
    rim=vec3(1.,.18,.025)*pow(fres,3.6)*(.45+.35*ash);
  } else if(kind>=13.){
    // Vesta's ice fractures, Thallo's ferric scarps and Eira's graphite ridges.
    float ridge=ridges(p*9.+f*1.8);
    float scree=fbm(p*51.+ridge*2.);
    float fracture=abs(noise3(p*8.+ridge*.83)-.51);
    float line=1.-smoothstep(.0,.015+fwidth(fracture),fracture);
    if(kind==13.){
      color=mix(vec3(.12,.17,.22),vec3(.75,.82,.89),smoothstep(.42,.82,ridge+.18*(scree-.5)));
      color*=1.-line*.55;
      emission=vec3(.18,.35,.55)*pow(max(0.,dot(reflect(-sunDir,n),view)),48.)*scree;
    }else if(kind==14.){
      float layer=.5+.5*sin(p.y*68.+ridge*13.);
      color=mix(vec3(.105,.055,.033),vec3(.55,.32,.16),.6*ridge+.4*layer);
      color=mix(color,vec3(.75,.69,.65),smoothstep(.65,.84,scree+.17*ridge));
    }else{
      color=mix(vec3(.016,.018,.024),vec3(.23,.25,.29),ridge*ridge);
      color+=vec3(.10,.12,.15)*line*scree;
    }
    color*=.54+.8*scree;
  } else {
    float mountains=ridges(p*11.+f*1.45);
    float frost=fbm(p*37.+mountains*2.);
    color=mix(vec3(.045,.037,.036),vec3(.6,.52,.45),mountains*frost);
    if(kind==4.){
      float basalt=fbm(p*21.+mountains*1.6);
      float scar=abs(dot(p,normalize(vec3(.39,.84,.04)))+.06*(basalt-.5));
      float veins=exp(-abs(noise3(p*8.+mountains*.83)-.56)*59.);
      color=mix(vec3(.014,.019,.027),vec3(.31,.28,.21),smoothstep(.19,.62,basalt*mountains));
      color+=vec3(.29,.27,.25)*exp(-23.*scar)*frost;
      emission=vec3(.23,.44,.54)*veins*exp(-10.*scar);
      rim=mix(vec3(.045,.127,.22),vec3(1.,.75,.48),smoothstep(-.4,.28,mu))*pow(fres,4.);
    }
    if(kind==3.){
      // Pressure bands cut across older, refrozen rafts.
      float raft=fbm(p*8.+f*.72);
      float dust=fbm(p*91.+mountains*1.6);
      float shear=raft*.43+.12*frost+.052*dust;
      // Tidal faults follow arcs of tilted small circles on the globe.
      float u=dot(p,vec3(3.,1.8,-1.7))+shear+f;
      float v=dot(p,vec3(-1.6,5.3,.72))+.7*shear;
      float vein=abs(fract(u)-.5);
      float scar=min(vein,1.7*abs(fract(v)-.5)+.095*smoothstep(.44,.67,raft));
      float split=.012/(.012+fwidth(scar))*exp(-scar*83.);
      float shelf=smoothstep(.34,.72,.19*mountains+.45*raft+frost*.24+dust*.19);
      color=mix(vec3(.012,.059,.11),vec3(.88,.96,1.),shelf);
      color*=.26+.51*mountains+.59*dust;
      color*=1.-.83*exp(-scar*22.);
      color+=vec3(.38,.51,.58)*exp(-abs(vein-.034)*118.)*raft;
      float fissure=.11+.93*smoothstep(.34,.69,f);
      emission=vec3(.055,.64,1.)*fissure*(split+.14*exp(-scar*21.));
      rim=vec3(.11,.38,.63)*pow(fres,4.)+vec3(.6,.95,1.)*pow(fres,14.)*smoothstep(-.3,.5,mu);
    }
  }
  float diffuse=pow(max(0.,mu),.8);
  vec3 light=kind==3.?vec3(.67,.84,1.3):vec3(1.2,.92,.72);
  if(kind>=6.)light=vec3(.96,.85,.77);
  if(kind==11.)light=vec3(.72,.90,1.32);
  color*=light*diffuse+vec3(.024,.038,.071);
  gl_FragColor=vec4(color+emission+rim,1.);
}
