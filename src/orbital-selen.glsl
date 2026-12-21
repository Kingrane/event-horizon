// Orbital material for Selen (kind 12). Owned by the Selen flight profile.
float selenTerrace(float r){
  float t=clamp((r-.45)/.5,0.,1.)*3.;
  float i=floor(t);
  return (i+smoothstep(.16,.40,t-i))/3.;
}
float selenProfile(float q,float dep,float rimH,float peakH){
  if(q>=1.75)return 0.;
  float crest=exp(-pow((q-1.)/.13,2.));
  float apron=.24*exp(-pow((q-.98)/.44,2.));
  float h=rimH*(crest+apron)*(1.-smoothstep(1.25,1.75,q));
  if(q<1.){
    float t=clamp((q-.38)/.62,0.,1.);
    float y=t*3.,iy=floor(y),fr=y-iy;
    float wall=(iy+smoothstep(.16,.40,fr))/3.;
    h-=dep*(1.-wall);
    h+=peakH*exp(-pow(q/.24,2.));
  }
  return h;
}
void shadeSelen(in vec3 n,in vec3 p,in vec3 view,in vec3 sunDir,in vec3 axis,in float time,in float f,in float fres,inout float mu,out vec3 color,out vec3 emission,out vec3 rim){
  color=vec3(0.);emission=vec3(0.);rim=vec3(0.);
  // Selen (Nereid moon): airless pale pearl-silver regolith, dark maria basins,
  // terraced crater walls with exposed layered rock and bright fresh rims.
  float mariaField=fbm(p*1.85+vec3(2.4,-1.2,.8));
  float maria=smoothstep(.48,.70,mariaField);
  float r1=ridges(p*4.6+f*.75);
  float r2=ridges(p*3.1+f*.55);
  float r3=ridges(p*8.4+f*.9);
  float high=smoothstep(.50,.80,r1);
  float rimCrest=smoothstep(.80,.93,r3);
  float ridgeLine=smoothstep(.74,.88,r3)*(1.-smoothstep(.90,.97,r3));
  float wrinkle=smoothstep(.70,.86,r1);
  float wrinkleEdge=wrinkle*(1.-wrinkle);
  float terr=selenTerrace(r2);
  float ty=clamp((r2-.45)/.5,0.,1.)*3.;
  float tf=ty-floor(ty);
  float triser=smoothstep(.05,.30,tf)*(1.-smoothstep(.30,.62,tf));
  // Large impact craters on the unit sphere. The same centres, radii and
  // profiles are repeated in surface-selen.ts (makeSelenRegion).
  float crRim=0.,crFloor=0.,crWall=0.,crRiser=0.;
  vec3 grad3=vec3(0.);
  for(int i=0;i<18;i++){
    vec3 c=vec3(0.);
    float rad=0.,dep=0.,rimH=0.,peakH=0.;
    if(i==0){c=vec3(.285,.9444,.1638);rad=.096;dep=1.12;rimH=.27;peakH=0.;}
    else if(i==1){c=vec3(-.5524,.8333,-.0214);rad=.078;dep=.84;rimH=.30;peakH=.19;}
    else if(i==2){c=vec3(.469,.7222,-.5083);rad=.067;dep=1.15;rimH=.29;peakH=.18;}
    else if(i==3){c=vec3(-.0662,.6111,.7888);rad=.078;dep=.87;rimH=.28;peakH=0.;}
    else if(i==4){c=vec3(-.8038,.5,-.3224);rad=.081;dep=.78;rimH=.21;peakH=.17;}
    else if(i==5){c=vec3(.8221,.3889,-.4158);rad=.113;dep=.99;rimH=.25;peakH=.21;}
    else if(i==6){c=vec3(-.7159,.2778,.6405);rad=.089;dep=.87;rimH=.28;peakH=.20;}
    else if(i==7){c=vec3(-.3951,.1667,-.9034);rad=.106;dep=1.15;rimH=.28;peakH=0.;}
    else if(i==8){c=vec3(.9281,.0556,.3683);rad=.098;dep=.98;rimH=.30;peakH=0.;}
    else if(i==9){c=vec3(-.9983,-.0556,.0197);rad=.088;dep=.95;rimH=.30;peakH=.24;}
    else if(i==10){c=vec3(.7695,-.1667,-.6165);rad=.062;dep=1.13;rimH=.27;peakH=0.;}
    else if(i==11){c=vec3(.0799,-.2778,.9573);rad=.080;dep=1.07;rimH=.25;peakH=.22;}
    else if(i==12){c=vec3(-.7011,-.3889,-.5976);rad=.095;dep=.86;rimH=.27;peakH=.25;}
    else if(i==13){c=vec3(.8281,-.5,.2536);rad=.057;dep=.82;rimH=.22;peakH=.25;}
    else if(i==14){c=vec3(-.5409,-.6111,.5779);rad=.119;dep=.97;rimH=.32;peakH=0.;}
    else if(i==15){c=vec3(-.0773,-.7222,-.6873);rad=.089;dep=.85;rimH=.28;peakH=.20;}
    else if(i==16){c=vec3(.1935,-.8333,.5178);rad=.113;dep=1.17;rimH=.30;peakH=.17;}
    else {c=vec3(-.2593,-.9444,-.202);rad=.115;dep=1.13;rimH=.31;peakH=0.;}
    vec3 dvec=p-c;
    float dch=length(dvec);
    float q=dch/rad;
    if(q<1.75){
      float hA=selenProfile(min(q+.004,1.75),dep,rimH,peakH);
      float hB=selenProfile(max(q-.004,0.),dep,rimH,peakH);
      grad3+=dvec/max(dch,1e-4)*((hA-hB)/.008/rad);
      float crest=exp(-pow((q-1.)/.13,2.));
      crRim=max(crRim,crest*(1.-smoothstep(1.20,1.55,q)));
      if(q<1.){
        float t=clamp((q-.38)/.62,0.,1.);
        float y=t*3.,iy=floor(y),fr=y-iy;
        crFloor=max(crFloor,1.-smoothstep(.30,.42,q));
        float wallPart=smoothstep(.38,.48,q)*(1.-smoothstep(.94,1.,q));
        crWall=max(crWall,wallPart);
        crRiser=max(crRiser,wallPart*smoothstep(.10,.27,fr)*(1.-smoothstep(.27,.46,fr)));
      }
    }
  }
  // Project the crater gradient into the tangent plane and tilt the shading
  // normal. Scalar 3D fields keep cube-face seams continuous.
  grad3-=p*dot(p,grad3);
  float gm=length(grad3);
  float slope=min(gm*.0095,1.25);
  vec3 nrel=normalize(p-normalize(grad3+vec3(1e-6))*slope);
  float rawMu=dot(nrel,sunDir);
  // Short crisp airless terminator: no wide twilight wrap. The product
  // attenuates both the shared diffuse and the nebula ambient near the limb.
  mu=rawMu*smoothstep(.008,.05,rawMu);
  float lit=smoothstep(.008,.05,rawMu);
  float dust=fbm(p*42.+r1*1.8);
  float dust2=noise3(p*19.+r2*1.3);
  float macro=fbm(p*8.5+r1*.6+f);
  vec3 rego=mix(vec3(.44,.47,.52),vec3(.71,.72,.73),smoothstep(.28,.78,dust*.42+macro*.26+dust2*.42));
  vec3 rock=mix(vec3(.15,.17,.22),vec3(.34,.34,.35),smoothstep(.35,.8,dust2));
  float strata=.5+.5*sin((r2*9.+r1*5.+.8*dust2)*15.);
  rock=mix(rock,vec3(.44,.43,.42),strata*.36);
  vec3 albedo=mix(rego,vec3(.17,.19,.24),clamp(maria*.92+crFloor*.55,0.,.92));
  float ridgeRock=ridgeLine*(.28+.32*high)*(1.-maria*.5);
  albedo*=mix(1.,.62+.68*dust,.78);
  albedo*=mix(1.,.68+.58*dust2,.68);
  albedo*=mix(1.,.76+.44*macro,.58);
  albedo*=1.-.12*clamp(slope*.55,0.,1.);
  albedo=mix(albedo,vec3(.74,.75,.75),terr*(.14+.12*high)*(1.-maria*.5));
  albedo=mix(albedo,rock,triser*(.18+.22*high)*(1.-maria*.4));
  albedo=mix(albedo,albedo*vec3(.86,.88,.93),wrinkleEdge*.36);
  albedo=mix(albedo,rock,ridgeRock);
  float rockMask=clamp(crWall*(.52+.34*crRiser)+crRim*.08+slope*.46,0.,1.);
  albedo=mix(albedo,rock,rockMask*(.86+.14*strata));
  albedo=mix(albedo,vec3(.89,.90,.87),high*.22);
  albedo=mix(albedo,vec3(.94,.94,.90),clamp(crRim*.78+rimCrest*.30,0.,.86));
  albedo=mix(albedo,vec3(.17,.19,.24),clamp(crFloor*.60+maria*.24,0.,.76));
  // Fine regolith detail only when it is resolved.
  float footprint=length(fwidth(p));
  float nearDetail=1.-smoothstep(.0003,.0015,footprint);
  float dune=.5+.5*sin((r1*6.2+r2*2.4+dust2*1.3+dust*.8)*22.);
  albedo*=1.-nearDetail*.07*smoothstep(.55,.95,dune)*(1.-rockMask);
  if(nearDetail>.001){
    float fine=fbm(p*170.+r2*3.);
    albedo*=mix(1.,.88+.26*fine,nearDetail*.65);
  }
  // Rilles cut across the maria; they are wide enough to survive at orbital
  // resolution and fade smoothly as their footprint grows.
  float rille=abs(fbm(p*5.8+vec3(r1*.8,0.,f))-.5);
  float rilleW=fwidth(rille);
  float rilleMask=(1.-smoothstep(.004,.022,rille))*(1.-smoothstep(.02,.09,rilleW))*maria*.32;
  albedo=mix(albedo,vec3(.21,.225,.26),rilleMask);
  color=albedo;
  // Delicate teal fill reflected from Nereid's sunlit ocean.
  vec3 nx=normalize(vec3(.94,.18,.29));
  vec3 nz=normalize(cross(nx,vec3(-.12,1.,.21)));
  float a2=1.15+time*.018;
  vec3 toNereid=normalize(-(cos(a2)*nx+sin(a2)*nz));
  float nereidWrap=clamp(dot(nrel,toNereid)*.55+.45,0.,1.);
  float night=1.-smoothstep(0.,.35,rawMu);
  color=mix(color,color*vec3(.88,.99,1.03),nereidWrap*.75);
  // Nereid earthshine; also cancel most of the shared atmospheric ambient so
  // the airless night stays deep.
  emission=vec3(.009,.030,.034)*pow(nereidWrap,2.2)*(.22+.78*night)*(.55+.45*maria)*(.75+.25*dust)
    -color*vec3(.024,.038,.071)*.94*(1.-lit);
  rim=vec3(.10,.20,.28)*pow(fres,5.5)*smoothstep(.0,.22,rawMu)*.5;
}
