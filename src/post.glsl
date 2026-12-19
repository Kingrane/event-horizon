varying vec2 uv0;
uniform sampler2D hdr, b0, b1, b2, b3, b4, b5;
uniform vec2 pixel;
uniform float flash;
uniform float uExposure, uBloom, uBloomThr, uContrast, uSat, uGamma;
float L(vec3 c){return dot(c,vec3(.299,.587,.114));}
vec3 src(vec2 p){return texture2D(hdr,p).rgb;}
vec3 antialias(vec2 p){
  vec3 c=src(p);
  float a=L(src(p+pixel*vec2(-.65,.65))), b=L(src(p+pixel*.65));
  float d=L(src(p-pixel*.65)), e=L(src(p+pixel*vec2(.65,-.65)));
  float lo=min(min(a,b),min(d,e)),hi=max(max(a,b),max(d,e));
  if(hi-lo<max(.04,L(c)*.16)) return c;
  vec2 dir=vec2(d+e-a-b,a+d-b-e);
  dir=clamp(dir/(min(abs(dir.x),abs(dir.y))+.04*(a+b+d+e)+.008),-4.,4.)*pixel;
  vec3 m=.5*(src(p+.2*dir)+src(p-.2*dir));
  vec3 f=.5*m+.25*(src(p+.5*dir)+src(p-.5*dir));
  return mix(c,(L(f)<lo||L(f)>hi)?m:f,.74);
}
void main() {
  vec2 p=uv0;
  vec3 c=antialias(p)*uExposure;
  float lum=L(c);
  vec3 glow=texture2D(b0,p).rgb*.05+texture2D(b1,p).rgb*.066+
    texture2D(b2,p).rgb*.086+texture2D(b3,p).rgb*.105+
    texture2D(b4,p).rgb*.125+texture2D(b5,p).rgb*.15;
  float gate=uBloomThr<=0.001?1.:smoothstep(uBloomThr-0.01,uBloomThr+0.6,lum);
  glow*=uBloom*gate;
  c+=glow*.168+flash*vec3(1.,.88,.75);
  c*=1.13-.32*dot(p-.5,p-.5);
  c=max(c,vec3(0.));
  vec3 mapped=(c*(2.51*c+.03))/(c*(2.43*c+.59)+.14);
  mapped=mix(mapped,vec3(1.),.24*smoothstep(1.7,6.,max(c.r,max(c.g,c.b))));
  mapped=(mapped-.5)*uContrast+.5;
  mapped=max(mapped,vec3(0.));
  float lm=L(mapped);
  mapped=mix(vec3(lm),mapped,uSat);
  float grit=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
  gl_FragColor=vec4(pow(clamp(mapped,0.,1.),vec3(1./uGamma))+(grit-.5)*.009,1.);
}
