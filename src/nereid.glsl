// Near-field aerial perspective on Nereid & Vela. All distances in kilometres.
// Original 4862cae clouds & soft haze WITH real terrainDepth occlusion so clouds
// physically drift in front of distant peaks and behind close ridges.
varying vec2 uv0;
uniform mat3 frame;
uniform vec2 plane,clip;
uniform sampler2D terrainDepth;
uniform vec3 zenith, sun, anchor;
uniform float height, radiusKm, fade, weather;

float density(vec3 p,float h){
  float column=noise3(p*.25);
  vec3 q=p+vec3(0.,0.,h*.46);
  float body=noise3(q)*.55+noise3(q.yzx*2.+3.1)*.28+noise3(q.zxy*4.-3.7)*.17;
  float profile=smoothstep(1.34,1.79,h)*(1.-smoothstep(2.35,3.98,h));
  float erosion=noise3(q*8.+body*3.);
  return smoothstep(.49,.73,body+.40*(column-.5)+weather+.235*(erosion-.5)-.38*(1.-profile))*profile;
}
void main(){
  vec3 rd=frame*normalize(vec3((2.*uv0-1.)*plane,-1.));
  float up=dot(zenith,rd),elev=dot(zenith,sun),cosSun=dot(rd,sun);
  float day=smoothstep(-.116,.23,elev);
  float sunlit=smoothstep(-.068,.13,elev);
  float dusk=exp(-abs(elev+.012)*10.);
  float forward=pow(max(0.,cosSun),5.);
  float horizon=exp(-abs(up)*5.);
  // Stable small root of the sea-level sphere intersection.
  float r=radiusKm+height;
  float det=r*r*up*up-height*(r+radiusKm);
  float ground=up<0. && det>=0.?height*(r+radiusKm)/max(.001,sqrt(max(det,0.))-r*up):1e6;
  // Depth from the terrain pass keeps foreground mountain silhouettes clear while
  // letting low clouds naturally wrap IN FRONT OF distant peaks!
  float z=texture2D(terrainDepth,uv0).r;
  if(z<1.){
    float depth=clip.x*clip.y/(clip.x+(1.-z)*(clip.y-clip.x));
    ground=min(ground,.01*depth*length(vec3((2.*uv0-1.)*plane,1.)));
  }
  float thickness=exp(-height*.098);
  float through=ground<1.e5?1.-exp(-ground*.0085):1.;
  float haze=mix(thickness,1.,smoothstep(.0,.08,-up))*through;
  float extinction=1.-exp(-haze*(.68+1.02*day+1.05*horizon));
  vec3 sky=mix(vec3(.015,.095,.257),vec3(.19,.36,.56),pow(horizon,.65));
  sky*=day*(.81+.22*cosSun*cosSun);
  sky+=vec3(.004,.009,.023)*(1.-day);
  sky+=vec3(1.,.26,.055)*dusk*(.13+.95*forward)*(.04+.96*horizon);
  sky+=vec3(1.,.82,.56)*(.064*forward+.19*pow(max(0.,cosSun),38.))*sunlit;
  vec3 rgb=sky*extinction;
  // Intersect a finite weather layer. Bound grazing rays to avoid banding.
  float slope=abs(up)<.00001?.00001:up;
  float a=(1.34-height)/slope,b=(4.-height)/slope;
  float entry=max(0.,min(a,b));
  float stop=min(max(a,b),entry+36.);
  float alpha=0.;
  vec3 clouds=vec3(0.);
  if(stop>entry&&entry<min(125.,ground)){
    float ds=(stop-entry)/10.;
    vec3 lightColor=mix(vec3(1.,.31,.098),vec3(1.,.93,.79),smoothstep(.0,.37,elev));
    vec3 ambient=mix(vec3(.006,.011,.028),vec3(.086,.145,.25),day);
    for(int i=0;i<10;i++){
      float t=entry+(float(i)+.5)*ds;
      if(t>ground+.5*ds)break;
      float h=height+t*up;
      vec3 p=anchor+(rd-zenith*up)*(.195*t);
      float rho=density(p,h);
      if(rho>.003){
        float mass=1.-exp(-rho*clamp(ground-t+.5*ds,0.,ds)*1.25);
        float shade=exp(-2.9*density(p+sun*.16,h+elev*.83));
        float scatter=.51+.23*forward+.52*pow(max(0.,cosSun),32.);
        vec3 light=ambient*(.53+.47*smoothstep(1.4,3.2,h))+
          lightColor*sunlit*scatter*(.11+.89*shade);
        float aerial=1.-exp(-max(0.,t-1.)*.012);
        clouds+=(1.-alpha)*mass*mix(light,sky,aerial);
        alpha+=(1.-alpha)*mass;
        if(alpha>.99)break;
      }
    }
    float visibility=1.-smoothstep(42.,105.,entry);
    clouds*=visibility;
    alpha*=visibility;
  }
  gl_FragColor=fade*vec4(clouds+rgb*(1.-alpha),alpha+extinction*(1.-alpha));
}
