// Near-field material for Selen (surface kind 12). Owned by the Selen flight profile.
vec4 shadeSelen(SurfaceIn s){
  vec3 local=s.local; vec3 n=s.n; vec3 lightDir=s.lightDir;
  float salt=s.salt; float grit=s.grit; float vein=s.vein; float fracture=s.fracture; float width=s.width;
  float detailWeight=s.detailWeight; float shadow=s.shadow; float d=s.d;
  // Selen (Nereid moon): airless pale regolith, exposed layered rock on
  // terraced crater walls and scarps, sharp terminator with no haze.
  float steep=smoothstep(.06,.30,1.-n.y);
  float strata=.5+.5*sin(local.y*.55+salt*3.4+noise3(vec3(local.xz*.03,local.y*.08))*4.);
  float mareField=fbm(vec3(local.xz*.012+vec2(9.3,-4.1),local.y*.018));
  float mare=smoothstep(.56,.74,mareField);
  float tone=smoothstep(.28,.74,salt*.58+grit*.28+mareField*.34);
  vec3 rego=mix(vec3(.26,.27,.29),vec3(.50,.51,.52),tone);
  rego=mix(rego,vec3(.16,.175,.205),mare*.46);
  rego*=mix(vec3(1.),vec3(.90,.985,1.02),.45);
  rego*=.82+.28*grit;
  // Layered rock exposed along terraces, crater walls and steep scarps.
  vec3 rock=mix(vec3(.08,.095,.12),vec3(.23,.225,.22),strata);
  rock=mix(rock,vec3(.37,.36,.34),smoothstep(.55,.9,salt)*.30);
  float crack=exp(-fracture*46.)*width/(width+.045);
  rock*=1.-.42*crack;
  rego*=1.-.16*crack;
  // Exposed layered rock is slightly brighter than dark basalt and catches the
  // low sun on terraced scarps.
  rock=mix(rock,vec3(.44,.42,.39),smoothstep(.58,.92,strata)*.42);
  float rockMask=clamp(steep*(.74+.26*strata)+smoothstep(.78,.97,1.-n.y)*.35,0.,1.);
  vec3 albedo=mix(rego,rock,rockMask);
  albedo*=1.-.10*steep*crack;
  // Multi-scale regolith: broad dust mottling, winded swells, pebbles, fine
  // grain. Each octave fades before it reaches the texel footprint.
  float detail=detailWeight;
  float mottle=noise3(vec3(local.xz*.38,local.y*.05));
  float swell=fbm(vec3(local.xz*1.15,local.y*.11));
  float mottle2=noise3(vec3(local.xz*3.4,local.y*.24));
  float fine=noise3(vec3(local.xz*11.0,local.y*.45));
  float micro=noise3(vec3(local.xz*31.0,local.y*1.4));
  albedo*=mix(1.,.76+.46*mottle,detail*.90);
  albedo*=mix(1.,.80+.40*swell,detail*.85);
  albedo*=mix(1.,.84+.32*mottle2,detail*.75);
  albedo*=mix(1.,.86+.28*fine,detail*.65);
  albedo*=mix(1.,.88+.24*micro,detail*.45);
  float ripples=.5+.5*sin(local.x*1.15+swell*7.4+mottle*5.2);
  float rippleMask=smoothstep(.52,.92,ripples)*detailWeight*(1.-rockMask);
  albedo*=1.-.13*rippleMask;
  float pebbles=smoothstep(.70,.90,noise3(vec3(local.xz*4.6,local.y*1.1)));
  float pebbleB=smoothstep(.74,.92,noise3(vec3(local.xz*13.0,local.y*2.0)));
  albedo*=1.-(.34*pebbles+.28*pebbleB)*detail;
  // A few thin regolith swells catch the light slightly brighter.
  float dustSwell=smoothstep(.54,.86,swell);
  albedo=mix(albedo,albedo*vec3(1.20,1.18,1.14),dustSwell*detail*.35);
  // Airless direct sunlight from Eos with a crisp local terminator. The low
  // sun in the landing frame (lightDir.y ~ 0.04) leaves the horizon ridge in
  // cool shade, so the fill supplies the dark-side readability without haze.
  float ndl=dot(n,lightDir);
  float facing=max(0.,ndl);
  float crisp=smoothstep(-.006,.016,ndl);
  float sunUp=smoothstep(-.042,-.010,lightDir.y);
  vec3 sunCol=vec3(1.72,1.57,1.32);
  vec3 ambient=vec3(.0072,.0080,.0097);
  // Bounce from Nereid's sunlit ocean: faint near-side fill tinted teal on
  // upward-facing regolith, vanishing as the local sun drops below the limb.
  float nadir=clamp(n.y,0.,1.);
  float nereidUp=smoothstep(-.06,.10,lightDir.y);
  vec3 coolFill=vec3(.006,.022,.027)*(.42+.58*nereidUp)*(.55+.45*nadir)*(.85+.15*detailWeight);
  // Soft bounce from sunlit Eos-facing scarps tints shadowed terraces slightly.
  vec3 bounce=vec3(.010,.010,.011)*clamp(facing*.5+.5,0.,1.)*smoothstep(.0,.25,ndl);
  vec3 target=albedo*(sunCol*facing*crisp*sunUp*shadow+ambient+coolFill+bounce);
  // terrainColor applies the shared atmospheric day tint and warm dusk. Selen
  // has no atmosphere, so pre-compensate and strip the dusk while keeping the
  // shared blend alpha untouched.
  float dayT=smoothstep(-.16,.19,lightDir.y);
  vec3 tcShadow=mix(vec3(.047,.094,.21),vec3(1.),dayT);
  vec3 tcDusk=vec3(.18,.062,.015)*exp(-abs(lightDir.y)*13.)*smoothstep(100.,2300.,d);
  vec3 col=max(vec3(0.),target/max(tcShadow,vec3(.02)));
  vec4 outCol=terrainColor(col,d);
  outCol.rgb=max(vec3(0.),outCol.rgb-tcDusk);
  return outCol;
}
