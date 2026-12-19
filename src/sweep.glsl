attribute vec4 layout4,section,finish;
uniform float slice, weave, elapsed;
uniform sampler2D historyMap;
varying vec3 surfacePoint,facet;
varying vec4 alloy;
varying vec3 trace;
varying vec2 uvRail;
vec4 history(float point,int row){
  float at=clamp(point,0.,1.)*510.999;
  int i=int(at);
  return mix(texelFetch(historyMap,ivec2(i,row),0),texelFetch(historyMap,ivec2(i+1,row),0),fract(at));
}
mat2 rotate(float a){return mat2(cos(a),sin(a),-sin(a),cos(a));}
void main(){
  float lane=finish.z;
  mat3 axes=layout4.x<.5?mat3(0,1,0, 0,0,1, 1,0,0):layout4.x<1.5?
    mat3(1,0,0, 0,0,1, 0,1,0):mat3(1.);
  axes=mat3(modelMatrix)*axes;
  vec3 cameraLocal=transpose(axes)*cameraPosition;
  vec2 span=vec2(35.,48.);
  vec2 base=layout4.yz+floor((cameraLocal.xy-layout4.yz)/span+.5)*span;
  float axisPosition=position.z*60.+floor(cameraLocal.z/2.5+.5)*2.5;
  // A tilted 3D slice through the stored position/attitude/time volume.
  // Adjacent stations along one strip sample adjacent instants.
  float hinge=.46*sin(11.*lane+slice*1.41);
  // Rotation in the time/longitudinal plane, followed by a tilted
  // (non-simultaneous) cut through the recorded 4-volume.
  vec2 cut=rotate(hinge)*vec2(axisPosition/28.,.88*slice);
  float t=.5+.53*cut.y+axisPosition*.018+section.x*.019+lane*.22-.1;
  t=1.-abs(mod(t,2.)-1.);
  vec4 path=history(t,0), pose=history(t,1);
  float shear=sin(lane*41.7+slice*1.65);
  float turn=layout4.w+.16*pose.w+.13*path.x+shear*.066+slice*(lane-.5)*.58;
  mat2 twist=rotate(turn);
  float k=finish.w>=2.?1.:0.;
  float twistState=pose.w*.43+pose.z*.32+k*(t-.5)*.67;
  vec2 rail=rotate(twistState)*section.xy+position.xy*section.zw;
  rail.x+=position.x*section.z*min(1.,path.w)*.34;
  rail.y+=.078*(finish.y-.5)*path.w+.043*sin(t*9.+finish.y*5.);
  vec2 offset=twist*rail+base;
  offset+=.63*path.xy+.45*pose.xz+path.z*vec2(shear,.51)+slice*vec2(shear,cos(lane*37.))*.61;
  float spanShear=sin(9.*lane+2.*slice)*.62;
  offset.x+=spanShear*pose.x+path.y*.7;
  offset.y+=.21*cos(t*5.+lane*19.)+path.z*section.x*.12;
  vec3 p=axes*vec3(offset,axisPosition+2.35*cut.x+3.1*slice+pose.w);
  // The passing observer parts the section locally. Keep a hollow around
  // the aperture so a time slice cannot seal the route out of the volume.
  vec3 toGate=p-vec3(6.,2.,-23.);
  p+=toGate*max(0.,2.8/max(length(toGate),.018)-1.);
  vec3 local=p-cameraPosition;
  // The straight portions of each world tube first arrive on concentric
  // cylindrical sections of the throat. Release them into the time slice.
  float radius=length(local.xy);
  vec2 stem=local.xy/max(.01,radius);
  vec2 curved=rotate((1.-weave)*(.25*local.z+elapsed*.64)) * stem;
  local.xy=mix(curved*(2.1+radius*.12),rotate((1.-weave)*elapsed*.64)*local.xy,weave);
  p=cameraPosition+local;
  surfacePoint=p;
  facet=normalize(axes*vec3(twist*normal.xy,normal.z));
  alloy=finish;
  trace=vec3(path.w,t,pose.w);
  uvRail=vec2(axisPosition,position.x);
  gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
}
