uniform float age, k, impact, rs;
varying vec3 plasmaCoord;
varying vec3 outward, sight;
varying float angle, shear, shock, lifetime;

#ifdef TRAJECTORY
void main(void){
  float s=uv.x*2.-1., phi=uv.y*6.2831853;
  float mid=-1.55+age*.10;
  shear=smoothstep(3.,16.,age);
  float span=.13+.105*max(age-3.,0.)*shear;
  angle=mid+s*span;
  float settle=smoothstep(44.,69.,age);
  float r=3.7/(1.+.36*cos(k*angle));
  // Differential orbital energy spreads the leading and trailing surfaces.
  float escape=smoothstep(.57,1.,-s)*smoothstep(14.,42.,age);
  r+=escape*4.;
  r=mix(r,3.55+.72*s,settle);
  vec3 axis=normalize(mix(vec3(.24,1.,-.39),vec3(-.117,1.,.042),settle));
  vec3 east=normalize(cross(axis,vec3(0.,0.,1.)));
  vec3 radial=sin(angle)*east+cos(angle)*cross(east,axis);
  vec3 flow=normalize(cross(axis,radial));
  float width=.505/sqrt(1.+6.2*span*shear);
  float profile=sqrt(max(0.,1.-s*s));
  float arrival=smoothstep(41.,46.,age)*(1.-smoothstep(51.,64.,age));
  float gap=abs(atan(sin(angle-impact),cos(angle-impact)));
  shock=arrival*exp(-gap*gap*85.);
  width*=1.+shock*1.35;
  float turbulence=.19*sin(17.*s-age*.73)+.08*sin(41.*s+age)+.055*cos(81.*s-age*2.3);
  width*=1.+turbulence*shear;
  float twist=phi+.63*sin(s*9.+age*.42)*shear;
  vec3 crossSection=radial*cos(twist)+axis*sin(twist);
  float ripple=sin(phi*7.+angle*4.-age*2.)*.04+sin(phi*16.-angle*7.)*.035;
  width*=1.+ripple*shear;
  lifetime=smoothstep(0.,1.6,age)*(1.-smoothstep(62.,73.,age));
  vec3 offset=vec3(0.);
  #ifdef THREADS
    float id=float(gl_InstanceID);
    float arc=2.4*id+sin(angle*1.4+id*3.)*.52+s*3.+age*.08;
    float spread=(1.03+.16*id+.35*sin(s*9.+id+age*.24))*shear;
    offset=width*spread*(axis*sin(arc)+radial*cos(arc));
    width*=shear*(.05+.042*sin(id*3.1+s*24.+age*.92));
  #elif defined(CORONA)
    width*=1.09+shear*(.32+.22*sin(phi*6.+s*4.+age*.62));
  #endif
  vec3 worldPos=(radial*r+(offset+crossSection*width)*profile*sqrt(lifetime))*rs;
  outward=normalize(crossSection*profile+flow*s*(1.-shear*.94));
  sight=cameraPosition-worldPos;
  plasmaCoord=vec3(s,cos(phi)*profile,sin(phi)*profile);
  gl_Position=projectionMatrix*viewMatrix*vec4(worldPos,1.);
}
#else
void main(){
  vec3 p=plasmaCoord;
  vec3 q=p*mix(vec3(4.),vec3(3.,9.,9.),shear);
  q.x-=age*.21;
  float curl=fbm(q*.8+age*.04);
  q.yz+=vec2(.65,-.48)*curl;
  float grainCell=fbm(q*3.1+curl);
  float strands=fbm(q*vec3(.23,3.,3.)+grainCell*.32);
  float heat=mix(grainCell,.32*grainCell+.68*strands,shear)+.34*(curl-.48);
  float facing=abs(dot(normalize(outward),normalize(sight)));
  vec3 bronze=vec3(.46,.058,.009);
  vec3 fire=mix(bronze,vec3(1.82,.57,.115),smoothstep(.37,.63,heat));
  fire=mix(fire,vec3(5.3,4.2,2.96),smoothstep(.56,.76,heat));
  fire+=vec3(2.1,2.55,3.3)*shock*(.08+strands);
  fire*=mix(1.,.46+.47*sin(angle*4.-age*.71)+.64*strands,shear);
  #ifdef THREADS
    fire+=vec3(1.6,.65,.25)*strands;
  #endif
  #ifdef CORONA
    float veil=smoothstep(.36,.72,heat)*(1.-facing*.9);
    #ifdef THREADS
      gl_FragColor=vec4(fire,lifetime*shear*(.38+.45*strands));
    #else
      gl_FragColor=vec4(fire*.51,veil*lifetime*.51);
    #endif
  #else
    gl_FragColor=vec4(fire*(.42+.85*facing)*(.95+shock)*lifetime,1.);
  #endif
}
#endif
