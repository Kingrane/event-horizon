// Orbital material for Opal (kind 11). Owned by the Opal flight profile.
void shadePrism(in vec3 n,in vec3 p,in vec3 view,in vec3 sunDir,in vec3 axis,in float time,in float f,in float fres,inout float mu,out vec3 color,out vec3 emission,out vec3 rim){
  color=vec3(0.);emission=vec3(0.);rim=vec3(0.);
  // Opal (Vesper prismatic world): terraced volcanic obsidian, oxidized emerald-verdigris
  // and burnished liquid-gold/copper crystal veins glowing under cold pulsar light.
  float strata=fbm(p*3.4+f*1.4)*5.2;
  float stepF=smoothstep(.15,.22,fract(strata));
  float terrace=(floor(strata)+stepF)/5.2;
  float crack=abs(noise3(p*11.+f*2.2)-.5);
  float facet=ridges(p*19.+terrace*3.1);
  float sheen=.5+.5*sin(terrace*16.+dot(n,view)*6.5+f*4.);
  vec3 obsidian=vec3(.012,.016,.024);
  vec3 verdigris=vec3(.028,.22,.20);
  vec3 copper=vec3(.48,.25,.085);
  vec3 gold=vec3(.78,.60,.28);
  color=mix(obsidian,verdigris,smoothstep(.32,.84,facet*.7+sheen*.3));
  color=mix(color,copper,smoothstep(.60,.94,sheen)*stepF*.78);
  color+=gold*pow(max(0.,dot(reflect(-sunDir,n),view)),32.)*stepF*.48;
  emission=mix(vec3(.05,.62,.58),vec3(.82,.52,.18),sheen)*exp(-crack*64.)*.68;
  rim=mix(vec3(.08,.60,.58),vec3(.76,.54,.24),sheen)*pow(fres,3.2)*(.32+.45*smoothstep(-.2,.4,mu));
}
