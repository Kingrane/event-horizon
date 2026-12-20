// A run spans two junctions. Recycle only distant cells, retaining their
// world indices so the same recording is found on a return flight.
uniform sampler2D historyMap;
uniform mat3 latticeFrame;
uniform vec3 gates[6];
uniform float slice,weave;
varying vec3 surfacePoint,facet,trace;
varying vec4 alloy;
varying vec2 uvRail;
float seedAt(vec3 key){
  vec3 q=fract(key*.1031);
  q+=dot(q,q.yzx+33.33);
  return fract((q.x+q.y)*q.z);
}
void main(){
  int i=gl_InstanceID;
  int family=i%3;
  float leaf=float((i/3)%11);
  int cell=i/33;
  vec3 index=vec3(cell%6,(cell/6)%6,cell/36)-3.;
  mat3 basis=family==0?mat3(1.):family==1?
    mat3(0,1,0, 0,0,1, 1,0,0):mat3(0,0,1, 1,0,0, 0,1,0);
  basis=latticeFrame*basis;
  vec3 eye=transpose(basis)*cameraPosition;
  index+=floor(eye/7.+vec3(.5,.5,1.));
  vec3 base=7.*(index+vec3(.5,.5,0.));
  float group=seedAt(index+vec3(7.,11.,17.)*float(family));
  float seed=fract(group*19.+leaf*.618034);
  float s=(leaf+.72*group)/10.72;
  float t=mix(s,1.-s,step(.5,group));
  float w=t*2.-1.-slice;
  vec4 path=texelFetch(historyMap,ivec2(int(t*511.+.5),0),0);
  vec4 pose=texelFetch(historyMap,ivec2(int(t*511.+.5),1),0);
  float chosen=exp(-abs(w)*6.);
  // Stagger the ends. Successive recordings slide through the joint
  // as the longitudinal axis rotates into the time coordinate.
  float angle=.39*slice+.13*pose.w;
  float z=position.z*(7.24-1.42*seed)+w*sin(angle)*.66;
  float lip=(s-.5)*1.85;
  float width=1.05+.49*group+.22*path.w+.32*chosen;
  vec2 section=vec2(position.x*width+.19*(seed-.5),lip+position.y*.086);
  section.x+=.22*path.x+.17*pose.z+.23*w*cos(angle);
  section.y+=.16*path.y+.06*pose.x;
  vec2 offset=base.xy-eye.xy;
  float clearance=smoothstep(1.38,2.85,length(offset));
  float distanceFade=1.-smoothstep(12.,17.,length(base-eye));
  // Give the four portals room along the entire length of each plate.
  float gap=length((transpose(basis)*gates[0]).xy-base.xy);
  gap=min(gap,length((transpose(basis)*gates[1]).xy-base.xy));
  gap=min(gap,length((transpose(basis)*gates[2]).xy-base.xy));
  gap=min(gap,length((transpose(basis)*gates[3]).xy-base.xy));
  gap=min(gap,length((transpose(basis)*gates[4]).xy-base.xy));
  gap=min(gap,length((transpose(basis)*gates[5]).xy-base.xy));
  float amount=weave*clearance*distanceFade*smoothstep(.9,2.12,gap);
  if(amount<.001 || group<.21){
    gl_Position=vec4(2.,2.,2.,1.);
    return;
  }
  vec3 p=basis*(base+vec3(section*amount,z));
  surfacePoint=p;
  facet=basis*normal;
  alloy=vec4(.42+.51*seed,seed,.25*float(family),5.);
  trace=vec3(path.w,t,pose.w);
  uvRail=vec2(z,abs(normal.x)>.5?position.y:position.x);
  gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
}
