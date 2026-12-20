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
  vec3 n=normalize(localP),view=normalize(cameraPosition-(modelMatrix*vec4(localP,1.)).xyz);
  float mu=dot(n,sunDir);
  float fres=1.-clamp(dot(view,n),0.,1.);
  vec3 p=n;
  float angle=time*(kind==0.?.024:.013);
  p.xz=mat2(cos(angle),sin(angle),-sin(angle),cos(angle))*p.xz;
  float f=fbm(p*4.);
  vec3 color=vec3(0.),emission=vec3(0.),rim=vec3(0.);
  if(kind==5.){
    float cell=fbm(p*54.+f*5.+time*.17);
    float spots=fbm(p*10.+2.5*f);
    float penumbra=smoothstep(.22,.38,spots+.1*(cell-.5));
    float granules=smoothstep(.28,.65,cell);
    float limb=.14+.86*pow(1.-fres,1.15);
    vec3 surface=mix(vec3(1.,.26,.045),vec3(1.,.64,.27),granules);
    gl_FragColor=vec4(surface*limb*(.21+penumbra*(1.15+2.9*granules)),1.);
    return;
  }
  if(kind==6.){
    // Wind and ocean surface rotate at different speeds.
    float height=fbm(p*2.7+vec3(f,f*.34,0.)+8.)+.16*(ridges(p*18.)-.5);
    float land=smoothstep(.493,.505,height);
    float slope=ridges(p*34.);
    float polar=smoothstep(.78,.93,abs(p.y)+.2*(f-.5));
    vec3 sea=mix(vec3(.003,.028,.084),vec3(.012,.29,.27),smoothstep(.42,.51,height));
    vec3 terrain=mix(vec3(.034,.12,.046),vec3(.33,.21,.103),smoothstep(.53,.71,height+.16*(slope-.5)));
    terrain=mix(terrain,vec3(.86,.85,.77),smoothstep(.69,.78,height+.15*(slope-.5)));
    color=mix(mix(sea,terrain,land),vec3(.75,.85,.93),polar);
    vec3 air=p;
    float wind=.008*time+.21*sin(p.y*8.)+.45*(f-.5);
    air.xz=mat2(cos(wind),sin(wind),-sin(wind),cos(wind))*air.xz;
    float cloud=fbm(air*6.+1.8*fbm(air*13.+time*.014));
    float coverage=smoothstep(.515,.725,cloud)*.89;
    color=mix(color,vec3(.74,.805,.85),coverage);
    float glint=pow(max(0.,dot(reflect(-sunDir,n),view)),95.);
    emission=vec3(1.,.78,.53)*2.1*glint*(1.-coverage)*(1.-land)*smoothstep(.0,.24,mu);
    rim=vec3(.16,.42,.85)*pow(fres,2.7)*smoothstep(-.32,.45,mu);
  }else if(kind==7.){
    float lat=dot(n,normalize(vec3(.36,.88,.29)));
    float shear=lat+.017*sin(35.*lat+f*7.)+.12*(f-.5);
    float storm=length((p-normalize(vec3(.9,.26,.23)))*vec3(1.,2.,1.));
    float bands=fbm(vec3(p.xz*4.,shear*48.+time*.04));
    float crest=fbm(vec3(p.xz*26.,lat*95.)+bands*6.);
    float spiral=exp(-storm*5.)*sin(storm*61.+f*5.-time*.23);
    color=mix(vec3(.014,.046,.16),vec3(.15,.55,.63),smoothstep(.26,.64,bands+.16*spiral));
    color=mix(color,vec3(.87,.86,.75),smoothstep(.56,.82,bands+.35*(crest-.5)+spiral*.27));
    rim=vec3(.1,.31,.52)*pow(fres,3.)*smoothstep(-.35,.27,mu);
  }else if(kind==0.){
    float lat=dot(n,axis);
    float jet=.047*sin(lat*18.+.3*time)+.2*lat;
    p.xz=mat2(cos(jet),sin(jet),-sin(jet),cos(jet))*p.xz;
    float cyclone=length((p-vec3(.27,-.23,.94))*vec3(1.,2.2,1.));
    float flow=exp(-cyclone*7.)*3.;
    float swirl=fbm(p*17.+f*4.+vec3(time*.03,lat*17.,flow*9.));
    float y=lat+.028*(f-.5)+.043*(swirl-.5)+.009*sin(cyclone*70.+time*.27)*flow;
    float bands=noise3(vec3(5.,y*16.,.2))*.75+noise3(vec3(1.,y*74.,3.))*.25;
    float foam=fbm(vec3(p.xz*43.,y*174.+swirl*6.));
    float front=clamp(bands*.9+.57*(foam-.44)+.35*(swirl-.5),0.,1.);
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
    rim=vec3(.19,.42,.71)*pow(fres,3.)*smoothstep(-.4,.51,mu);
  } else if(kind==1.){
    vec3 plate=p*4.3+f*1.65;
    float fissure=abs(fbm(plate)-.53);
    float stone=ridges(p*27.+f*2.);
    float lava=1.-smoothstep(.008,.065,fissure+.025*(stone-.53));
    float vein=exp(-abs(noise3(p*19.+stone*.87)-.52)*46.);
    float pulse=fbm(p*6.+time*.06);
    color=mix(vec3(.018,.012,.011),vec3(.33,.19,.12),stone*stone);
    emission=vec3(1.,.092,.004)*(lava*.52+vein*.18)*pulse*1.8;
    emission+=vec3(1.9,.52,.085)*pow(lava,5.)*smoothstep(.22,.62,pulse);
    rim=vec3(1.,.135,.018)*pow(fres,4.)*.52;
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
  color*=light*diffuse+vec3(.024,.038,.071);
  gl_FragColor=vec4(color+emission+rim,1.);
}
