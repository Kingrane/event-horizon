// Orbital material for Selen (kind 12). Owned by the Selen flight profile.
void shadeSelen(in vec3 n,in vec3 p,in vec3 view,in vec3 sunDir,in vec3 axis,in float time,in float f,in float fres,inout float mu,out vec3 color,out vec3 emission,out vec3 rim){
  color=vec3(0.);emission=vec3(0.);rim=vec3(0.);
  // Selen (Nereid moon): crisp pearl-silver cratered regolith with dark maria basins.
  float maria=smoothstep(.36,.68,fbm(p*2.6+vec3(2.4,-1.2,0.8)));
  float crater=ridges(p*14.+f*1.6);
  float dust=fbm(p*42.+crater*1.8);
  color=mix(vec3(.18,.20,.23),vec3(.66,.68,.71),maria*.62+crater*.28+dust*.18);
  color=mix(color,vec3(.88,.89,.86),smoothstep(.68,.92,crater*dust+.2*maria));
  rim=vec3(.32,.52,.78)*pow(fres,3.5)*smoothstep(-.25,.35,mu);
}
