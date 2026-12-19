varying vec2 uv0;
vec3 stars(vec2 p,float density,float gain) {
  vec2 cell=floor(p);
  vec3 k=fract(vec3(cell.xyx)*vec3(.1031,.1030,.0973));
  k+=dot(k,k.yzx+33.33);
  vec3 h=fract((k.xxy+k.yzz)*k.zyx);
  if(h.z>density) return vec3(0);
  vec2 d=(fract(p)-.25-h.xy*.5);
  float l=length(d);
  float lum=pow(h.z/density,14.);
  float w=.023+.014*lum;
  float profile=exp(-l*l/(w*w))+.015*exp(-l*17.);
  profile+=lum*.07*exp(-min(abs(d.x),abs(d.y))*190.-l*9.);
  vec3 col=mix(vec3(.48,.68,1.),vec3(1.,.72,.47),smoothstep(.2,.8,h.x));
  return col*(profile*(.15+lum*gain));
}
void main() {
  vec2 angle=(uv0-.5)*vec2(TAU,PI);
  vec3 dir=vec3(sin(angle.x)*cos(angle.y),sin(angle.y),-cos(angle.x)*cos(angle.y));
  vec3 p=dir*vec3(3.,4.,3.);
  float dust=fbm(p*2.7+17.);
  float clouds=fbm(p*1.35+dust*2.3);
  float lane=dir.y-dir.x*.44+.19+(clouds-.5)*.24;
  float band=exp(-abs(lane)*6.);
  float nebula=fbm(p*7.+clouds*3.);
  float clumps=fbm(p*18.+dust*4.);
  float extinction=smoothstep(.22,.62,dust*.7+nebula*.3);
  float gas=pow(max(0.,clouds+.45*(nebula-.5)+.2*(clumps-.5)),3.)*extinction;
  vec3 tint=mix(vec3(.33,.47,.74),vec3(.94,.58,.32),smoothstep(.4,.68,dust+.09*dir.x));
  float veil=fbm(p*34.+nebula*3.);
  float dustLane=exp(-abs(lane+.062*(veil-.5))*25.);
  vec3 c=vec3(.0023,.0032,.0053)+tint*(.001+gas*(.021+band*.104));
  c+=vec3(.55,.65,.82)*band*.11*pow(veil,4.)*(.25+nebula);
  c*=1.-dustLane*(1.-extinction)*.65;
  vec2 coord=uv0*vec2(4096.,2048.);
  float field=.2+.8*band;
  c+=stars(coord/5.,.71,1.3)*(.57+field*.49);
  c+=stars(coord/10.,.37,1.94)*(.61+.55*field);
  c+=stars(coord/23.,.1,3.1)*.52;
  c+=stars(coord/46.,.058,4.);
  c+=stars(coord/83.,.037,8.5)*.8;
  c+=stars(coord/4.,.66,.56)*band*(.22+gas);
  gl_FragColor=vec4(c,1.);
}
