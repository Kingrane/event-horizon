uniform sampler2D grain;
float noise3(vec3 p) {
  vec3 i=floor(p), f=fract(p);
  f=f*f*(3.-2.*f);
  vec2 uv=i.xy+f.xy+vec2(37.,17.)*i.z;
  vec2 t=textureLod(grain,(uv+.5)/256.,0.).rg;
  return mix(t.r,t.g,f.z);
}
float fbm(vec3 p){
  float n=0.,amp=.54;
  for(int i=0;i<6;i++) {
    n+=amp*noise3(p);
    p=p.yzx*2.08+vec3(3.1,-1.7,5.3);
    amp*=.49;
  }
  return n;
}
const float PI=3.14159265359;
const float TAU=6.28318530718;
