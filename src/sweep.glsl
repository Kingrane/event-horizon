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
  vec3 cameraLocal=transpose(axes)*cameraPosition;
  vec2 span=vec2(17.,17.);
  vec2 base=layout4.yz+floor((cameraLocal.xy-layout4.yz)/span+.5)*span;
  float axisPosition=position.z*58.+floor(cameraLocal.z/1.93333333+.5)*1.93333333;
  // A tilted 3D slice through the stored position/attitude/time volume.
  // Adjacent stations along one strip sample adjacent instants.
  float t=.5+.5*slice+(axisPosition-cameraLocal.z*.0)*.021+lane*.48-.21;
  t=1.-abs(mod(t,2.)-1.);
  vec4 path=history(t,0), pose=history(t,1);
  float shear=sin(lane*41.7+slice*1.65);
  float turn=layout4.w+.19*pose.w+.15*path.x+shear*.17+slice*(lane-.5)*.81;
  mat2 twist=rotate(turn);
  vec2 rail=section.xy+position.xy*section.zw;
  rail.y+=.078*(finish.y-.5)*path.w+.043*sin(t*9.+finish.y*5.);
  vec2 offset=twist*rail+base;
  offset+=.63*path.xy+.45*pose.xz+path.z*vec2(shear,.51)+slice*vec2(shear,cos(lane*37.))*.61;
  vec3 p=axes*vec3(offset,axisPosition);
  vec3 local=p-cameraPosition;
  // The straight portions of each world tube first arrive on concentric
  // cylindrical sections of the throat. Release them into the time slice.
  float radius=length(local.xy);
  vec2 stem=local.xy/max(.01,radius);
  vec2 curved=rotate((1.-weave)*(.39*local.z+elapsed)) * stem;
  local.xy=mix(curved*(2.1+radius*.12),local.xy,weave);
  p=cameraPosition+local;
  surfacePoint=p;
  facet=axes*vec3(twist*normal.xy,normal.z);
  alloy=finish;
  trace=vec3(path.w,t,pose.w);
  uvRail=vec2(axisPosition,abs(normal.y)>.5?position.x:position.y);
  gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
}
