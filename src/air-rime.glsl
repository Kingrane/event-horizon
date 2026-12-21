// Near-field atmospheric pass for Rime. All distances and heights in km.
// A thin cold sky whose colour is smooth across the horizon, plus low snow
// streamers that drift over the flats and canyon mouths.
varying vec2 uv0;
uniform mat3 frame;
uniform vec2 plane,clip;
uniform sampler2D terrainDepth;
uniform vec3 zenith, sun, anchor;
uniform float height, radiusKm, fade, weather, rimeTime;

float rimeSnow(vec3 p, float h){
  vec3 windRef=vec3(.84,.0,.54);
  vec3 wind=normalize(windRef-zenith*dot(windRef,zenith));
  vec3 side=cross(zenith,wind);
  float s=dot(p,wind), c=dot(p,side);
  // Shallow layer: only the lowest ground holds the drifting snow.
  float profile=smoothstep(.04,.22,h)*(1.-smoothstep(.38,1.05,h));
  if(profile<.001)return 0.;
  // Broad banks moving slowly with the weather. Isolated banks leave most of
  // the crust visible; they are denser over the canyon floors.
  float cover=noise3(vec3(s*.07+c*.22,c*.28+4.2,7.7))*.62+
    noise3(vec3(s*.26-rimeTime*.012,c*.78-1.3,h*1.5))*.38+weather;
  float mask=smoothstep(.56,.74,cover);
  if(mask<.001)return 0.;
  // Streamers stretched along the wind with finer ribs inside them.
  float a=noise3(vec3(s*.30-rimeTime*.022,c*10.+1.7,h*3.4));
  float b=noise3(vec3(s*.95-rimeTime*.06,c*24.-2.3,h*7.1));
  float ribbon=smoothstep(.42,.72,a*.58+b*.42);
  return mask*ribbon*profile;
}

void main(){
  vec3 rd=frame*normalize(vec3((2.*uv0-1.)*plane,-1.));
  float up=dot(zenith,rd), elev=dot(zenith,sun), cosSun=dot(rd,sun);
  float day=smoothstep(-.13,.22,elev);
  float sunlit=smoothstep(-.07,.13,elev);
  float dusk=exp(-abs(elev+.012)*9.);
  float forward=pow(max(0.,cosSun),5.);
  // The cold sky is a smooth function of ray elevation only, so there is no
  // seam where the ray direction crosses the horizon.
  float horizon=exp(-max(-.08,up)*7.);
  // Stable small root of the sea-level sphere intersection.
  float r=radiusKm+height;
  float det=r*r*up*up-height*(r+radiusKm);
  float ground=up<0.&&det>=0.?height*(r+radiusKm)/max(.001,sqrt(max(det,0.))-r*up):1e6;
  // Depth from the terrain pass keeps foreground ridges clear of distant snow.
  float z=texture2D(terrainDepth,uv0).r;
  if(z<1.){
    float depth=clip.x*clip.y/(clip.x+(1.-z)*(clip.y-clip.x));
    ground=min(ground,.01*depth*length(vec3((2.*uv0-1.)*plane,1.)));
  }
  float airDensity=exp(-height*.13);
  float airPath=ground<1e5?ground:160.;
  float slant=1./max(.07,abs(up)+.05);
  float tau=airDensity*.014*slant*min(1.,airPath/55.);
  float extinction=1.-exp(-tau);
  vec3 sky=mix(vec3(.036,.058,.104),vec3(.14,.20,.285),pow(horizon,1.15));
  sky*=day*(.76+.26*cosSun*cosSun);
  sky+=vec3(.004,.007,.014)*(1.-day)*horizon;
  sky+=vec3(1.,.34,.10)*dusk*(.10+.85*forward)*(.04+.96*horizon);
  sky+=vec3(1.,.84,.64)*(.035*forward+.19*pow(max(0.,cosSun),36.))*sunlit;
  vec3 rgb=sky*extinction;

  // Ground blizzard sheet between 0.04 and 1.05 km above the datum.
  float slope=abs(up)<.00001?.00001:up;
  float a=(.04-height)/slope, b=(1.05-height)/slope;
  float entry=max(0.,min(a,b));
  float stop=min(max(a,b),entry+34.);
  float alpha=0.;
  vec3 clouds=vec3(0.);
  if(stop>entry&&entry<min(30.,ground)){
    float ds=(stop-entry)/7.;
    vec3 lightColor=mix(vec3(1.,.42,.16),vec3(1.,.90,.80),smoothstep(.0,.38,elev));
    vec3 ambient=mix(vec3(.006,.011,.024),vec3(.15,.21,.29),day);
    for(int i=0;i<7;i++){
      float t=entry+(float(i)+.5)*ds;
      if(t>ground+.5*ds)break;
      float h=height+t*up;
      vec3 p=anchor+(rd-zenith*up)*(.195*t);
      float rho=rimeSnow(p,h);
      if(rho>.002){
        float mass=1.-exp(-rho*clamp(ground-t+.5*ds,0.,ds)*.55);
        float shade=exp(-1.6*rimeSnow(p+sun*.05,h+elev*.07));
        float scatter=.44+.26*forward+.58*pow(max(0.,cosSun),28.);
        vec3 light=ambient*(.40+.60*smoothstep(.05,.75,h))+
          lightColor*sunlit*scatter*(.14+.86*shade);
        float aerial=1.-exp(-max(0.,t-1.)*.012);
        clouds+=(1.-alpha)*mass*mix(light,sky,aerial);
        alpha+=(1.-alpha)*mass;
        if(alpha>.70)break;
      }
    }
    float visibility=1.-smoothstep(20.,60.,entry);
    clouds*=visibility;
    alpha*=visibility;
  }
  gl_FragColor=fade*vec4(clouds+rgb*(1.-alpha),alpha+extinction*(1.-alpha));
}
