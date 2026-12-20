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
  float axisPosition=position.z*60.+floor(cameraLocal.z/5.+.5)*5.;
  // Rotations of a ribbon in (X,Y,Z,T). The inverse time coordinate
  // selects an instant on the measured trajectory for each cross-section.
  float station=step(1.5,finish.w);
  float phase=lane*37.71;
  float angle=.32*sin(phase)+.42*slice;
  float inclination=.53*cos(phase*.74)-slice*.38;
  vec4 ev4=vec4(section.xy,axisPosition,12.*slice);
  ev4.xw=rotate(angle)*ev4.xw;
  ev4.zw=rotate(inclination)*ev4.zw;
  float t=clamp(.5+ev4.w/24.,0.,1.);
  vec4 path=history(t,0), pose=history(t,1), relay=history(t,2);
  // Project world lines into the local transverse basis. Station layers
  // carry the actual orbital displacement and closest-approach signal.
  vec3 displacement=mix(path.xyz,relay.xyz,station);
  float turn=layout4.w+.12*pose.w+.085*pose.z+.14*displacement.x;
  mat2 twist=rotate(turn);
  vec2 rail=section.xy+position.xy*section.zw;
  rail.x+=position.x*section.z*min(1.,path.w)*.28;
  // Parallel laminae in groups with recessed edges and deep reveals.
  rail.y+=.045*(finish.y-.5)+.07*path.w+.21*station*relay.w;
  vec2 offset=twist*rail*.69+base;
  offset+=.78*displacement.xy+.47*pose.xz+displacement.z*vec2(sin(phase),.5);
  offset+=vec2(ev4.x-section.x, .34*slice*cos(phase))*.39;
  // Carve a soft flight channel transverse to each bundle. Weight
  // neighbours together, so no sheet reverses when we cross its axis.
  vec2 gap=offset-cameraLocal.xy;
  offset+=gap*2.0*exp(-.24*dot(gap,gap))*weave;
  // Keep the entry sightline open. Horizontal and vertical bundles
  // curve around opposite sides of the same approach, even at |W|=1.
  if(layout4.x<1.5){
    float side=sign(layout4.y);
    float relief=1.-smoothstep(8.,17.,abs(offset.y+4.));
    offset.x+=side*relief*max(0.,2.05-side*offset.x)*.94;
  }else{
    // Use the rest position of the profile, not the current point:
    // neighbouring vertices must stay on the same side of the channel.
    vec2 outward=normalize(layout4.yz);
    float r=dot(offset,outward);
    float spread=1.-smoothstep(10.,23.,abs(ev4.z+4.));
    offset+=outward*spread*max(0.,2.95-r)*.93;
  }
  vec3 p=axes*vec3(offset,ev4.z+pose.w);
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
