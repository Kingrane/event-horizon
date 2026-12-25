// Near-field aerial perspective & cumulus cloud domes on Nereid. All distances in km.
// Uses smooth curved cloud-shell intersection with directional derivative puff lighting:
// zero horizontal zebra banding, zero screen-door dithering, and ultra-fast on GPU.
// RGB is premultiplied in linear HDR.
varying vec2 uv0;
uniform mat3 frame;
uniform vec2 plane,clip;
uniform sampler2D terrainDepth;
uniform vec3 zenith, sun, anchor;
uniform float height, radiusKm, fade, weather;

// Rounded smooth cumulus noise (mean-calibrated so clear indigo sky dominates!).
float puff(vec3 p){
  float n1=noise3(p);
  float n2=noise3(p.yzx*2.07+vec3(3.1,-1.7,5.3));
  float n3=noise3(p.zxy*4.13-vec3(2.4,4.2,-1.9));
  float b1=1.-abs(n1*2.-1.);
  float b2=1.-abs(n2*2.-1.);
  // Soft puffed lobes blended with smooth FBM so domes look organic, never harsh or striped.
  return mix(n1,b1,.38)*.56+mix(n2,b2,.32)*.30+n3*.14;
}

// Evaluate one curved atmospheric cloud shell at altitude layerH (km).
vec4 cloudShell(vec3 rd,float up,float elev,float cosSun,float day,float sunlit,float dusk,
                vec3 horizCol,float layerH,float scale,float thresh,float soft,vec2 offset){
  float r=radiusKm+height;
  float rl=radiusKm+layerH;
  float dh=layerH-height;
  // Exact ray-sphere distance (stable small root for both looking up from below & down from above)
  float b=r*up;
  float disc=b*b+(rl*rl-r*r);
  if(disc<0.)return vec4(0.);
  float sd=sqrt(disc);
  float t=dh>0.?(-b+sd):(up<0.?(-b-sd):-1.);
  if(t<0.||t>185.)return vec4(0.);
  // Project hit point smoothly onto tangent weather field
  vec3 dirH=rd-zenith*up;
  vec3 p=anchor+dirH*(scale*t)+vec3(offset.x,layerH*.42,offset.y);
  // Wide clear-sky macro envelope: big open gaps around the black hole & dramatic horizon banks
  float macro=noise3(p*.24+vec3(1.7,0.,-2.9));
  float dRaw=puff(p)+.34*(macro-.52)+weather*.28;
  float cov=smoothstep(thresh,thresh+soft,dRaw);
  // Concentrate cumulus silhouettes naturally toward the horizon band (leave zenith open for BH!)
  float horizonBand=1.-smoothstep(.16,.58,up);
  cov*=mix(.22,1.,horizonBand);
  if(cov<.004)return vec4(0.);
  // Two cheap directional taps toward the sun for lush 3D rounded puff shading & dark bellies
  vec3 sunStep=(sun-zenith*elev)*.36;
  float dSun=puff(p+sunStep)+.34*(macro-.52)+weather*.28;
  float dTop=puff(p+vec3(.0,.28,.0))+weather*.28;
  float litSlope=clamp((dRaw-dSun)*3.8+.48,0.,1.);
  float selfShade=exp(-max(0.,dSun-dRaw)*5.5);
  float puffTop=smoothstep(.45,.72,dTop);
  float forward=pow(max(0.,cosSun),5.);
  float silver=pow(max(0.,cosSun),18.)*(1.-cov*.55);
  // Twilight palette matched to target: deep slate-indigo undersides + coral-peach sunlit domes
  vec3 duskShadow=vec3(.058,.066,.148);
  vec3 dayShadow=vec3(.145,.198,.315);
  vec3 shadowCol=mix(mix(vec3(.020,.026,.058),duskShadow,dusk),dayShadow,day);
  vec3 duskSun=vec3(1.0,.52,.36);
  vec3 daySun=vec3(1.0,.94,.84);
  vec3 sunCol=mix(duskSun,daySun,smoothstep(.0,.32,elev));
  float rim=(1.-smoothstep(0.,.55,cov))*dusk*(.45+.55*forward);
  vec3 col=shadowCol*(.55+.45*puffTop)+
    sunCol*sunlit*(.16+.84*selfShade)*(.38+.62*litSlope)*(.58+.42*forward)+
    sunCol*silver*.42+
    vec3(1.0,.56,.42)*rim*.65;
  // Blend distant banks gently into horizon haze so they hug the mountains cleanly
  float aerial=1.-exp(-max(0.,t-14.)*.012);
  float edgeFade=(1.-smoothstep(95.,185.,t))*smoothstep(.0,.035,abs(up)+.012);
  col=mix(col,horizCol*(.48+.52*day)+vec3(.22,.10,.10)*dusk*forward,aerial*.62);
  float alpha=cov*edgeFade*mix(.86,.96,smoothstep(0.,.3,cov));
  return vec4(col*alpha,alpha);
}

