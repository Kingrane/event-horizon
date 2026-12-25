// Near-field gas giant atmosphere for Ochre. All distances in kilometres.
// Render before the ship, after the ground. RGB is premultiplied in linear HDR.
varying vec2 uv0;
uniform mat3 frame;
uniform vec2 plane,clip;
uniform sampler2D terrainDepth;
uniform vec3 zenith,sun,anchor;
uniform float height,radiusKm,fade,weather;
uniform float uTime;

const float OCHRE_S=.34;

// Lower thunder deck: broken copper-brown cumulus shelves.
float ochreLower(vec3 p,float h,vec3 e1,vec3 e2){
  float prof=smoothstep(.55,.80,h)*(1.-smoothstep(1.72,2.16,h));
  float u=dot(p,e1),v=dot(p,e2),r=dot(p,zenith);
  vec3 hp=vec3(u,v,r);
  vec3 q=hp*vec3(.36,.48,.20)+vec3(1.3,0.,h*.40);
  float body=noise3(q)*.62+noise3(q.yzx*vec3(.82,1.02,.50)+vec3(3.1,0.,h*.30))*.38;
  float ero=noise3(hp*vec3(2.4,3.1,1.1)+body*2.4);
  return smoothstep(.39,.61,body+.28*(ero-.5)+weather-.32*(1.-prof))*prof*.52;
}
// Upper storm front: sheared ivory anvils and thinner cirrus streaks.
float ochreUpper(vec3 p,float h,vec3 e1,vec3 e2){
  float prof=smoothstep(2.30,2.62,h)*(1.-smoothstep(3.44,3.88,h));
  float u=dot(p,e1)-uTime*.060,v=dot(p,e2)-uTime*.015,r=dot(p,zenith);
  vec3 hp=vec3(u,v,r);
  vec3 q=vec3(hp.x*.40,hp.y*.82,hp.z*.75)+vec3(0.,0.,h*.30);
  float col=noise3(vec3(hp.x*.14,hp.y*.32,hp.z*.07)+vec3(1.7,0.,h*.20));
  float body=noise3(q)*.60+noise3(q.yzx*vec3(.95,1.35,.55)+vec3(7.3,0.,h*.24))*.40;
  float ero=noise3(vec3(hp.x*2.1,hp.y*3.6,hp.z*.9)+body*2.1);
  return smoothstep(.44,.63,body+.26*(col-.5)+weather*.75+.26*(ero-.5)-.26*(1.-prof))*prof*.48;
}
float ochreShadow(vec3 p,float h,vec3 e1,vec3 e2){
  float u=dot(p,e1),v=dot(p,e2),r=dot(p,zenith);
  return smoothstep(.28,.72,noise3(vec3(u*1.10,v*1.40,r*.58+h*.45)+vec3(1.3,0.,3.7))+weather);
}
// Rare deep sub-cloud lightning inside lower convective towers.
// Occasional dramatic sheet discharges even in deep twilight, with long quiet gaps.
float ochreFlash(vec3 p,float h,vec3 e1,vec3 e2){
  float u=dot(p,e1),v=dot(p,e2),r=dot(p,zenith);
  float cellA=noise3(vec3(u*.38,v*.38,r*.18)+vec3(uTime*.11,0.,uTime*.05));
  float cellB=noise3(vec3(u*.92,v*.92,r*.35)+vec3(0.,uTime*.17,uTime*.08)+vec3(4.3,7.1,2.2));
  float gate=pow(max(0.,sin(uTime*.62+cellA*11.7)*.5+.5),14.);
  float fork=pow(max(0.,sin(uTime*26.+cellB*23.)),6.);
  float pulse=gate*(.38+.62*fork);
  return smoothstep(.54,.78,cellA)*smoothstep(.48,.76,cellB)*pulse*smoothstep(.15,1.25,h);
}
void main(){
  vec3 rd=frame*normalize(vec3((2.*uv0-1.)*plane,-1.));
  float up=dot(zenith,rd),elev=dot(zenith,sun),cosSun=dot(rd,sun);
  float day=smoothstep(-.11,.20,elev);
  float sunlit=smoothstep(-.045,.055,elev);
  float dusk=exp(-abs(elev+.025)*8.5);
  float forward=pow(max(0.,cosSun),5.);
  float back=pow(max(0.,cosSun),28.);
  float horizon=exp(-abs(up)*3.6);
  vec3 ref=abs(zenith.y)<.92?vec3(0.,1.,0.):vec3(1.,0.,0.);
  vec3 e1=normalize(cross(zenith,ref));
  vec3 e2=cross(zenith,e1);
  float r=radiusKm+height;
  float det=r*r*up*up-height*(r+radiusKm);
  float groundS=up<0.&&det>=0.?height*(r+radiusKm)/max(.001,sqrt(max(det,0.))-r*up):1e6;
  float ground=groundS;
  float z=texture2D(terrainDepth,uv0).r;
  if(z<1.){
    float depth=clip.x*clip.y/(clip.x+(1.-z)*(clip.y-clip.x));
    ground=.01*depth*length(vec3((2.*uv0-1.)*plane,1.));
  }
  float thickness=exp(-height*.06);
  float through=ground<1.e5?1.-exp(-ground*.038):1.;
  float haze=mix(thickness,1.,smoothstep(0.,.075,-up))*through;
  float extinction=1.-exp(-haze*(.35+.70*day+3.0*horizon));
  vec3 sky=mix(vec3(.14,.12,.105),vec3(.44,.31,.19),pow(horizon,.6));
  sky*=day*(.78+.25*cosSun*cosSun);
  sky+=vec3(.020,.016,.015)*(1.-day);
  sky+=vec3(1.,.40,.10)*dusk*(.14+.95*forward)*(.04+.96*horizon);
  sky+=vec3(1.,.84,.60)*(.05*forward+.16*back)*sunlit;
  vec3 rgb=sky*extinction;
  float slope=abs(up)<.0001?(up<0.?-.0001:.0001):up;
  vec3 tangent=rd-zenith*up;
  // Distant cloud deck fills the horizon smoothly with NO hard seam against sky.
  vec3 deckLit=vec3(0.);
  float deckD=0.;
  // Fade smoothly to 0 as ray approaches up == 0 so no razor-sharp seam can appear!
  float belowFade=smoothstep(0.,-.048,up);
  if(belowFade>.001&&groundS<1.e5){
    float altFade=smoothstep(520.,5200.,height*1000.);
    // Gentle undulation breaks up the perfectly straight horizon silhouette.
    float hzWave=noise3(vec3(tangent.x*2.4,tangent.z*2.4,uTime*.012));
    float distFade=smoothstep(6.,32.,groundS+(hzWave-.5)*8.);
    deckD=clamp(max(altFade,distFade),0.,1.)*belowFade*.985;
    if(deckD>.001){
      vec3 pG=anchor+tangent*(OCHRE_S*min(groundS,420.));
      float du=dot(pG,e1)-uTime*.034,dv=dot(pG,e2),dr=dot(pG,zenith);
      float a0=noise3(vec3(du*.13,dv*.24,dr*.08)+vec3(0.,0.,uTime*.012));
      float wN=noise3(vec3(dv*.24+11.,du*.30-7.,dr*.12+8.8)+vec3(0.,0.,uTime*.008));
      vec2 fw=vec2(du+(a0-.5)*2.0+(wN-.5)*.8,dv-(wN-.5)*1.6+(a0-.5)*1.2);
      float a2=noise3(vec3(fw.x*.44,fw.y*.88,dr*.24)+a0*1.7+vec3(2.3,4.1,0.));
      float a3=noise3(vec3(fw.x*1.32,fw.y*2.12,dr*.70)+a2*1.5+vec3(5.1,1.7,0.));
      float fp=length(fwidth(pG));
      float w3=1.-smoothstep(.10,.45,fp);
      float a4=w3>.002?noise3(vec3(fw.x*3.9,fw.y*5.8,dr*1.6)+a3*1.6+vec3(1.9,6.3,2.7)):0.5;
      float baseTone=.50+.17*sin(fw.y*.35+a0*3.2+a2*.8)+.09*sin(fw.x*.22+fw.y*.70+a2*2.8+1.1)
        +.38*(a2-.48)+.24*(a3-.5);
      baseTone=clamp(baseTone,0.,1.);
      vec3 dc=mix(vec3(.036,.015,.009),vec3(.078,.032,.016),smoothstep(.08,.30,baseTone));
      dc=mix(dc,vec3(.205,.078,.032),smoothstep(.26,.46,baseTone));
      dc=mix(dc,vec3(.45,.23,.098),smoothstep(.42,.60,baseTone));
      dc=mix(dc,vec3(.75,.57,.36),smoothstep(.56,.74,baseTone));
      dc=mix(dc,vec3(.92,.83,.65),smoothstep(.72,.90,baseTone));
      float hi=clamp(.5+.76*(a3-.5)+.55*w3*(a4-.5)+.38*(a2-.5),0.,1.);
      float crest=smoothstep(.45,.68,hi);
      float trough=smoothstep(.40,.68,1.-hi);
      dc=mix(dc,vec3(.94,.85,.68),crest*(.28+.32*baseTone));
      dc=mix(dc,vec3(.036,.016,.009),trough*.52*(1.2-.5*baseTone));
      dc*=clamp(.84+.34*hi,.50,1.38);
      vec3 sdCol=mix(vec3(1.,.34,.09),vec3(1.,.92,.76),smoothstep(-.02,.34,elev));
      float lit=clamp((max(elev,0.)+.16)/1.16,0.,1.);
      vec3 dlc=dc*(mix(vec3(.024,.021,.024),vec3(.10,.078,.055),day)*(.35+.65*lit)
        +sdCol*sunlit*(.12+.88*lit)*(.45+.55*hi));
      // Match horizon sky color exactly so the cloud deck melts invisibly into haze.
      vec3 hzSky=mix(vec3(.020,.016,.015),vec3(.44,.31,.19),day);
      float hzFog=clamp(1.-exp(-max(0.,groundS-6.)*.052),0.,.96);
      float skyMix=smoothstep(24.,145.,groundS+(hzWave-.5)*18.);
      deckLit=mix(mix(dlc,hzSky,hzFog),sky,skyMix);
    }
  }
  vec3 bgRgb=sky*extinction+deckLit*(1.-extinction)*deckD;
  float bgA=extinction+(1.-extinction)*deckD;
  float maxDist=min(ground,120.);
  float night=1.-smoothstep(-.04,.16,elev);
  vec3 sunCol=mix(vec3(1.,.34,.09),vec3(1.,.92,.75),smoothstep(-.02,.32,elev));
  vec3 ambCol=mix(vec3(.010,.008,.010),vec3(.16,.125,.09),day);
  float alpha=0.;
  vec3 clouds=vec3(0.);
  // Lower storm layer.
  {
    float a=(.55-height)/slope,b=(2.16-height)/slope;
    float entry=max(0.,min(a,b)),exitT=max(a,b);
    exitT=min(exitT,entry+7.);
    exitT=min(exitT,maxDist);
    if(exitT>entry&&entry<40.){
      float ds=(exitT-entry)/9.;
      for(int i=0;i<9;i++){
        float t=entry+(float(i)+.5)*ds;
        if(t>ground||alpha>.985)break;
        float fadeT=1.-smoothstep(1.,10.,t);
        float h=height+t*up;
        vec3 p=anchor+tangent*(OCHRE_S*t);
        float rho=ochreLower(p,h,e1,e2);
        if(rho>.015&&fadeT>.01){
          float mass=1.-exp(-rho*clamp(maxDist-t+.5*ds,0.,ds)*1.05);
          float occ=ochreShadow(p+sun*.10,h+elev*.82,e1,e2)*1.45;
          float shade=exp(-occ*2.3);
          float flash=0.;
          if(night>.01)flash=ochreFlash(p,h,e1,e2)*night*(.45+.55*shade);
          float top=smoothstep(.55,1.95,h);
          vec3 alb=mix(vec3(.22,.12,.062),vec3(.64,.43,.25),smoothstep(.08,.90,shade));
          vec3 light=ambCol*(.25+.30*top)+sunCol*sunlit*(.48+.26*forward+.38*back)*(.05+.95*shade)*(.12+.88*top);
          light+=vec3(.82,.88,1.22)*flash*9.5;
          float aerial=1.-exp(-max(0.,t-.5)*.075);
          vec3 c=mix(alb*light,sky,aerial)+vec3(.66,.78,1.10)*flash*3.4*(1.-aerial);
          float w=(1.-alpha)*mass*fadeT;
          clouds+=w*c;
          alpha+=w;
        }
      }
    }
  }
  // Upper storm front.
  {
    float a=(2.28-height)/slope,b=(3.90-height)/slope;
    float entry=max(0.,min(a,b)),exitT=max(a,b);
    exitT=min(exitT,entry+8.5);
    exitT=min(exitT,maxDist);
    if(exitT>entry&&entry<40.){
      float ds=(exitT-entry)/8.;
      for(int i=0;i<8;i++){
        float t=entry+(float(i)+.5)*ds;
        if(t>ground||alpha>.985)break;
        float fadeT=1.-smoothstep(1.5,11.,t);
        float h=height+t*up;
        vec3 p=anchor+tangent*(OCHRE_S*t);
        float rho=ochreUpper(p,h,e1,e2);
        if(rho>.015&&fadeT>.01){
          float mass=1.-exp(-rho*clamp(maxDist-t+.5*ds,0.,ds)*.88);
          float occ=ochreShadow(p+sun*.12,h+elev*.80,e1,e2)*1.25;
          float shade=exp(-occ*2.0);
          float top=smoothstep(2.3,3.8,h);
          vec3 alb=mix(vec3(.55,.45,.33),vec3(.96,.87,.70),smoothstep(.05,.85,shade));
          vec3 light=ambCol*(.28+.30*top)+sunCol*sunlit*(.55+.30*forward+.65*back)*(.04+.96*shade)*(.15+.85*top);
          float aerial=1.-exp(-max(0.,t-.5)*.075);
          vec3 c=mix(alb*light,sky,aerial);
          float w=(1.-alpha)*mass*fadeT;
          clouds+=w*c;
          alpha+=w;
        }
      }
    }
  }
  gl_FragColor=fade*vec4(clouds+bgRgb*(1.-alpha),alpha+bgA*(1.-alpha));
}
