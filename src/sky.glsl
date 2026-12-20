varying vec2 uv0;
vec3 stars(vec2 p,float density,float gain) {
  vec2 cell=floor(p);
  vec3 k=fract(vec3(cell.xyx)*vec3(.1031,.1030,.0973));
  k+=dot(k,k.yzx+33.33);
  vec3 h=fract((k.xxy+k.yzz)*k.zyx);
  float footprint=fwidth(p.y);
  if(h.z>density) return vec3(0);
  vec2 d=fract(p)-.12-h.xy*.76;
  float l=length(d);
  float lum=pow(h.z/density,14.);
  float w=max(.016+.009*lum,.405*footprint);
  float profile=exp(-l*l/(w*w))+.009*exp(-l*19.);
  profile+=lum*.023*exp(-min(abs(d.x),abs(d.y))*190.-l*9.);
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
  // Two populations of unresolved stars behind cold absorbing dust.
  float bulge=pow(max(0.,dot(dir,normalize(vec3(.78,.15,-.6)))),6.);
  float veil=fbm(p*34.+nebula*3.);
  float cloudlets=fbm(p*72.+vec3(veil,clouds,nebula)*3.);
  float core=exp(-abs(lane+.05*(clumps-.5))*15.);
  float column=exp(-abs(lane+.105*(dust-.5)+.055*(veil-.5))*34.);
  // Split the central lane into long filaments with independent foreground dust.
  vec3 ridgePos=p*vec3(2.,5.,2.)+vec3(clouds,nebula,dust)*1.6;
  float ridge=fbm(ridgePos);
  float branch=lane-.095-.16*(ridge-.5)-.055*(clumps-.5);
  column+=exp(-abs(branch)*49.)*smoothstep(.33,.63,dust)*1.25;
  float knots=smoothstep(.31,.71,.36*clumps+.4*nebula+.24*veil);
  float population=smoothstep(.31,.71,.58*clouds+.42*ridge);
  float clusters=smoothstep(.46,.79,.53*clumps+.47*cloudlets);
  vec3 extinction=exp(-vec3(1.7,2.4,3.3)*column*(.24+1.6*knots));
  float field=(.22+1.3*knots)*(.45+cloudlets)*(.21+population*1.36)+clusters*core*1.4;
  vec3 warm=vec3(1.,.79,.58)*(.006+.044*bulge);
  vec3 cold=vec3(.46,.61,.89)*(.004+.014*nebula);
  vec3 c=vec3(.0019,.00235,.0036);
  c+=(warm*band+cold*(band+.82*core))*field*extinction;
  c+=vec3(.65,.77,1.)*.002*pow(veil,3.);
  // Integer longitude periods keep the atlas seam continuous.
  vec2 coord=uv0*vec2(4096.,2048.);
  float area=cos(angle.y);
  coord+=vec2(noise3(dir*78.),noise3(dir*78.+37.))*3.2;
  vec3 background=stars(coord/4.,.49,.78)+stars(coord/8.,.48,1.42);
  c+=background*extinction*area*(.026+.14*population+band*(.12+field*.78)+core*(.14+clusters));
  c+=stars(coord/16.,.24,2.4)*area*(.23+.53*population+.61*band);
  c+=stars(coord/32.,.14,4.6)*area;
  c+=stars(coord/64.,.052,9.)*area;
  gl_FragColor=vec4(c,1.);
}
