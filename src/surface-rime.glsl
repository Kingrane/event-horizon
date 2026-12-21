// Near-field material for Rime (surface kind 0). Owned by the Rime flight profile.
// Salt canyons and layered evaporite crust: white halite ledges, tan gypsum
// and dark oxide-stained shale on the cut walls, brine ice and wind-blown snow
// on the canyon floors. `s.height` is ship altitude; terrain elevation above
// the datum lives in local.y (10 m units).
vec4 shadeRime(SurfaceIn s){
  vec3 local=s.local; vec3 relative=s.relative; vec3 n=s.n; vec3 slope=s.slope; vec3 lightDir=s.lightDir; vec2 groundOffset=s.groundOffset;
  float salt=s.salt; float grit=s.grit; float vein=s.vein; float fracture=s.fracture; float width=s.width; float detailWeight=s.detailWeight;
  float height=s.height; float shadow=s.shadow; float haze=s.haze; float d=s.d;
  float h=local.y;
  float low=1.-smoothstep(-34.,-1.,h);
  float floorMask=smoothstep(.38,.86,low);
  float steep=clamp(1.-slope.y,0.,1.);
  float flatness=smoothstep(.74,.95,slope.y);
  vec3 view=normalize(vec3(-relative.x,max(2.,-relative.y),-relative.z));
  // Fine relief: salt grain and wind-packed crust.
  n=normalize(n+vec3(grit-.5,salt-.5,grit-.5)*.15*mix(.35,1.,detailWeight));
  // Layered evaporite beds: the dip of the beds is a continuous 3D field so
  // cliffs expose irregular stacked strata that lean, pinch and break instead
  // of following height contours. The period is thin enough to read as beds
  // from the air; the finer sub-beds fade with distance.
  float cellW=fwidth(h);
  float dip=noise3(vec3(local.xz*.0055,3.7))-.5;
  // Broad beds ~60 m thick, gently dipping; the field is sampled at low
  // frequency so the bands break naturally across cliffs without crawling.
  float bedWarp=h*.17+dip*14.+salt*2.6+vein*.8;
  float bedAW=fwidth(bedWarp);
  float bedFade=1.-smoothstep(.10,.55,bedAW);
  float bedA=abs(fract(bedWarp)-.5)*2.;
  float bedB=abs(fract(bedWarp*2.17+.37)-.5)*2.;
  float bedC=abs(fract(bedWarp*0.47+.11)-.5)*2.;
  float beds=clamp(bedA*.5+bedB*.34+bedC*.16,0.,1.);
  beds=mix(.5,beds,bedFade);
  // Palette: pale halite and gypsum beds with dark oxide shale seams.
  vec3 shale=mix(vec3(.075,.058,.052),vec3(.24,.17,.12),salt);
  vec3 gypsum=mix(vec3(.44,.34,.25),vec3(.68,.56,.42),salt);
  vec3 halite=mix(vec3(.70,.71,.69),vec3(.88,.88,.84),salt);
  float cliff=bedFade*smoothstep(.05,.30,steep);
  float seamC=exp(-abs(bedB-.5)*30.)*bedC;
  vec3 bedCol=mix(gypsum,halite,smoothstep(.25,.78,bedA));
  bedCol=mix(bedCol,shale,smoothstep(.50,.90,bedC)*(.22+.48*smoothstep(.35,.75,1.-salt)));
  bedCol=mix(bedCol,vec3(.27,.068,.022),exp(-vein*12.)*.48+smoothstep(.76,.96,bedC*.6+vein*.5)*.22);
  bedCol*=1.-seamC*.22;
  // Plateau crust: wind-polished halite with dust and frost patches.
  vec3 crust=mix(vec3(.43,.44,.45),vec3(.76,.765,.74),smoothstep(.28,.74,salt*.62+grit*.38));
  crust=mix(crust,vec3(.47,.36,.27),smoothstep(.55,.86,vein)*.40);
  float frost=smoothstep(.56,.97,n.y)*(.28+.72*smoothstep(.35,.75,salt))*(1.-floorMask*.45);
  crust=mix(crust,vec3(.79,.83,.86),frost*.70);
  // Oxide veins and fine cracks across the polished flats.
  float crackLine=exp(-fracture*70.)*.036/(width+.036);
  crust*=1.-.70*crackLine*(.4+.6*flatness);
  crust=mix(crust,vec3(.27,.085,.024),exp(-vein*12.)*.46*(1.-floorMask*.6));
  // Polygonal salt cracks resolve close to the camera and fade with distance.
  if(detailWeight>.01&&flatness>.05){
    vec3 cq=vec3(local.xz*.36,5.7+salt*.8);
    float c1=abs(noise3(cq)-.5);
    float cw=max(.0012,fwidth(cq.x)*.75);
    float crack=1.-smoothstep(cw*.5,cw*3.2+.035,c1);
    float c2=abs(noise3(cq*2.5+vec3(2.3,1.1,0.))-.5);
    crack=max(crack,(1.-smoothstep(cw*1.2,cw*4.4+.05,c2))*.62);
    crust=mix(crust,vec3(.40,.42,.44),crack*.42*detailWeight*flatness);
    float fgm=noise3(vec3(local.x*.13,local.z*.75,2.7))-.5;
    n=normalize(n+vec3(.92,0.,.39)*fgm*.28*detailWeight*flatness);
  }
  vec3 base=mix(crust,bedCol,cliff);
  // Canyon floors: dark frozen brine and grey ice.
  vec3 floorCol=mix(vec3(.075,.105,.145),vec3(.36,.42,.47),smoothstep(.38,.78,salt+grit*.32));
  base=mix(base,floorCol,floorMask*(1.-cliff*.55));
  // Low wind-driven snow: drifts pool in the floors and stream along the wind.
  vec2 wd=normalize(vec2(.78,.44));
  float al=dot(local.xz,wd),ac=dot(local.xz,vec2(-wd.y,wd.x));
  float flowA=noise3(vec3(al*.055-time*.085,ac*.24,h*.045));
  float flowB=noise3(vec3(al*.21-time*.30,ac*.86,h*.09+3.4));
  float gust=flowA*.62+flowB*.38;
  float driftPatch=smoothstep(.50,.88,low+(gust-.5)*.42+(salt-.5)*.16);
  float drift=driftPatch*flatness*(.58+.42*smoothstep(.30,.7,grit));
  vec3 snowCol=mix(vec3(.56,.65,.76),vec3(.87,.90,.94),smoothstep(.26,.78,grit*.5+salt*.5));
  base=mix(base,snowCol,drift*.94);
  // Wind-combed ripples on the snow surface.
  if(drift>.02&&detailWeight>.01){
    float rip=noise3(vec3(al*.35+time*.18,ac*1.4,local.y*.6))-.5;
    n=normalize(n+vec3(wd.x,0.,wd.y)*rip*.5*detailWeight*drift);
  }
  // Lighting: warm grazing sun, cold sky fill.
  float facing=max(0.,dot(n,lightDir));
  vec3 sunCol=vec3(2.9,1.86,1.02);
  vec3 amb=vec3(.086,.108,.154);
  vec3 col=base*(.56+.70*grit)*(amb+sunCol*facing*shadow);
  // Bed edges catch a bright lip on the sunward face of each ledge.
  col+=sunCol*base*cliff*seamC*facing*shadow*.055;
  // Brine sheen on floors, salt glint on crust and snow sparkle up close.
  float glint=pow(max(0.,dot(reflect(-lightDir,n),view)),24.)*(.25+.75*salt)*(1.-drift*.5);
  col+=vec3(1.,.95,.86)*glint*shadow*.32;
  float sparkle=pow(max(0.,dot(reflect(-lightDir,n),view)),110.)*detailWeight*drift;
  col+=vec3(.86,.92,1.)*sparkle*shadow*1.25;
  // Streaming snow dust that skips across the low floors.
  float veil=smoothstep(.48,.84,flowA*.60+flowB*.40);
  float veilMask=veil*flatness*smoothstep(.10,.55,low)*(.4+.6*smoothstep(.3,.8,low));
  col+=mix(vec3(.42,.52,.64),vec3(.88,.92,.96),.30+.70*facing*shadow)*veilMask*.40;
  // Cold near-surface haze ties the crust to the air pass.
  col=mix(col,vec3(.17,.24,.36)*(.42+.58*shadow),haze*.58);
  return terrainColor(col,d);
}
