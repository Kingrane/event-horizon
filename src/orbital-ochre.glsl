// Orbital material for Ochre (kind 10). Owned by the Ochre flight profile.
void shadeOchre(in vec3 n,in vec3 p,in vec3 view,in vec3 sunDir,in vec3 axis,in float time,in float f,in float fres,inout float mu,out vec3 color,out vec3 emission,out vec3 rim){
  color=vec3(0.);emission=vec3(0.);rim=vec3(0.);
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
}
