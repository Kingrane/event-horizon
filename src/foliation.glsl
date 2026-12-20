// Each lamina is one instant of the same swept perimeter. Adjacent
// instants share a boundary parameter but rotate through different planes.
uniform sampler2D historyMap;
uniform float slice,weave;
varying vec3 surfacePoint,facet,trace;
varying vec4 alloy;
varying vec2 uvRail;
mat2 rot(float a){return mat2(cos(a),sin(a),-sin(a),cos(a));}
vec4 readState(float t,int row){
  float k=clamp(t,0.,1.)*510.999;
  ivec2 ij=ivec2(int(k),row);
  return mix(texelFetch(historyMap,ij,0),texelFetch(historyMap,ij+ivec2(1,0),0),fract(k));
}
void main(){
  float id=float(gl_InstanceID);
  float family=floor(id/128.);
  float layer=mod(id,128.);
  float t=layer/127.;
  float tooth=fract(layer*.381966);
  float lip=uv.y-.5;
  // Leave sightlines through the perimeter into the crossing runs.
  if(mod(layer,24.)>3.){
    gl_Position=vec4(2.,2.,2.,1.);
    return;
  }
  float a=uv.x*6.2831853;
  vec4 path=readState(t,0),pose=readState(t,1),relay=readState(t,2);
  vec2 dir=vec2(cos(a),sin(a));
  // Rounded superellipse. The support radius stays finite at the axes.
  vec2 d2=dir*dir;
  vec2 rim=dir*pow(dot(d2*d2,d2*d2),-.125);
  float w=t*2.-1.-slice;
  float ridge=step(.93,tooth);
  float radius=3.12+.24*sin(t*9.+family)+.12*ridge+.08*path.w;
  vec4 p=vec4(rim*vec2(1.3,1.)*radius,lip*(.184+.035*ridge),w*5.2);
  p.xy=rot(.28*pose.w+.15*path.z+.18*sin(4.*t+family))*p.xy;
  float lean=.42*slice+.13*pose.z;
  p.xw=rot(lean)*p.xw;
  // Pivot around the throat rather than translating the entire stack
  // across the ship at the extremes of the time control.
  p.x+=sin(lean)*w*4.45;
  p.zw=rot(1.18+.3*slice)*p.zw;
  p.xyz+=vec3(path.xy+.4*pose.xz,.54*path.z)+.42*relay.xyz;
  // Split the exposed edges into steps from the recorded thrust and roll.
  float flute=sin(a*8.+pose.w*2.+family);
  float relief=smoothstep(.35,.8,flute)*(.05+.12*path.w);
  p.xy+=rim*lip*(.078+.12*ridge+relief);
  p.z+=relief*(.35+.65*ridge);
  p.z-=.169*layer;
  // Fan out the boundary of the active section like the edge of a page.
  float selected=exp(-abs(w)*18.);
  p.xy+=rim*selected*(.13+.075*path.w);
  p.z+=.58*pose.x*dir.y;
  if(family<.5){
    p.xyz+=vec3(.25,.33,-11.);
  }else if(family<1.5){
    p.xyz=p.zxy+vec3(-15.,1.,-4.);
  }else{
    p.xyz=p.yzx+vec3(5.65,12.,-7.);
  }
  vec3 delta=p.xyz-cameraPosition;
  p.xyz+=delta*1.9*exp(-.19*dot(delta,delta))*weave;
  // Unfold the archive from the throat without crossing the camera.
  p.xyz+=(1.-weave)*normalize(p.xyz)*23.;
  surfacePoint=p.xyz;
  facet=family<.5?vec3(-dir,0.):family<1.5?vec3(0.,-dir):vec3(-dir.y,0.,-dir.x);
  trace=vec3(path.w,t,pose.w);
  alloy=vec4(.62+.36*ridge,tooth,.24+.25*family,4.);
  uvRail=vec2(a*3.7,lip);
  gl_Position=projectionMatrix*viewMatrix*vec4(p.xyz,1.);
}
