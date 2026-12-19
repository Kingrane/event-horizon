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
  if(kind==0.){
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
    float shadow=-lat/dot(axis,sunDir);
    float rad=length(n+sunDir*shadow);
    if(shadow>0.)color*=1.-.7*smoothstep(1.23,1.35,rad)*(1.-smoothstep(2.,2.24,rad));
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
  color*=light*diffuse+vec3(.024,.038,.071);
  gl_FragColor=vec4(color+emission+rim,1.);
}
