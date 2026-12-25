// Near-field aerial perspective & layered backlit clouds on Nereid. All distances in km.
// Preserves the soft atmospheric veil over stars, Eos and Selen (like earth-bound sky haze)
// while adding intricate frayed cloud edges and warm golden silver-lining near Eos.
// Zero horizontal zebra banding, zero stipple, ultra-fast (3 curved shells).
varying vec2 uv0;
uniform mat3 frame;
uniform vec2 plane,clip;
uniform sampler2D terrainDepth;
uniform vec3 zenith, sun, anchor;
uniform float height, radiusKm, fade, weather;

// Intricate multi-octave cloud body with wispy frayed edges (no blobby puffs, no stripes).
float cloudField(vec3 p){
  float n1=noise3(p);
  float n2=noise3(p.yzx*2.11+vec3(3.1,-1.7,5.3));
  float n3=noise3(p.zxy*4.37-vec3(2.4,4.2,-1.9));
  float n4=noise3(p*8.9+vec3(n2*1.4,n1*.9,-n3*1.2));
  float wisp=n1*.50+n2*.26+n3*.15+n4*.09;
  return wisp;
}

vec4 cloudShell(vec3 rd,float up,float elev,float cosSun,float day,float sunlit,float dusk,
                vec3 skyBase,float layerH,float scale,float thresh,float soft,vec2 offset){
  float r=radiusKm+height;
  float rl=radiusKm+layerH;
  float dh=layerH-height;
  float b=r*up;
  float disc=b*b+(rl*rl-r*r);
  if(disc<0.)return vec4(0.);
  float sd=sqrt(disc);
  float t=dh>0.?(-b+sd):(up<0.?(-b-sd):-1.);
  if(t<0.||t>195.)return vec4(0.);
  vec3 dirH=rd-zenith*up;
  // Slightly stretched along horizontal wind for natural atmospheric stratocumulus streaks
  vec3 p=anchor+dirH*(scale*t)*vec3(1.15,.95,.82)+vec3(offset.x,layerH*.36,offset.y);
  float macro=noise3(p*.27+vec3(1.6,0.,-2.8));
  float raw=cloudField(p);
  // High-frequency frayed edge erosion for photographic sunlit cloud wisps
  float erode=noise3(p*5.8+raw*2.1)-.5;
  float dVal=raw+.38*(macro-.50)+weather*.30+.14*erode;
  float cov=smoothstep(thresh,thresh+soft,dVal);
  // Keep zenith softly lighter while lush banks frame the horizon & Eos
  float horizonBand=1.-smoothstep(.12,.54,up);
  cov*=mix(.32,1.,horizonBand);
  if(cov<.004)return vec4(0.);

  // Directional self-shadowing tap toward Eos for smoky slate undersides & golden rims
  vec3 sunDirH=(sun-zenith*elev)*.32;
  float dSun=cloudField(p+sunDirH)+.38*(macro-.50)+weather*.30;
  float thickness=smoothstep(thresh,thresh+.30,dVal);
  float opticalShadow=exp(-max(0.,dSun-dVal)*6.2)*(.28+.72*(1.-thickness*.72));
  float forward=pow(max(0.,cosSun),6.);
  float silver=pow(max(0.,cosSun),22.)*(1.-thickness*.68);
  float edgeRim=(1.-smoothstep(.0,.58,thickness))*smoothstep(.02,.18,cov);

  // Palette matched to наше_референс.png:
  // deep smoky slate-blue/violet bellies + warm honey-amber & soft rose-peach lit edges
  vec3 nightAmb=vec3(.018,.024,.052);
  vec3 duskAmb=vec3(.068,.076,.138);
  vec3 dayAmb=vec3(.16,.21,.31);
  vec3 amb=mix(mix(nightAmb,duskAmb,dusk),dayAmb,day);

  vec3 duskSun=vec3(1.0,.62,.32);
  vec3 daySun=vec3(1.0,.94,.82);
  vec3 sunCol=mix(duskSun,daySun,smoothstep(.04,.34,elev));

  vec3 col=amb*(.58+.42*(1.-thickness))+
    sunCol*sunlit*(.12+.88*opticalShadow)*(.40+.60*forward)+
    sunCol*sunlit*edgeRim*(.55+1.45*forward)*.85+
    vec3(1.0,.80,.46)*sunlit*silver*1.25;

  float aerial=1.-exp(-max(0.,t-10.)*.012);
  float fadeFar=(1.-smoothstep(95.,195.,t))*smoothstep(.0,.032,abs(up)+.014);
  col=mix(col,skyBase,aerial*.58);
  float alpha=cov*fadeFar*.94;
  return vec4(col*alpha,alpha);
}

