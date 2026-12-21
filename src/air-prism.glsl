// Near-field prismatic haze and crystal dust on Opal. Distances in kilometres.
// Rendered before the ship, after the ground. RGB is premultiplied linear HDR.
varying vec2 uv0;
uniform mat3 frame;
uniform vec2 plane,clip;
uniform sampler2D terrainDepth;
uniform vec3 zenith,sun,anchor;
uniform float height,radiusKm,fade,weather;
uniform float uPulse;

float dustVeil(vec3 wp,float h){
  vec3 q=wp*.085+anchor;
  float n1=noise3(q);
  float n2=noise3(q*2.17+vec3(2.3,1.1,4.7));
  float veil=smoothstep(.50,.78,n1*.66+n2*.34+weather);
  float profile=smoothstep(3.2,4.6,h)*(1.-smoothstep(8.2,10.2,h));
  return veil*profile;
}

void main(){
  vec3 rd=frame*normalize(vec3((2.*uv0-1.)*plane,-1.));
  float up=dot(zenith,rd),elev=dot(zenith,sun),cosSun=dot(rd,sun);
  float day=smoothstep(-.12,.23,elev);
  float sunlit=smoothstep(-.07,.14,elev);
  float dusk=exp(-abs(elev+.012)*10.);
  float forward=pow(max(0.,cosSun),5.);
  float horizon=exp(-abs(up)*5.);
  // Stable small root of the shell intersection, in kilometres.
  float r=radiusKm+height;
  float det=r*r*up*up-height*(r+radiusKm);
  float ground=up<0.&&det>=0.?height*(r+radiusKm)/max(.001,sqrt(max(det,0.))-r*up):1e6;
  // Terrain depth keeps near silhouettes clear of the distant haze.
  float z=texture2D(terrainDepth,uv0).r;
  if(z<1.){
    float depth=clip.x*clip.y/(clip.x+(1.-z)*(clip.y-clip.x));
    ground=min(ground,.01*depth*length(vec3((2.*uv0-1.)*plane,1.)));
  }
  float thickness=exp(-height*.25);
  float through=ground<1e5?1.-exp(-ground*.024):1.;
  float haze=mix(thickness,1.,smoothstep(0.,.07,-up))*through;
  float extinction=1.-exp(-haze*(.07+.12*day+.18*horizon));
  // Thin prismatic air: dark emerald zenith, pale turquoise horizon, copper dusk.
  vec3 sky=mix(vec3(.004,.018,.025),vec3(.020,.068,.074),pow(horizon,.65));
  sky*=day*(.80+.22*cosSun*cosSun);
  sky+=vec3(.001,.003,.006)*(1.-day);
  sky+=vec3(.48,.17,.04)*dusk*(.10+.90*forward)*(.05+.95*horizon);
  sky+=vec3(.34,.54,.64)*(.045*forward+.14*pow(max(0.,cosSun),38.))*sunlit*(.85+.15*uPulse);
  vec3 rgb=sky*extinction;
  // Sparse high crystal-dust veils catching the pulsar.
  float slope=abs(up)<.00001?.00001:up;
  float a=(3.4-height)/slope,b=(10.2-height)/slope;
  float entry=max(0.,min(a,b));
  float stop=min(max(a,b),entry+32.);
  float alpha=0.;
  vec3 clouds=vec3(0.);
  if(stop>entry&&entry<min(46.,ground)){
    float ds=(stop-entry)/5.;
    vec3 cam=zenith*(radiusKm+height);
    vec3 lightColor=mix(vec3(.95,.40,.11),vec3(.80,.94,1.),smoothstep(0.,.34,elev));
    vec3 ambient=mix(vec3(.006,.012,.024),vec3(.055,.105,.125),day);
    for(int i=0;i<5;i++){
      float t=entry+(float(i)+.5)*ds;
      if(t>ground+.5*ds)break;
      float h=height+t*up;
      vec3 wp=cam+rd*t;
      float rho=dustVeil(wp,h);
      if(rho>.004){
        float mass=1.-exp(-rho*clamp(ground-t+.5*ds,0.,ds)*.070);
        float shade=1.-.55*rho;
        float scatter=.55+.20*forward+.55*pow(max(0.,cosSun),32.);
        vec3 tint=mix(vec3(.08,.62,.52),vec3(.78,.50,.20),smoothstep(.42,.72,noise3(wp*.13+anchor*1.6)));
        vec3 light=ambient+tint*lightColor*sunlit*scatter*(.35+.65*uPulse)*shade;
        float aerial=1.-exp(-max(0.,t-1.)*.018);
        clouds+=(1.-alpha)*mass*mix(light,sky,aerial);
        alpha+=(1.-alpha)*mass;
        if(alpha>.5)break;
      }
    }
    float visibility=1.-smoothstep(30.,48.,entry);
    clouds*=visibility;
    alpha*=visibility;
  }
  gl_FragColor=fade*vec4(clouds+rgb*(1.-alpha),alpha+extinction*(1.-alpha));
}
