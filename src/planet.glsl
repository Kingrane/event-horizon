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
    // Opal (Vesper prismatic world): terraced volcanic obsidian, oxidized emerald-verdigris
    // and burnished liquid-gold/copper crystal veins glowing under cold pulsar light.
    float strata=fbm(p*3.4+f*1.4)*5.2;
    float stepF=smoothstep(.15,.22,fract(strata));
    float terrace=(floor(strata)+stepF)/5.2;
    float crack=abs(noise3(p*11.+f*2.2)-.5);
    float facet=ridges(p*19.+terrace*3.1);
    float sheen=.5+.5*sin(terrace*16.+dot(n,view)*6.5+f*4.);
    vec3 obsidian=vec3(.012,.016,.024);
    vec3 verdigris=vec3(.028,.22,.20);
    vec3 copper=vec3(.48,.25,.085);
    vec3 gold=vec3(.78,.60,.28);
    color=mix(obsidian,verdigris,smoothstep(.32,.84,facet*.7+sheen*.3));
    color=mix(color,copper,smoothstep(.60,.94,sheen)*stepF*.78);
    color+=gold*pow(max(0.,dot(reflect(-sunDir,n),view)),32.)*stepF*.48;
    emission=mix(vec3(.05,.62,.58),vec3(.82,.52,.18),sheen)*exp(-crack*64.)*.68;
    rim=mix(vec3(.08,.60,.58),vec3(.76,.54,.24),sheen)*pow(fres,3.2)*(.32+.45*smoothstep(-.2,.4,mu));
  } else if(kind==12.){
    // Selen (Nereid moon): crisp pearl-silver cratered regolith with dark maria basins.
    float maria=smoothstep(.36,.68,fbm(p*2.6+vec3(2.4,-1.2,0.8)));
    float crater=ridges(p*14.+f*1.6);
    float dust=fbm(p*42.+crater*1.8);
    color=mix(vec3(.18,.20,.23),vec3(.66,.68,.71),maria*.62+crater*.28+dust*.18);
    color=mix(color,vec3(.88,.89,.86),smoothstep(.68,.92,crater*dust+.2*maria));
    rim=vec3(.32,.52,.78)*pow(fres,3.5)*smoothstep(-.25,.35,mu);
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
    float limb=.12+.88*pow(max(.0,1.-fres),.85);
    vec3 coolSpot=vec3(.095,.023,.009);
    vec3 photo=mix(vec3(.92,.28,.045),vec3(1.18,.78,.42),granules);
    vec3 chromo=vec3(1.35,.55,.16)*flare*2.2;
    // Narrow fibrils fan out along the margins of cooler magnetic islands.
    float activity=exp(-abs(field-.33)*15.);
    float fibrils=noise3(p*64.+vec3(flux,macro,spots)*7.+time*.07);
    float faculae=activity*smoothstep(.34,.79,fibrils+.22*(cell-.5));
    photo*=.79+.27*macro+.19*granules;
    vec3 surface=mix(coolSpot,photo,mix(.06,1.,umbra)*(.38+.62*penumbra))+chromo;
    surface+=vec3(1.44,.78,.31)*faculae*(.43+.64*fres);
    surface*=.87+.13*smoothstep(.23,.71,flux);
    // Slight warm crimson chromospheric rim around the limb!
    surface+=vec3(.95,.22,.05)*pow(fres,3.2)*.48;
    surface+=vec3(1.,.62,.29)*exp(-abs(field-.34)*18.)*(.06+.42*fres);
    gl_FragColor=vec4(surface*(.085+1.19*limb),1.);
    return;
  }else if(kind==10.){
    vec3 axisGas=normalize(vec3(.18,1.,-.24));
    float latitude=dot(p,axisGas);
    // Opposing jets carry long ammonia streaks past two asymmetric vortices.
    float wind=.15*sin(latitude*17.)+.043*sin(latitude*41.)+.02*sin(.55*time+latitude*38.);
    vec3 q=p*cos(wind)+cross(axisGas,p)*sin(wind)+axisGas*latitude*(1.-cos(wind));
    float wall=0.,eyeStorm=0.;
    for(int i=0;i<2;i++){
      vec3 centre=i==0?normalize(vec3(.96,-.26,-.1)):normalize(vec3(.74,.57,.34));
      vec3 delta=q-centre;
      float radius=length(delta+axisGas*dot(axisGas,delta)*.85)*(i==0?1.:1.65);
      float spin=(i==0?1.:-1.)*2.35*exp(-radius*radius*15.);
      q=q*cos(spin)+cross(centre,q)*sin(spin)+centre*dot(centre,q)*(1.-cos(spin));
      wall+=exp(-abs(radius-.19)*35.);
      eyeStorm+=exp(-radius*radius*80.);
    }
    float lat=dot(q,axisGas);
    float curl=fbm(q*13.+f*3.4);
    float stream=lat+.065*(curl-.5)+.017*(fbm(q*38.+curl*4.)-.5);
    float deck=fbm(vec3(q.xz*4.,stream*72.));
    float silk=fbm(vec3(q.xz*32.,stream*380.+2.*deck));
    float stripes=.46+.23*sin(stream*21.)+.12*cos(stream*39.)+.64*(deck-.5)+.42*(silk-.5);
    vec3 base=mix(vec3(.083,.029,.017),vec3(.63,.24,.082),smoothstep(.06,.59,stripes));
    base=mix(base,vec3(.83,.68,.45),smoothstep(.52,.78,stripes));
    base=mix(base,vec3(.19,.185,.21),smoothstep(.68,.89,abs(latitude)+.16*(deck-.5)));
    float high=smoothstep(.57,.81,deck+.26*wall+.25*(silk-.5));
    float shade=fbm(vec3(q.xz*4.+sunDir.xz*.08,stream*72.+dot(sunDir,axisGas)*.49));
    color=mix(base*(1.-.44*smoothstep(.57,.81,shade)),vec3(.76,.71,.61),high);
    color=mix(color,vec3(.26,.061,.018),eyeStorm*.84)*(.7+.43*silk);
    rim=vec3(.63,.41,.23)*pow(fres,3.8)*smoothstep(-.24,.31,mu);
  }else if(kind==9.){
    // Intersecting generations of faults expose older oxide deposits.
    vec3 plate=p*3.2+vec3(f,.35*f,0.)+.19*fbm(p*17.);
    float salt=fbm(plate*2.7);
    float rock=ridges(plate*7.);
    float seam=abs(noise3(plate+salt*.54)-.48);
    float rift=abs(noise3(plate.zxy*2.6+rock*.27)-.54);
    float gap=min(seam,rift*2.7);
    float aa=max(.001,fwidth(gap));
    float basin=smoothstep(.33,.56,salt+.14*(rock-.65));
    float rust=exp(-gap*14.)*(.25+.75*basin);
    vec3 crust=mix(vec3(.085,.124,.16),vec3(.83,.86,.81),basin);
    color=mix(crust,vec3(.38,.095,.028),rust)*(.47+.79*rock);
    color*=1.-.84*(1.-smoothstep(.002,.011+aa,gap))*.011/(.011+aa);
    float footprint=length(fwidth(n));
    float nearDetail=1.-smoothstep(.00006,.0008,footprint);
    if(nearDetail>0.){
      float hills=fbm(n*320.+salt*3.);
      float scree=fbm(n*2400.+hills*2.);
      float ravine=abs(noise3(n*660.+scree*.47)-.48);
      color*=mix(vec3(1.),mix(vec3(.44,.31,.25),vec3(1.38),smoothstep(.21,.76,hills+.37*(scree-.5))),nearDetail);
      color*=1.-.49*nearDetail*exp(-ravine*24.);
    }
    // A broad glint and directional relief stay coherent at orbital speed.
    vec3 along=sunDir-n*mu;
    float fall=(salt-fbm(plate*2.7+along*.028));
    mu+=clamp(fall*1.35,-.1,.1)*smoothstep(-.08,.22,mu);
    emission=vec3(.32,.44,.53)*pow(max(0.,dot(reflect(-sunDir,n),view)),28.)*basin*smoothstep(0.,.21,mu);
    rim=vec3(.11,.18,.27)*pow(fres,5.)*smoothstep(-.12,.4,mu);
  }else if(kind==6.){
    // 04.2 NEREID + 03.4 Ocean Rendering + 03.3 Cloud deck with surface shadows!
    float height=fbm(p*2.8+vec3(f,f*.34,0.)+8.)+.15*(ridges(p*18.)-.5);
    // Primarily deep ocean world with subtle submerged shelves & tiny volcanic archipelagos.
    float land=smoothstep(.545,.562,height);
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
      float crack=abs(fbm(p*6.+f)-.48);
      color=mix(vec3(.029,.095,.16),vec3(.84,.95,1.),smoothstep(.12,.69,frost+.54*(mountains-.6)));
      emission=vec3(.07,.55,.72)*exp(-crack*122.)*smoothstep(.37,.69,f);
      rim=vec3(.16,.42,.67)*pow(fres,3.);
    }
  }
  float diffuse=pow(max(0.,mu),.8);
  vec3 light=kind==3.?vec3(.67,.84,1.3):vec3(1.2,.92,.72);
  if(kind>=6.)light=vec3(.96,.85,.77);
  if(kind==11.)light=vec3(.72,.90,1.32);
  color*=light*diffuse+vec3(.024,.038,.071);
  gl_FragColor=vec4(color+emission+rim,1.);
}
