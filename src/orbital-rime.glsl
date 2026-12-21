// Orbital material for Rime (kind 9). Owned by the Rime flight profile.
void shadeRime(in vec3 n,in vec3 p,in vec3 view,in vec3 sunDir,in vec3 axis,in float time,in float f,in float fres,inout float mu,out vec3 color,out vec3 emission,out vec3 rim){
  color=vec3(0.);emission=vec3(0.);rim=vec3(0.);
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
}
