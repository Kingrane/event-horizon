varying vec2 uv0;
uniform mat3 frame;
uniform vec2 plane;
uniform vec3 eye, pole;
uniform sampler2D paths, sky;
uniform float reduced, jump;
uniform float time, critical, warp, fold, phase, quality, pixels;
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
  return textureLod(sky,uv,max(0.,log2(4096.*plane.x/(PI*pixels))-.48)).rgb;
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
// Coordinate along a conical layer, with turbulence dragged in a Keplerian shear.
vec4 plasma(vec3 pos,float r,float altitude,float grainSize) {
  vec3 v=normalize(pos);
  float vel=dot(normalize(cross(pole,v)),normalize(eye-pos+vec3(1e-8)));
  // Advect short-lived structures at their local orbital velocity. The
  // differential term is periodic to avoid stretching into lines after minutes.
  float spin=time*.065+sin(time*.24)*(.97*pow(4./r,1.5)-.92);
  float nearGas=1.-smoothstep(.2,4.2,distance(pos,eye));
  float a=atan(v.z,v.x)-spin;
  vec2 d=vec2(cos(a),sin(a));
  vec3 p=vec3(d*r,r*2.4+altitude*.16);
  float eddy=fbm(p*1.45+vec3(0.,0.,time*.1));
  float ragged=smoothstep(3.35,6.8,r);
  float knots=detail(vec3(d*r*5.7,r*9.+eddy*3.+altitude*.22));
  float curl=detail(vec3(d*r*2.7+vec2(knots,eddy)*1.8,r*3.4+time*.22));
  float fil=r+.22*(curl-.5)*(.37+ragged+nearGas)+(.13+.63*ragged)*(eddy-.5)+ragged*.24*(knots-.5);
  float swirl=noise3(vec3(d*4.,fil*9.));
  float hot=fbm(vec3(d*r*.99,fil*14.+swirl*.78));
  float wisps=noise3(vec3(d*23.,fil*53.+hot*2.));
  float strands=hot*.51+swirl*.23+wisps*.14+curl*.12;
  if(nearGas>.01){
    vec3 surface=vec3(d*r,fil*2.);
    float bubbles=fbm(surface*11.+vec3(curl,eddy,knots)*4.+time*.13);
    float arcs=detail(surface*59.+bubbles*6.+curl*2.);
    float ridge=exp(-19.*abs(bubbles+.21*arcs-.64));
    strands+=nearGas*(.29*ridge+.36*(arcs-.58)+.59*(bubbles-.55));
  }
  strands=mix(strands,.5,.5*smoothstep(.03,.24,grainSize));
  float ripples=detail(vec3(d*r*15.,fil*24.+knots*.3));
  float torn=r+1.5*(knots-.5)+.74*(ripples-.5);
  float edge=smoothstep(2.96,3.61,r)*(1.-smoothstep(5.15,7.77,torn));
  edge+=(.021+.155*smoothstep(11.,27.,length(eye)))*smoothstep(6.,9.,r)*(1.-smoothstep(9.,15.,r+eddy*2.));
  float emission=exp2((strands-.48)*8.2+(eddy-.48)*4.7+ragged*((knots-.5)*8.+(ripples-.51)*8.));
  float doppler=pow(1.+vel*.68/sqrt(r),2.65);
  float heat=pow(3.3/r,2.18)*doppler*(1.-nearGas*.45);
  heat*=.86+.25*smoothstep(3.,4.7,r);
  float temp=clamp(sqrt(heat)*1.14+.24*(strands-.5)-.16*ragged,0.,1.);
  vec3 tint=mix(vec3(1.,.135,.018),vec3(1.,.49,.21),smoothstep(.12,.56,temp));
  tint=mix(tint,vec3(1.,.84,.69),smoothstep(.53,1.,temp));
  float alpha=clamp(edge*(.24+min(emission,2.)*.71)*(1.-altitude*altitude*.7),0.,1.);
  vec3 embers=vec3(1.,.275,.032)*ragged*pow(max(0.,1.-abs(ripples-.57)*8.),3.);
  vec3 radiance=tint*heat*min(emission,6.)*1.22+embers;
  radiance+=vec3(.89,.39,.09)*max(0.,curl-.45)*edge*1.2;
  return vec4(radiance,alpha);
}
#include <beyond>
void main(){
  vec2 screen=2.*uv0-1.;
  vec2 uv=screen*plane;
  float radius=length(uv);
  uv*=1.-warp*.05*radius*radius;
  vec3 ray=frame*normalize(vec3(uv,-1.));
  if(jump>0.){gl_FragColor=vec4(passage(uv,jump),1.);return;}
  if(phase==2.){gl_FragColor=vec4(vesper(ray),1.);return;}
  if(phase==1.){
    float skyHaze=.4+.6*fbm(ray*4.);
    gl_FragColor=vec4(skyColor(ray)*.48+mix(vec3(.145,.14,.127),vec3(1.05,.72,.44),pow(max(0.,dot(ray,normalize(vec3(.27,.1,-1.)))),13.))*skyHaze*skyHaze,1.);
    return;
  }
  vec3 origin=normalize(eye);
  float cosine=clamp(-dot(origin,ray),-1.,1.);
  vec3 side=ray+origin*cosine;
  float q=atan(length(side),cosine);
  side=length(side)<.000001 ? frame[0] : normalize(side);
  float ratio=q/critical;
  float x=q<critical ? 384.*(1.-sqrt(max(0.,1.-ratio))) :
    384.+1152.*sqrt(log(max(1.,ratio))/log(PI/critical));
  x=clamp(x-.5,0.,1534.999);
  int i=int(x); float fx=fract(x);
  vec2 t=pairAt(i,129);
  float exitPhi=mix(t.x,t.y,fx);
  float theta=abs(exitPhi);
  if(t.x*t.y<0.) theta=max(abs(t.x),abs(t.y));
  vec3 skyRay=origin*cos(theta)+side*sin(theta);
  vec3 c=skyColor(skyRay);
  if(warp>.005) {
    for(int k=1;k<=14;k++){
      float a=theta+float(k)*.0019*warp*radius;
      c+=skyColor(origin*cos(a)+side*sin(a));
    }
    c/=mix(15.,10.5,warp);
  }
  float px=2.*plane.x/pixels;
  float gap=abs(q-critical);
  float aa=max(px,.00034);
  c*=smoothstep(-aa*.6,aa*.6,q-critical)*step(0.,exitPhi);
  // Intersect the ray plane with both faces of the disk, once per half-turn.
  float h0=dot(pole,origin), h1=dot(pole,side);
  float h=max(.00001,length(vec2(h0,h1)));
  float crossPhi=mod(atan(-h0,h1),PI);
  float halfHeight=asin(min(.98,.008/h));
  float transmission=1.;
  vec3 light=vec3(0.);
  // Near the observer the layer separation is small enough that the
  // extra radial samples nearly coincide. Retain the two disk faces.
  float local=1.-smoothstep(6.7,10.,length(eye));
  int layers=length(eye)<12. ? 3 : int(quality);
  if(local>.5 && abs(h0)<.09 && length(eye)>3.) {
    // At low altitude the first intersection can lie inside the photosphere.
    // Resolve nearby gas in physical space rather than stepping past the eye.
    float slope=dot(ray,pole);
    float depth=clamp(-dot(eye,pole)/(abs(slope)<.00001?.00001:slope),0.,3.);
    vec3 at=eye+ray*depth;
    float density=1.-smoothstep(.002,.021,abs(dot(at,pole))/length(eye));
    float opacity=local*density*(1.-smoothstep(1.7,3.,depth));
    if(opacity>.01&&length(at)>2.94){
      vec4 front=plasma(at,length(at),0.,px*depth);
      float a=front.a*opacity*.83;
      light=front.rgb*a;
      transmission=1.-a;
    }
  }
  for(int order=-1;order<3;order++){
    float mid=crossPhi+PI*float(order);
    if(mid+halfHeight<0. || mid-halfHeight>theta || mid>8.32 || transmission<.025) continue;
    int count=order<=0 ? layers : 2;
    for(int j=0;j<7;j++){
      if(j>=count) break;
      float z=2.*(float(j)+.5)/float(count)-1.;
      float phi=mid+halfHeight*z*(.26+.74*smoothstep(8.,22.,length(eye)));
      if(phi<=0.||phi>=min(theta,8.32)) continue;
      float inv=inverseR(i,fx,phi);
      if(inv<.0666||inv>.343) continue;
      float r=1./inv;
      vec3 pos=(origin*cos(phi)+side*sin(phi))*r;
      vec4 layer=plasma(pos,r,z,px*distance(pos,eye));
      float a=1.-pow(max(.0001,1.-layer.a),2.3/float(count));
      light+=layer.rgb*(transmission*a);
      transmission*=1.-a;
    }
  }
  // The unresolved higher-order images concentrate at the critical impact parameter.
  float fine=abs(q-critical*(1.+.0017));
  float ring=exp(-gap/max(.00049,aa*.5))*min(1.,.00164/aa);
  ring+=.24*exp(-fine/max(.00022,aa*.43))*smoothstep(.13,.41,critical);
  float halo=exp(-gap/(critical*.056));
  float visible=1.-smoothstep(1.55,2.9,length(eye));
  c=c*transmission+light+vec3(1.,.726,.46)*(ring*3.1+halo*.056)*(transmission)*(1.-visible);
  c+=vec3(.65,.26,.095)*exp(-gap/(.33*critical))*.002;
  c+=vec3(.95,.55,.3)*.035*exp(-gap/(.145*critical))*transmission;
  if(fold>0.)c=mix(c,passage(uv,0.),fold);
  gl_FragColor=vec4(c,1.);
}