void main(){
  vec3 rd=frame*normalize(vec3((2.*uv0-1.)*plane,-1.));
  float up=dot(zenith,rd),elev=dot(zenith,sun),cosSun=dot(rd,sun);
  float day=smoothstep(-.12,.24,elev);
  float sunlit=smoothstep(-.075,.14,elev);
  float dusk=exp(-abs(elev+.012)*9.5);
  float forward=pow(max(0.,cosSun),5.);
  float horizon=exp(-abs(up)*5.2);
  // Keep upper twilight sky deep indigo so the black hole, stars & Milky Way shine crisply
  float upperHaze=pow(max(1e-4,horizon),mix(2.25,.84,day));
  float thickness=exp(-height*.092);
  float haze=mix(thickness,1.,smoothstep(.0,.08,-up));
  float extinction=1.-exp(-haze*(.16+.84*day+1.10*upperHaze));

  vec3 nightZenith=vec3(.007,.016,.056);
  vec3 dayZenith=vec3(.016,.100,.275);
  vec3 nightHoriz=vec3(.048,.044,.105);
  vec3 duskHoriz=vec3(.27,.145,.215);
  vec3 dayHoriz=vec3(.20,.38,.58);
  vec3 zenithCol=mix(nightZenith,dayZenith,day);
  vec3 horizCol=mix(mix(nightHoriz,duskHoriz,dusk),dayHoriz,smoothstep(.08,.34,elev));
  vec3 sky=mix(zenithCol,horizCol,upperHaze);
  sky*=.78+.22*cosSun*cosSun;
  sky+=vec3(1.0,.36,.19)*dusk*(.12+.88*forward)*(.02+.98*pow(max(1e-4,horizon),1.3));
  sky+=vec3(1.0,.82,.56)*(.05*forward+.18*pow(max(0.,cosSun),42.))*sunlit;
  vec3 rgb=sky*extinction;

  // Composite 3 crisp smooth cumulus decks (far high cirrus wisps, mid puffed cumulus, low bank).
  // Front-to-back ordered relative to observer altitude. Zero striping, zero stipple!
  vec3 clouds=vec3(0.);
  float alpha=0.;
  vec4 cLow=cloudShell(rd,up,elev,cosSun,day,sunlit,dusk,horizCol,1.55,.175,.56,.19,vec2(0.,0.));
  vec4 cMid=cloudShell(rd,up,elev,cosSun,day,sunlit,dusk,horizCol,2.35,.135,.58,.20,vec2(7.3,-4.1));
  vec4 cHigh=cloudShell(rd,up,elev,cosSun,day,sunlit,dusk,horizCol,3.55,.095,.62,.22,vec2(-5.2,9.7));
  if(height<1.55){
    // Looking up from ground/meadow: low bank in front, mid & high behind
    clouds+=cLow.rgb; alpha=cLow.a;
    clouds+=cMid.rgb*(1.-alpha); alpha+=cMid.a*(1.-alpha);
    clouds+=cHigh.rgb*(1.-alpha); alpha+=cHigh.a*(1.-alpha);
  }else if(height<2.35){
    clouds+=cMid.rgb; alpha=cMid.a;
    clouds+=cLow.rgb*(1.-alpha); alpha+=cLow.a*(1.-alpha);
    clouds+=cHigh.rgb*(1.-alpha); alpha+=cHigh.a*(1.-alpha);
  }else{
    // Above clouds: high wisps closest, mid & low deck below
    clouds+=cHigh.rgb; alpha=cHigh.a;
    clouds+=cMid.rgb*(1.-alpha); alpha+=cMid.a*(1.-alpha);
    clouds+=cLow.rgb*(1.-alpha); alpha+=cLow.a*(1.-alpha);
  }

  gl_FragColor=fade*vec4(clouds+rgb*(1.-alpha),alpha+extinction*(1.-alpha));
}