void main(){
  vec3 rd=frame*normalize(vec3((2.*uv0-1.)*plane,-1.));
  float up=dot(zenith,rd),elev=dot(zenith,sun),cosSun=dot(rd,sun);
  float day=smoothstep(-.116,.23,elev);
  float sunlit=smoothstep(-.068,.13,elev);
  float dusk=exp(-abs(elev+.012)*9.8);
  float forward=pow(max(0.,cosSun),5.);
  float horizon=exp(-abs(up)*4.8);
  // Restore the soft atmospheric haze veil over stars, Eos, Selen & the black hole!
  float thickness=exp(-height*.098);
  float haze=mix(thickness,1.,smoothstep(.0,.08,-up));
  float extinction=1.-exp(-haze*(.58+.96*day+1.06*horizon));

  // Cool slate-blue upper sky -> soft dusty lavender-rose & warm peach horizon band
  vec3 zenithCol=mix(vec3(.012,.024,.068),vec3(.024,.108,.268),day);
  vec3 horizNight=vec3(.052,.058,.112);
  vec3 horizDusk=vec3(.26,.19,.24);
  vec3 horizDay=vec3(.20,.37,.56);
  vec3 horizCol=mix(mix(horizNight,horizDusk,dusk),horizDay,smoothstep(.08,.36,elev));
  vec3 sky=mix(zenithCol,horizCol,pow(max(1e-4,horizon),.72));
  sky*=.80+.20*cosSun*cosSun;
  // Soft golden-amber glow radiating around Eos behind the clouds
  sky+=vec3(1.0,.42,.15)*dusk*(.14+.96*forward)*(.06+.94*horizon);
  sky+=vec3(1.0,.82,.52)*(.085*forward+.24*pow(max(0.,cosSun),28.))*sunlit;
  vec3 rgb=sky*extinction;

  // 3 smooth curved atmospheric cloud decks — intricate frayed edges, zero stripes!
  vec3 clouds=vec3(0.);
  float alpha=0.;
  vec4 cLow=cloudShell(rd,up,elev,cosSun,day,sunlit,dusk,sky,1.52,.19,.52,.17,vec2(0.,0.));
  vec4 cMid=cloudShell(rd,up,elev,cosSun,day,sunlit,dusk,sky,2.28,.135,.55,.19,vec2(6.4,-3.8));
  vec4 cHigh=cloudShell(rd,up,elev,cosSun,day,sunlit,dusk,sky,3.45,.088,.59,.21,vec2(-5.7,8.9));
  if(height<1.52){
    clouds+=cLow.rgb; alpha=cLow.a;
    clouds+=cMid.rgb*(1.-alpha); alpha+=cMid.a*(1.-alpha);
    clouds+=cHigh.rgb*(1.-alpha); alpha+=cHigh.a*(1.-alpha);
  }else if(height<2.28){
    clouds+=cMid.rgb; alpha=cMid.a;
    clouds+=cLow.rgb*(1.-alpha); alpha+=cLow.a*(1.-alpha);
    clouds+=cHigh.rgb*(1.-alpha); alpha+=cHigh.a*(1.-alpha);
  }else{
    clouds+=cHigh.rgb; alpha=cHigh.a;
    clouds+=cMid.rgb*(1.-alpha); alpha+=cMid.a*(1.-alpha);
    clouds+=cLow.rgb*(1.-alpha); alpha+=cLow.a*(1.-alpha);
  }

  gl_FragColor=fade*vec4(clouds+rgb*(1.-alpha),alpha+extinction*(1.-alpha));
}
