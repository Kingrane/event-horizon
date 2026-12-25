varying vec2 uv0;
uniform mat3 frame;
uniform vec2 plane;
uniform vec3 eye, pole;
uniform sampler2D paths, sky, matter, pathZ, archive;
uniform float reduced, jump;
uniform float opening;
uniform float time, critical, warp, fold, phase, quality, pixels;
uniform float uFed,uStarGain, uRing, uHalo, uBlack, uDensity;
uniform float uTemp, uBright, uSat, uContrast, uDetail, uTurb, uSpeed, uHot, uGlow, uLegacy;
uniform vec3 uOuter, uInner;
vec2 pairAt(int i,int j) {
  return vec2(texelFetch(paths,ivec2(i,j),0).r,texelFetch(paths,ivec2(i+1,j),0).r);
}
float inverseR(int i,float fx,float phi){
  float row=phi*(48./PI);
  int j=int(row);
  vec2 s=mix(pairAt(i,j),pairAt(i,j+1),fract(row));
  return mix(s.x,s.y,fx);
}
vec3 skyColor(vec3 ray) {
  ray.xz=mat2(cos(phase),sin(phase),-sin(phase),cos(phase))*ray.xz;
  vec2 uv=vec2(atan(ray.x,-ray.z)/TAU,asin(clamp(ray.y,-1.,1.))/PI)+.5;
  return textureLod(sky,uv,max(0.,log2(4096.*plane.x/(PI*pixels))-.48)).rgb*uStarGain;
}
// Fine turbulence already approaches a pixel. Avoid three subpixel octaves
// per inner-loop evaluation, keeping the large eddies fully resolved.
float detail(vec3 p) {
  float n=.54*noise3(p);
  p=p.yzx*2.08+vec3(3.1,-1.7,5.3);
  n+=.265*noise3(p);
  p=p.yzx*2.08+vec3(3.1,-1.7,5.3);
  return n+.13*noise3(p)+.056;
}
// Kerr-inspired relativistic frequency shift (prograde spin a* ~ 0.72, Rs = 1):
// Normalized at r_ref = 3.6 Rs so the overall disk exposure and lensed lower arc
// keep full cinema impact while delivering real Doppler beaming + gravitational
// redshift toward the horizon. Zero pow/log calls in the inner loop.
vec2 relShift(float r,float vel,float k){
  float rSafe=max(r,1.15);
  float beta=min(inversesqrt(2.*max(rSafe-.85,.35)),.66);
  float invGamma=sqrt(max(1.-beta*beta,.20));
  float gGrav=sqrt(max(1.-1./rSafe,.20))*1.178; // 1.0 at r = 3.6 Rs
  float g=clamp(gGrav*invGamma/max(1.-beta*vel*k,.36),.42,1.62);
  float beam=clamp(g*g*sqrt(g),.28,3.25); // ~ g^2.5 (balanced Liouville beaming)
  float shift=clamp((g-.96)*1.65,-.88,.95);
  return vec2(beam,shift);
}
// Physically inspired blackbody Doppler color shift:
// approaching gas shifts crisp silver/ice-blue-white;
// receding gas shifts cool smoky bronze/taupe (no orange oversaturation).
vec3 dopplerTint(vec3 c,float shift){
  float hot=clamp(shift,0.,1.);
  float cool=clamp(-shift,0.,1.);
  float lum=dot(c,vec3(.2126,.7152,.0722));
  float w=smoothstep(.02,.38,lum);
  vec3 blueShift=mix(vec3(1.),vec3(.68,.89,1.36),hot*.84);
  vec3 redShift=mix(vec3(1.),vec3(1.06,.75,.58),cool*.70);
  vec3 outC=c*blueShift*redShift;
  // Crisp hot blue-white core lift on fastest approaching plasma filaments.
  outC+=vec3(.34,.60,1.12)*(hot*hot)*smoothstep(.12,1.3,lum)*.24;
  return mix(c,outC,.50+.50*w);
}
// Palette matched to the reference: smoky taupe-bronze, desaturated copper,
// cool champagne, ivory and pearl white — orange restrained to rare hot veins.
vec3 plasmaPalette(float t){
  t=clamp(t,0.,1.);
  vec3 c=mix(vec3(.018,.014,.012),vec3(.076,.050,.038),smoothstep(0.,.14,t));
  c=mix(c,vec3(.195,.128,.092),smoothstep(.11,.32,t));
  c=mix(c,vec3(.38,.268,.196),smoothstep(.30,.52,t));
  c=mix(c,vec3(.63,.46,.34),smoothstep(.50,.70,t));
  c=mix(c,vec3(.82,.68,.53),smoothstep(.68,.86,t));
  c=mix(c,vec3(.94,.84,.70),smoothstep(.84,.96,t));
  c=mix(c,vec3(.99,.96,.91),smoothstep(.95,1.,t));
  return c;
}
// Separate local advection from orbital shear. These wavelengths are in
// simulation units; enlarging the hole does not stretch every filament.
uniform float rs;
float filigree(vec3 pos,float r,float t,float footprint,float height){
  vec3 n=pos/r;
  float angle=atan(n.z,n.x);
  float advection=.005*t+sin(t*.084)*(.074/pow(max(r,3.),1.5)-.005)/.084;
  vec2 dir=vec2(cos(angle-advection),sin(angle-advection));
  vec2 along=dir*(r*rs);
  float radius=r*rs;
  float drift=noise3(vec3(along*.026,radius*.057+t*.011));
  float soft=detail(vec3(along*.14+drift,radius*.34+t*.022));
  vec2 shearLanes=vec2(drift,soft)*2.4;
  float streams=noise3(vec3(along*.68+shearLanes,radius*.71+soft*2.7));
  float bend=radius+(drift-.5)*5.8+(soft-.5)*2.1+.08*height;
  float roil=detail(vec3(along*.38+soft*.86,bend*.58));
  float vort=detail(vec3(along*1.17+vec2(streams,drift)*2.,bend*1.91+t*.059));
  float radial=bend+.66*(roil-.5)+.46*(streams-.5)+.38*(vort-.5);
  float fine=noise3(vec3(along*.40,radial*2.7+.23*t));
  float field=.27*soft+.23*roil+.12*drift+.21*streams+.17*vort;

  float aa=footprint*rs;
  field+=(vort-.5)*.09*(1.-smoothstep(.07,.55,aa));
  field+=(fine-.5)*.20*(1.-smoothstep(.07,.55,aa));
  float hot=exp(-19.*abs(soft+.31*(roil-.5)-.61));
  field+=hot*.21*(1.-smoothstep(.04,1.2,aa));
  if(aa<.16){
    float wide=radial+.135*fine+.06*roil;
    float tiny=detail(vec3(along*.88,wide*9.+t*.083));
    float silk=noise3(vec3(along*2.1,wide*36.+tiny*.7));
    field+=(tiny-.5)*.24*(1.-smoothstep(.02,.16,aa));
    field+=.28*(silk-.5)*(1.-smoothstep(.005,.04,aa));
  }
  return field;
}
// Height in simulation units. Follow the same differential rotation as
// the fine filaments so relief drifts with the plasma on either face.
float crestHeight(vec3 p){
  float t=time*uSpeed;
  float r=max(1.,length(p));
  float a=atan(p.z,p.x)-.005*t-sin(t*.084)*(.074/pow(max(r,3.),1.5)-.005)/.084;
  vec2 flow=vec2(cos(a),sin(a))*r*rs;
  float swell=detail(vec3(flow*.095,r*rs*.25+t*.022));
  float fold=noise3(vec3(flow*.38,r*rs*.87+2.6*swell));
  return .11+.84*smoothstep(.22,.83,swell+.28*(fold-.5));
}
// Coordinate along a conical layer, with turbulence dragged in a Keplerian shear.
// Slow, radially sheared overdensities shared by both disk looks. Use the
// advected unit circle so crossing the azimuth seam cannot pop the pattern.
float streamGain(vec2 d,float fil,float eddy,float knots,float footprint){
  float lane=noise3(vec3(d*2.7+vec2(eddy,knots)*.74,fil*3.1+eddy*.5));
  float breakup=.70*(lane-.5)+.46*(knots-.5)+.32*(eddy-.5);
  float gain=smoothstep(-.28,.28,breakup);
  return mix(.61+.75*gain,1.,smoothstep(.055,.32,footprint));
}
// Large-scale spiral density waves visible even from 9.5 Rs (zero extra texture fetches).
float macroWave(vec2 d,float r,float eddy){
  float spiral=atan(d.y,d.x)-log(max(r,1.6))*2.8;
  float arm=.5+.5*sin(spiral*2.0+(eddy-.5)*3.1);
  float patchiness=.5+.5*sin(spiral*3.0-r*.85+(eddy-.5)*4.2);
  float env=smoothstep(2.9,5.0,r);
  return mix(1.,.64+.68*(arm*.62+patchiness*.38),env*.82);
}
// Coherent localized Kelvin-Helmholtz spiral eddies (0 texture fetches, exact azimuth wrap).
float hash21(vec2 p){
  p=fract(p*vec2(123.34,456.21));
  p+=dot(p,p+45.32);
  return fract(p.x*p.y);
}
vec3 localVortex(float a,float r,float tt,float footprint){
  if(r<2.75||r>10.5||footprint>.14)return vec3(0.);
  float fade=(1.-smoothstep(.038,.14,footprint))*smoothstep(2.75,3.95,r)*(1.-smoothstep(8.2,10.5,r));
  if(fade<.005)return vec3(0.);
  float ang=(a+PI)/TAU;
  float drift=sin(tt*.052)*.14;
  vec2 uv=vec2((ang+drift)*12.,r*1.05);
  float cx=mod(floor(uv.x),12.);
  float cy=floor(uv.y);
  vec2 f=fract(uv)-.5;
  float h1=hash21(vec2(cx,cy));
  float h2=hash21(vec2(cx+17.3,cy-9.1));
  float presence=smoothstep(.34,.68,h1);
  vec2 center=vec2(h2-.5,fract(h1*7.31)-.5)*.32;
  vec2 p=f-center;
  float falloff=exp(-dot(p,p)*16.)*presence*fade;
  float spinSign=h1>.52?1.:-1.;
  vec2 swirl=vec2(-p.y,p.x)*spinSign*falloff*2.2;
  float rim=(smoothstep(-.02,.18,p.x*spinSign)-smoothstep(-.02,.18,-p.x*spinSign))*falloff;
  return vec3(swirl,rim);
}
// Fast 1-tap inward self-shadowing from hotter inner plasma ridges (exact sweet spot for 60+ FPS).
vec3 foldLight(vec2 d,float r,float fil,float eddy,float h,float footprint){
  if(footprint>.095||r<2.95)return vec3(1.);
  float weight=(1.-smoothstep(.024,.095,footprint))*smoothstep(2.95,4.25,r);
  if(weight<.005)return vec3(1.);
  vec2 tang=vec2(-d.y,d.x);
  vec3 p=vec3(d*(r*2.55)+eddy*.92,fil*5.6+h*.42);
  float here=noise3(p);
  float inner=noise3(p-vec3(d*.26+tang*.07,.54));
  float ridge=here-inner;
  float shade=smoothstep(.02,.34,-ridge)*smoothstep(.34,.74,inner);
  float rim=smoothstep(.04,.42,ridge);
  return vec3(1.)+weight*(rim*vec3(.44,.31,.19)-shade*vec3(.58,.66,.74));
}
// Slow orbiting non-axisymmetric density wave for believable inner-disk light asymmetry.
float coreAsymmetry(float a,float r,float tt){
  float w=a-tt*.052-log(max(r,1.5))*1.75;
  float m1=.5+.5*sin(w);
  float m2=.5+.5*sin(w*2.0+1.1);
  float env=smoothstep(2.45,3.35,r)*(1.-smoothstep(6.2,10.5,r));
  return mix(1.,.74+.54*(m1*.70+m2*.30),env*.84);
}
// Sparse smoky bronze/charcoal dust wisps hovering near the outer accretion edge.
vec4 outerDust(vec2 d,float r,float tt,float eddy,float altitude){
  if(r<6.4||r>12.8)return vec4(0.);
  float band=smoothstep(6.4,8.0,r)*(1.-smoothstep(9.8,12.8,r));
  float clump=noise3(vec3(d*(r*.44)+vec2(eddy*.85,-tt*.009),r*.68+altitude*.35));
  float wisp=smoothstep(.38,.76,clump+(eddy-.5)*.48)*band*(1.-altitude*altitude*.65);
  float rimGlow=exp(-abs(r-8.1)*.92)*smoothstep(.32,.74,clump);
  vec3 col=mix(vec3(.020,.012,.009),vec3(.23,.12,.054),rimGlow*.88)+vec3(.70,.38,.18)*rimGlow*wisp*.54;
  return vec4(col,wisp*.49);
}
vec4 plasmaLegacy(vec3 pos,float r,float altitude,float grainSize) {
  if(r<2.36||r>16.6)return vec4(0.);
  float tt=time*uSpeed;
  vec3 v=pos/r;
  float vel=dot(normalize(cross(pole,v)),normalize(eye-pos+vec3(1e-8)));
  // Stronger Keplerian differential shear (inner belt runs noticeably faster
  // than outer dust) with a periodic cap so filaments never smear over minutes.
  float spin=tt*.022+sin(tt*.056)*(.52*pow(4./r,1.5)-.34);
  float nearGas=1.-smoothstep(.2,4.4,distance(pos,eye));
  float a=atan(v.z,v.x)-spin;
  vec2 d=vec2(cos(a),sin(a));
  vec3 vortex=localVortex(a,r,tt,grainSize);
  vec2 dv=d+vortex.xy*.22;
  vec3 p=vec3(dv*r,r*2.4+altitude*.16);
  // Use 3-octave detail() instead of 6-octave fbm() (halves grain fetches
  // while keeping identical macro eddies and eliminating subpixel aliasing).
  float eddy=.5+(detail(p*1.45+vec3(0.,0.,tt*.1))-.5)*uTurb;
  float ragged=smoothstep(3.35,6.8,r);
  float knots=detail(vec3(dv*r*3.8+vortex.xy*.55,r*8.2+eddy*2.6+altitude*.20));
  float curl=detail(vec3(dv*r*2.2+vec2(knots,eddy)*1.5+vortex.xy*.95,r*3.2+tt*.22));
  float fil=r+.20*(curl-.5)*(.37+ragged+nearGas)+(.12+.56*ragged)*(eddy-.5)+ragged*.20*(knots-.5)+vortex.y*.16;
  float swirl=noise3(vec3(dv*3.2+vortex.xy*.4,fil*8.5));
  float hot=detail(vec3(d*r*.84,fil*13.+swirl*.72));
  float wisps=noise3(vec3(d*11.,fil*42.+hot*1.8));
  // Differential rotation tears the edge of each opaque sheet into
  // a narrow hot skin. Sample at two depths to keep structure in parallax.
  float shear=fil+.045*(knots-.5)+.026*altitude*(curl-.3);
  float front=noise3(vec3(d*(4.8+2.2*ragged),shear*17.-tt*.058));
  float fracture=front+.28*(wisps-.5)+.19*(curl-.5);
  float skin=exp(-abs(fracture-.52)*31.)*smoothstep(.38,.66,hot);
  float strands=hot*.53+swirl*.24+(wisps*.12+curl*.11)*uDetail;
  float micro=filigree(pos,r,tt,grainSize,altitude);
  float structure=mix(.30,.92,nearGas);
  strands=mix(strands,micro,structure);
  strands+=.18*(micro-.51);
  strands=mix(strands,.5,.56*smoothstep(.022,.19,grainSize));
  float ripples=grainSize>.09?knots:detail(vec3(d*r*7.5,fil*22.+knots*.25));
  float torn=r+1.35*(knots-.5)+.62*(ripples-.5);
  float innerSoft=smoothstep(2.40,3.14,r);
  float edge=innerSoft*(1.-smoothstep(5.45,9.05,torn));
  edge+=(.010+.072*smoothstep(11.,27.,length(eye)))*smoothstep(6.4,9.6,r)*(1.-smoothstep(10.,16.5,r+eddy*2.))*uDensity;
  float emission=exp2((strands-.48)*7.2+(eddy-.48)*4.4+ragged*((knots-.5)*6.0+(ripples-.51)*5.2));
  float rHeat=max(r,2.68);
  vec2 rsDop=relShift(rHeat,vel,.88);
  float doppler=rsDop.x;
  float asym=coreAsymmetry(a,r,tt);
  float heat=pow(3.3/rHeat,2.14)*doppler*asym*(1.-nearGas*.54);
  heat*=.86+.24*smoothstep(2.8,4.7,r);
  float temp=clamp(sqrt(heat)*1.02+.45*(strands-.5)-.18*ragged+rsDop.y*.19+vortex.z*.11,0.,1.);
  temp=clamp(temp+(uTemp-.5)*.7,0.,1.);
  vec3 tint=plasmaPalette(temp);
  float thickness=pow(max(0.,1.-altitude*altitude*.76),1.28);
  float outerOpen=mix(1.,.86,smoothstep(4.2,7.0,r));
  float alpha=clamp(edge*outerOpen*(.24+min(emission,2.)*.68)*thickness,0.,1.);
  vec3 embers=vec3(.90,.43,.17)*ragged*pow(max(0.,1.-abs(ripples-.57)*8.),3.)*uHot;
  vec3 radiance=tint*heat*min(emission,5.6)*1.02+embers*.17;
  float vein=smoothstep(.605,.78,micro)*smoothstep(.41,.66,eddy+.17*(ripples-.4));
  radiance*=1.-nearGas*.44;
  radiance+=vec3(.92,.35,.14)*vein*(.58+nearGas*1.45);
  float ridge=exp(-40.*abs(micro+.18*(curl-.5)-.628));
  radiance+=vec3(.93,.46,.21)*ridge*(.26+nearGas*.75)*ragged;
  radiance*=mix(.38,1.14,smoothstep(.28,.64,micro));
  if(nearGas>.01){
    float sheet=filigree(pos,r,tt*1.21+6.,grainSize,altitude-.72);
    float filament=exp(-32.*abs(.54-micro-.19*(sheet-.51)));
    float trough=smoothstep(.54,.77,.65*sheet+.35*micro);
    vec3 surface=vec3(.039,.024,.016)*(.38+sheet)*trough;
    surface+=plasmaPalette(.38+trough*.55)*(.026+trough*.51);
    surface+=vec3(.95,.46,.18)*filament*(.07+trough*.85);
    radiance=mix(radiance,surface,nearGas*.87);
  }
  radiance+=vec3(.78,.54,.33)*max(0.,curl-.46)*edge*.43;
  float grainHeat=clamp(.26+1.52*strands+.56*(curl-.52),.30,1.24);
  float opacityBand=smoothstep(.29,.64,fracture)*(.3+.7*ragged);
  radiance*=grainHeat*vec3(1.,.96,.90)*(1.12-.44*opacityBand);
  // Absorption between luminous filaments, strongest on the cooler face.
  float mantle=ragged*smoothstep(.41,.70,knots+.32*(curl-.5));
  radiance*=exp(-vec3(1.00,1.20,1.34)*mantle);
  float boundary=exp(-abs(knots+.32*(curl-.5)-.55)*38.);
  radiance+=vec3(1.42,.52,.20)*boundary*ragged*edge*smoothstep(.38,.60,eddy);
  radiance+=skin*edge*heat*mix(vec3(2.5,2.0,1.38),vec3(3.1,1.12,.38),ragged);
  radiance+=vec3(.34,.22,.13)*heat*edge*(.35+.65*curl)*(1.-ragged);
  radiance*=streamGain(d,fil,eddy,knots,grainSize)*macroWave(d,r,eddy)*foldLight(dv,r,fil,eddy,altitude,grainSize);
  radiance*=1.+.24*vortex.z;
  radiance+=vec3(.92,.66,.39)*max(0.,vortex.z)*edge*.32;
  radiance+=vec3(1.15,.44,.18)*ridge*ragged*max(.0,eddy-.45)*1.95;
  if(r>6.5 && grainSize<.18){
    vec4 dust=outerDust(d,r,tt,eddy,altitude);
    radiance=mix(radiance,dust.rgb,dust.a*.80);
    alpha=clamp(alpha+dust.a*.46*uDensity,0.,1.);
  }
  // Relativistic Doppler/gravitational blackbody temperature shift.
  radiance=dopplerTint(radiance,rsDop.y);
  radiance*=uGlow;
  float lum=dot(radiance,vec3(.299,.587,.114));
  radiance=mix(vec3(lum),radiance,uSat*.81);
  radiance=pow(max(radiance,vec3(0.)),vec3(max(.01,uContrast)));
  radiance*=uBright;
  radiance/=1.+.18*radiance.r+.05*radiance.b;
  // Soft volumetric feather near the edges while keeping the lensed lower arc vivid.
  alpha=max(alpha,mix(.88,.72,smoothstep(4.4,7.6,r))*edge*thickness);
  return vec4(radiance,alpha);
}
// Fibre-driven plasma: hundreds of thin luminous filaments stretched along the
// shear, over dark smoky bronze clumps and a hot ivory inner flow.
vec4 plasma(vec3 pos,float r,float altitude,float grainSize) {
  if(uLegacy>.5) return plasmaLegacy(pos,r,altitude,grainSize);
  if(r<2.36||r>16.6)return vec4(0.);
  float tt=time*uSpeed;
  vec3 v=pos/r;
  float vel=dot(normalize(cross(pole,v)),normalize(eye-pos+vec3(1e-8)));
  float spin=tt*.020+sin(tt*.063)*(.48*pow(4./r,1.5)-.33);
  float nearGas=1.-smoothstep(.2,4.2,distance(pos,eye));
  float a=atan(v.z,v.x)-spin;
  vec2 d=vec2(cos(a),sin(a));
  vec3 vortex=localVortex(a,r,tt,grainSize);
  vec2 dv=d+vortex.xy*.24;
  float ragged=smoothstep(3.3,6.8,r);
  // Large eddies, cloud field and radial warp of the filament sheets.
  float eddy=.5+(detail(vec3(dv*r+vortex.xy*.4,r*2.2+altitude*.16)+vec3(0.,0.,tt*.06))-.5)*uTurb;
  float cloud=detail(vec3(dv*(r*.72)+vec2(0.,eddy*.4)+vortex.xy*.5,r*1.55+tt*.014));
  float warpA=noise3(vec3(dv*2.4+vortex.xy*.45,r*2.2+tt*.04));
  float warpB=noise3(vec3(dv*5.4+vec2(eddy,warpA)*1.6,r*4.8-tt*.06));
  float fil=r+(.28+.5*ragged)*(eddy-.5)+.24*(warpA-.5)+.12*(warpB-.5)+vortex.y*.18;
  // Anisotropic ridge noise: high radial frequency, calm azimuthal frequency for silky flow.
  float n0=noise3(vec3(d*1.8,fil*8.0+tt*.018));
  float n1=noise3(vec3(d*3.1,fil*18.+tt*.026));
  float n2=noise3(vec3(d*4.8+vec2(eddy,warpA)*1.3,fil*35.-tt*.045));
  float n3=noise3(vec3(d*7.4+vec2(warpB,eddy)*1.8,fil*67.+tt*.06));
  float f0=pow(max(0.,1.-abs(n0*2.-1.)),4.);
  float f1=pow(max(0.,1.-abs(n1*2.-1.)),9.);
  float f2=pow(max(0.,1.-abs(n2*2.-1.)),12.);
  float f3=pow(max(0.,1.-abs(n3*2.-1.)),16.);
  // Fine threads thin out toward the outer and front clouds.
  // Fine threads thin out toward the outer and front clouds and stay dim so
  // the bright inner flow reads as ivory against bronze smoke.
  float outerFade=1.-.78*smoothstep(6.2,10.,r);
  float fibers=f0*.42+(f1*.52+f2*.34+f3*.20)*uDetail*outerFade;
  float strands=.24+fibers*.40+.22*(eddy*.6+warpA*.4-.5);
  // Dark smoky clumps dominate the outer disk and the front of the flow.
  float cval=cloud+.18*(eddy-.5)+.08*(warpB-.5);
  float clump=smoothstep(.36,.56,cval);
  clump*=smoothstep(2.85,4.05,r)*(1.-.30*smoothstep(10.5,15.,r))*(.66+.34*smoothstep(-.4,.6,altitude));
  clump=min(clump,.96)*uDensity;
  float dense=1.-.90*clump;
  // Broad luminous halo from the inner plasma wraps the upper and lower arcs,
  // like the reference's soft, billowing glow instead of an isolated wire ring.
  float arcWidth=.55+.55*eddy+.35*warpA;
  float arcGlow=exp(-max(0.,r-2.48)/max(.35,arcWidth))*(.55+.45*smoothstep(.15,.5,eddy));
  arcGlow*=1.+.55*(noise3(vec3(d*3.,fil*3.+tt*.03))-.5);
  float emission=exp2((strands-.5)*7.2+(eddy-.5)*3.0+ragged*(warpB-.5)*2.8)*dense+arcGlow*.45;
  if(nearGas>.01){
    float g=detail(vec3(d*r*1.5,fil*2.2+tt*.045)+vec3(eddy,warpA,cloud)*1.2);
    strands+=nearGas*.12*(g-.5);
    emission*=1.+nearGas*.3*(g-.5);
  }
  strands=mix(strands,.5,.45*smoothstep(.03,.24,grainSize));
  float rHeat=max(r,2.68);
  vec2 rsDop=relShift(rHeat,vel,.76);
  float doppler=rsDop.x;
  float asym=coreAsymmetry(a,r,tt);
  float heat=pow(3.3/rHeat,2.14)*doppler*asym*(1.-nearGas*.4);
  heat*=.86+.25*smoothstep(2.8,4.7,r);
  float baseT=pow(clamp(3.3/rHeat,0.,1.),1.0);
  float temp=clamp(baseT*1.20+.38*(strands-.5)+.18*(eddy-.5)-.46*clump+.12*(f0-.2)+rsDop.y*.14+vortex.z*.08,0.,1.);
  temp=clamp(temp+(uTemp-.5)*.7,0.,1.);
  vec3 paint=plasmaPalette(temp);
  float edge=smoothstep(2.40,3.16,r)*(1.-smoothstep(5.45,9.05,r+.85*(warpB-.5)+.5*(warpA-.5)));
  edge+=(.010+.072*smoothstep(11.,27.,length(eye)))*smoothstep(6.4,9.6,r)*(1.-smoothstep(10.,16.5,r+eddy*2.))*uDensity;
  float thickness=pow(max(0.,1.-altitude*altitude*.76),1.28);
  float outerOpen=mix(1.,.86,smoothstep(4.2,6.8,r));
  float alpha=clamp(edge*outerOpen*thickness*(.10+.28*min(emission,2.)+.24*fibers+.56*clump),0.,1.);
  vec3 radiance=paint*heat*min(emission,6.)*1.55;
  // Dim bronze body of the dark clouds, with a little self-emission.
  radiance=mix(radiance,paint*.09*heat+vec3(.008,.005,.003),clump*.9);
  // Glowing copper rims where dark clouds meet the hot flow.
  float rim=exp(-pow(abs(cval-.47)/.075,2.));
  radiance+=vec3(.94,.56,.28)*rim*edge*(.35+.65*smoothstep(.3,.7,eddy))*uHot*.34;
  radiance*=streamGain(d,fil,eddy,warpB,grainSize)*macroWave(d,r,eddy)*foldLight(dv,r,fil,eddy,altitude,grainSize);
  radiance*=1.+.26*vortex.z;
  radiance+=vec3(.92,.66,.39)*max(0.,vortex.z)*edge*.34;
  // Sparse hot copper veins between the clumps.
  float nv=noise3(vec3(d*3.0,fil*12.+tt*.05));
  float vein=pow(max(0.,1.-abs(nv-.5)*8.5),7.);
  vein*=smoothstep(.44,.72,eddy)*(.3+.7*ragged)*uHot;
  radiance+=vec3(.90,.39,.15)*vein*edge*(.2+.5*clump)*.95;
  if(r>6.4){
    vec4 dust=outerDust(d,r,tt,eddy,altitude);
    radiance=mix(radiance,dust.rgb,dust.a*.80);
    alpha=clamp(alpha+dust.a*.46*uDensity,0.,1.);
  }
  radiance=dopplerTint(radiance,rsDop.y);
  radiance*=uGlow;
  float lum=dot(radiance,vec3(.299,.587,.114));
  radiance=mix(vec3(lum),radiance,uSat*.82);
  radiance=pow(max(radiance,vec3(0.)),vec3(max(.01,uContrast)));
  radiance*=uBright;
  radiance/=1.+.185*radiance.r+.055*radiance.b;
  float silk=grainSize<.12||nearGas>.01?filigree(pos,r,tt,grainSize,altitude):.46;
  radiance*=.55+silk*1.42;
  radiance+=dopplerTint(vec3(1.,.79,.56)*max(0.,silk-.43)*heat*1.22,rsDop.y*.65);
  alpha=max(alpha,edge*outerOpen*thickness*(.22*clump+.56));
  return vec4(radiance,alpha);
}
// Soft, velvety plunging-region inflow (1.32..3.32 Rs) plus rare sparse 3D plasma
// lobes above/below the ISCO plane. Fades out cleanly before 1.3 Rs so the looming
// black maw retains its pure swallowing feel past the photon sphere.
vec4 plungingStream(vec3 pos,float r,float altitude){
  if(r>=3.68||r<=1.32)return vec4(0.);
  float tt=time*uSpeed;
  vec3 v=pos/r;
  float ang=atan(v.z,v.x);
  float vel=dot(normalize(cross(pole,v)),normalize(eye-pos+vec3(1e-8)));
  float spin=tt*(.055+.16/max(r,1.25));
  float spiral=ang-spin-log(max(r,1.15))*3.65;
  vec2 sdir=vec2(cos(spiral),sin(spiral));
  float shear=noise3(vec3(sdir*3.2,r*3.8-tt*.30));
  float fine=detail(vec3(sdir*7.4+vec2(shear*1.8,0.),r*8.8-tt*.46+altitude*.32));
  // Broad torn smoky ribbons instead of harsh hair-thin wire lines.
  float lanes=pow(max(0.,1.-abs(sin(spiral*3.0+shear*2.6))),1.85);
  float lanes2=pow(max(0.,1.-abs(sin(spiral*5.0-shear*2.1+1.4))),2.2);
  float wisps=smoothstep(.30,.82,fine+.32*shear);
  float band=smoothstep(1.32,1.88,r)*(1.-smoothstep(2.65,3.38,r));
  float thin=pow(max(0.,1.-altitude*altitude*.72),1.25);
  float density=band*thin*(lanes*.55+lanes2*.28+.17)*wisps;
  // Rare slow 3D volumetric wisps lifting softly above/below the ISCO edge (1.85..3.65 Rs).
  if(r>1.85 && r<3.65){
    float lobeEnv=smoothstep(1.85,2.35,r)*(1.-smoothstep(3.05,3.65,r));
    float lobeN=noise3(vec3(sdir*1.9+vec2(0.,altitude*.65),r*1.8-tt*.12));
    float lobe=smoothstep(.58,.88,lobeN)*lobeEnv*(1.-abs(altitude)*.55);
    density+=lobe*.42;
  }
  vec2 pd=relShift(max(r,1.45),vel,.84);
  // Extra gravitational dimming/reddening right before the horizon mouth clears at 1.3 Rs.
  float gravFade=smoothstep(1.32,2.05,r);
  float glow=density*pd.x*(.45+.95*(1.-smoothstep(1.50,2.95,r)))*uGlow*.78*(.32+.68*gravFade);
  vec3 deepCol=vec3(.18,.105,.068);
  vec3 warmCol=vec3(.76,.62,.48);
  vec3 col=mix(deepCol,warmCol,clamp((wisps*.62+.38*lanes)*gravFade,0.,1.));
  col=dopplerTint(col*glow,pd.y-.16*(1.-gravFade))*uBright/(1.+.26*glow);
  float alpha=clamp(density*.42*(.40+.60*gravFade),0.,.62);
  return vec4(col,alpha);
}
#include <beyond>
void main(){
  vec2 screen=2.*uv0-1.;
  vec2 uv=screen*plane;
  float radius=length(uv);
  uv*=1.-warp*.05*radius*radius;
  vec3 ray=frame*normalize(vec3(uv,-1.));
  if(jump>0.){
    float cover=1.;
    if(opening>0.){
      // A soft rounded aperture grows from the vanishing point. Straighten
      // the last filaments against its four sides as the gallery approaches.
      vec2 p=abs(uv/plane);
      float box=pow(pow(p.x,6.)+pow(p.y,6.),1./6.)*.891;
      float radius=mix(length(p)*.7071,box,.8);
      float front=mix(-.29,1.29,opening);
      cover=smoothstep(front-.28,front+.28,radius);
      if(cover<.001)discard;
    }
    gl_FragColor=vec4(passage(uv,jump),cover);
    return;
  }
  if(phase==3.){gl_FragColor=vec4(whiteHole(ray),1.);return;}
  if(phase==2.){gl_FragColor=vec4(vesper(ray),1.);return;}
  if(phase==1.){
    float skyHaze=.4+.6*fbm(ray*4.);
    gl_FragColor=vec4(skyColor(ray)*.48+mix(vec3(.016,.017,.021),vec3(.25,.197,.133),pow(max(0.,dot(ray,normalize(vec3(.27,.1,-1.)))),13.))*skyHaze*skyHaze,1.);
    return;
  }
  vec3 origin=normalize(eye);
  float cosine=clamp(-dot(origin,ray),-1.,1.);
  vec3 side=ray+origin*cosine;
  float q=atan(length(side),cosine);
  // Remap the observer cone continuously into an inward moving frame.
  // projectBody and the target reticle apply the inverse half-angle transform.
  float rEye=length(eye);
  float aberration=1.+.53*(1.-smoothstep(2.4,6.8,rEye))+2.6*(1.-smoothstep(1.04,3.05,rEye));
  q=2.*atan(aberration*sin(.5*q),max(.000001,cos(.5*q)));
  side=length(side)<.000001 ? frame[0] : normalize(side);
  // Fast trig/exp-free Kerr D-shape shadow deformation localized around the ring.
  // Applied BEFORE Lens.map lookup so ring, skyMask and disk stay ONE crisp contour.
  vec3 spinTan=cross(pole,origin);
  float spinSin2=dot(spinTan,spinTan);
  float invSpin=inversesqrt(max(spinSin2,1e-8));
  float ringVel=-dot(spinTan,side)*invSpin*clamp((spinSin2-.0036)*5.0,0.,1.);
  float dq=abs(q-critical)/max(critical,1e-4);
  float dFall=max(0.,1.-dq*.58);
  float dNear=(dFall*dFall)*smoothstep(2.2,5.6,rEye);
  float qKerr=q*(1.+.042*ringVel*dNear);
  float ratio=qKerr/critical;
  float x=qKerr<critical ? 384.*(1.-sqrt(max(0.,1.-ratio))) :
    384.+1152.*sqrt(log(max(1.,ratio))/log(PI/critical));
  x=clamp(x-.5,0.,1534.999);
  int i=int(x); float fx=fract(x);
  vec2 t=pairAt(i,129);
  float exitPhi=mix(t.x,t.y,fx);
  float theta=abs(exitPhi);
  if(t.x*t.y<0.) theta=max(abs(t.x),abs(t.y));
  vec2 pick=.5+.5*uv/plane;
  float objectDepth=texture2D(pathZ,pick).x*4.;
  vec4 body=texture2D(matter,pick);
  // Distant exterior views: rays already travelling outward cannot cross the disc.
  if(rEye>16. && cosine<0. && body.a>.999){
    gl_FragColor=vec4(body.rgb,1.);
    return;
  }
  float px=2.*plane.x/pixels;
  float gap=abs(qKerr-critical);
  float aa=max(px,.00034);
  float skyMask=smoothstep(-aa*.6,aa*.6,qKerr-critical)*step(0.,exitPhi);
  vec3 c=vec3(0.);
  if(skyMask>.001){
    vec3 skyRay=origin*cos(theta)+side*sin(theta);
    c=skyColor(skyRay);
    if(warp>.005 && skyMask>.02) {
      for(int k=1;k<=10;k++){
        float a=theta+float(k)*.0026*warp*radius;
        c+=skyColor(origin*cos(a)+side*sin(a));
      }
      c/=mix(11.,8.2,warp);
    }
    c*=skyMask;
  }
  // Finite sources and plasma share a monotone polar path coordinate.
  // The range term disambiguates radial rays (constant phi).
  if(qKerr<critical && objectDepth>1.55){body=vec4(0.);objectDepth=4.;}
  float until=body.a>.998?objectDepth:9.;
  // Intersect the ray plane with both faces of the disk, once per half-turn.
  float h0=dot(pole,origin), h1=dot(pole,side);
  float h=max(.00001,length(vec2(h0,h1)));
  float crossPhi=mod(atan(-h0,h1),PI);
  float halfHeight=asin(min(.98,.008/h));
  c=c*(1.-body.a)+body.rgb;
  float transmission=1.;
  vec3 light=vec3(0.);
  // Near the observer the layer separation is small enough that the
  // extra radial samples nearly coincide. Retain the two disk faces.
  float local=1.-smoothstep(6.7,10.,length(eye));
  int layers=rEye<12. ? 3 : min(int(quality),rEye>18.?3:6);
  // Blend the near-field correction across the camera cone. Hard gates
  // used to reveal a second, straight image of the disk in one frame.
  local*=1.-smoothstep(.035,.09,abs(h0));
  local*=smoothstep(1.22,1.65,rEye);
  if(local>.001) {
    // At low altitude the first intersection can lie inside the photosphere.
    // Resolve nearby gas in physical space rather than stepping past the eye.
    float slope=dot(ray,pole);
    float depth=clamp(-dot(eye,pole)/(abs(slope)<.00001?.00001:slope),0.,3.);
    local*=smoothstep(.001,.025,abs(slope));
    vec3 at=eye+ray*depth;
    float density=1.-smoothstep(.002,.021,abs(dot(at,pole))/length(eye));
    float opacity=local*density*(1.-smoothstep(1.7,3.,depth))*smoothstep(.00002,.002,depth);
    if(opacity>.01&&length(at)>1.15&&atan(length(cross(at,origin)),dot(at,origin))+depth*.0001<until){
      // Two bounded corrections to the local ray hit. Fade at grazing
      // angles and as the observer enters the layer to avoid a flipped hit.
      float relief=smoothstep(.045,.31,abs(slope))*smoothstep(.015,.048,abs(dot(eye,pole)));
      relief*=smoothstep(2.8,3.3,length(at))*(1.-smoothstep(5.8,7.,length(at)));
      float shade=1.;
      if(relief>.001){
        float scale=relief/(rs*max(.1,abs(slope)));
        float height=crestHeight(at);
        height=mix(height,crestHeight(at-ray*scale*height),.65);
        at-=ray*scale*height;
        vec3 inward=normalize(pole*dot(pole,at)-at);
        float rise=crestHeight(at+inward*(.85/rs))-height;
        shade=mix(1.,.51+1.12*smoothstep(-.31,.32,-rise),relief);
      }
      vec4 front=plasma(at,length(at),0.,px*depth);
      front.rgb*=shade;
      vec4 plunge=plungingStream(at,length(at),0.);
      float fa=clamp(front.a+plunge.a*(1.-front.a),0.,1.);
      vec3 fc=front.rgb*front.a+plunge.rgb*plunge.a*(1.-front.a);
      float a=fa*opacity*.83;
      light=fa>.001?fc*(a/fa):vec3(0.);
      transmission=1.-a;
    }
  }
  for(int order=-1;order<3;order++){
    float mid=crossPhi+PI*float(order);
    // Clip the integration interval, not individual samples. A grazing
    // observer inside the slab should see only the remaining optical depth.
    float span=halfHeight*(.26+.74*smoothstep(8.,22.,rEye));
    float lo=max(mid-span,0.);
    float hi=min(mid+span,min(theta,min(until,8.32)));
    if(hi<=lo || transmission<.045) continue;
    float coverage=(hi-lo)/(2.*span);
    int count=order<=0 ? layers : 1;
    // Adaptive step budget far from the event horizon (zero visual loss).
    if(rEye>11.5 && abs(qKerr-critical)>critical*.85) count=min(count,2);
    float occ=0.;
    for(int j=0;j<7;j++){
      if(j>=count) break;
      float phi=mix(lo,hi,(float(j)+.5)/float(count));
      float z=(phi-mid)/span;
      float inv=inverseR(i,fx,phi);
      if(inv<.0666||inv>.95) continue;
      float r=1./inv;
      vec3 pos=(origin*cos(phi)+side*sin(phi))*r;
      if(phi+distance(pos,eye)*.0001>=until)break;
      vec4 layer=r>2.36?plasma(pos,r,z,px*distance(pos,eye)):vec4(0.);
      if(r<3.68){
        vec4 plunge=plungingStream(pos,r,z);
        float outA=layer.a+plunge.a*(1.-layer.a);
        vec3 outC=layer.rgb*layer.a+plunge.rgb*plunge.a*(1.-layer.a);
        layer=vec4(outA>.0005?outC/outA:vec3(0.),outA);
      }
      // Cross-layer volumetric self-shadowing: denser upper/front plasma folds
      // redden and shade deeper layers behind them for sculpted 3D thickness.
      vec3 selfTint=mix(vec3(1.),vec3(.48,.36,.27),clamp(occ*1.12,0.,.80));
      float a=1.-pow(max(.0001,1.-layer.a),2.3*coverage/float(count));
      light+=layer.rgb*selfTint*(transmission*a);
      occ+=a*(.55+.45*smoothstep(3.0,6.2,r));
      transmission*=1.-a;
    }
  }
  light*=uFed;
  transmission=mix(1.,transmission,uFed);
  // The unresolved higher-order images concentrate at the critical impact parameter.
  float fine=abs(qKerr-critical*(1.+.0017));
  float ring=exp(-gap/max(.00049,aa*.5))*min(1.,.00164/aa);
  ring+=.10*exp(-fine/max(.00022,aa*.43))*smoothstep(.13,.41,critical);
  float halo=exp(-gap/(critical*.048));
  float visible=1.-smoothstep(1.06,1.72,length(eye));
  // Subtle cool-amber receding crescent vs crisp pearl/blue-white approaching crescent.
  vec3 ringTint=mix(vec3(1.06,.78,.60),vec3(.76,.90,1.32),smoothstep(-.62,.62,ringVel));
  float ringBeam=mix(1.,clamp(1.+.54*ringVel,.58,1.56),.90);
  vec3 milk=vec3(1.,.96,.89)*mix(vec3(1.),ringTint,.76);
  vec3 haloTint=vec3(.96,.83,.69)*mix(vec3(1.),ringTint,.62);
  float core=smoothstep(0.,.42,ratio);
  c*=mix(1.,1.-.55*uBlack,core);
  c=c*transmission+light+haloTint*halo*.165*ringBeam*uHalo*transmission*(1.-body.a)*(1.-visible);
  c+=milk*ring*4.25*ringBeam*uRing*transmission*(1.-body.a)*(1.-visible);
  float aura=.013*exp(-gap/(critical*.23));
  c+=mix(vec3(.90,.76,.63),vec3(.84,.88,.99),max(0.,ringVel)*.35)*aura*ringBeam*transmission*(1.-body.a);
  // Whisper-light aberrated sky breath STRICTLY outside the pitch-black shadow rim
  // below ~2.1 Rs (inspired by NASA's relativistic plunge; keeps core pitch black).
  if(rEye<2.15){
    float plungeIn=1.-smoothstep(1.22,2.15,rEye);
    float breath=reduced>.5?1.:(.86+.14*sin(time*.85));
    float skyEdge=exp(-gap/(critical*.16))*smoothstep(0.,.07,qKerr-critical);
    c+=vec3(.62,.80,1.12)*skyEdge*plungeIn*breath*.10*transmission*(1.-body.a);
  }
  if(uBlack>0.){
    float core=smoothstep(0.,.6,ratio);
    c*=1.-uBlack*(1.-core)*.85;
  }

  gl_FragColor=vec4(c,1.);
}
