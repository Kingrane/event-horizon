// Orbital material for Rime (kind 9). Owned by the Rime flight profile.
// White evaporite crust fractured by winding salt canyons: pale halite
// plateaus, warm gypsum beds and dark brine floors with rust-stained breaks.
// The canyon field matches the local height network so the views agree.
float rimeCanyon(vec3 p,float f){
  vec3 w=p*1.9+vec3(f*.42,f*.42,0.);
  float a=abs(noise3(w)-.5);
  float b=abs(noise3(w*2.1+7.3)-.5);
  float c=abs(noise3(w*5.7-3.1)-.5);
  float aa=max(.001,fwidth(a));
  float ba=max(.001,fwidth(b));
  float trunk=1.-smoothstep(.012-aa,.012+aa+.055,a+.03*(b-.24));
  float tribut=1.-smoothstep(.016-ba,.016+ba+.04,b+.022*(c-.24));
  float rill=1.-smoothstep(.008,.036,c);
  return clamp(trunk+tribut*.52+rill*.30,0.,1.);
}
void shadeRime(in vec3 n,in vec3 p,in vec3 view,in vec3 sunDir,in vec3 axis,in float time,in float f,in float fres,inout float mu,out vec3 color,out vec3 emission,out vec3 rim){
  color=vec3(0.);emission=vec3(0.);rim=vec3(0.);
  // Shared large-scale fields: evaporite plateaus, ancient ridges, salt pans.
  vec3 plate=p*3.2+vec3(f,.35*f,0.)+.19*fbm(p*17.);
  float salt=fbm(plate*2.7);
  float rock=ridges(plate*7.);
  float basin=smoothstep(.30,.58,salt+.14*(rock-.62));
  // Broken oxide seams along faults and fracture lines.
  float seam=abs(noise3(plate+salt*.54)-.48);
  float rift=abs(noise3(plate.zxy*2.6+rock*.27)-.54);
  float gap=min(seam,rift*2.7);
  float aa=max(.001,fwidth(gap));
  float can=rimeCanyon(p,f);
  float footprint=length(fwidth(n));
  float nearDetail=1.-smoothstep(.00006,.0009,footprint);
  // Salt plateau: pale halite crust, brighter wind-scoured basins, faint tan
  // gypsum dust and darker ridges along the old tectonic pattern.
  vec3 plateau=mix(vec3(.66,.69,.71),vec3(.88,.89,.87),smoothstep(.28,.82,salt));
  plateau=mix(plateau,vec3(.95,.95,.93),basin*.42);
  plateau=mix(plateau,vec3(.60,.50,.38),smoothstep(.50,.86,salt+.22*(1.-rock))*.26);
  plateau*= .78+.30*smoothstep(.25,.75,rock);
  // Canyon walls expose stacked beds; floors hold dark brine and rust flats.
  float bed=.5+.5*sin(salt*16.+rock*8.);
  float bed2=.5+.5*sin(salt*41.-rock*13.);
  vec3 wall=mix(vec3(.72,.67,.58),vec3(.90,.88,.82),bed*.62+bed2*.38);
  wall=mix(wall,vec3(.30,.19,.12),smoothstep(.62,.92,bed2*.5+(1.-salt)*.5)*.62);
  vec3 floorCol=mix(vec3(.12,.15,.19),vec3(.34,.24,.16),smoothstep(.42,.80,bed+salt*.3));
  vec3 crust=mix(plateau,wall,smoothstep(.26,.78,can));
  crust=mix(crust,floorCol,smoothstep(.68,.94,can)*(.55+.45*smoothstep(.2,.72,rock+.3)));
  // Rust oxides along the old breaks and canyon rims.
  float rust=exp(-gap*13.)*(.22+.78*basin)*(1.-can*.62);
  crust=mix(crust,vec3(.40,.105,.032),rust*.80);
  // Relief shading: ridged crust modulated by the canyon cuts.
  float ridgeLight=.62+.62*rock;
  color=crust*ridgeLight*(1.-(1.-smoothstep(.2,.62,can))*.20);
  color*=1.-.80*(1.-smoothstep(.002,.011+aa,gap))*.010/(.010+aa);
  // Close orbital detail: fine grain, fractures and bed flats.
  if(nearDetail>0.){
    float hills=fbm(n*320.+salt*3.);
    float scree=fbm(n*2400.+hills*2.);
    float ravine=abs(noise3(n*660.+scree*.47)-.48);
    color*=mix(vec3(1.),mix(vec3(.62,.52,.44),vec3(1.26),smoothstep(.21,.76,hills+.37*(scree-.5))),nearDetail);
    color*=1.-.40*nearDetail*exp(-ravine*24.)*(1.-can*.6);
    float bedNear=smoothstep(.35,.65,abs(fract(salt*7.+scree*3.)-.5)*2.);
    color*=1.-nearDetail*.16*bedNear*(1.-smoothstep(.3,.8,can));
  }
  // Broad glint and directional relief stay coherent at orbital speed.
  vec3 along=sunDir-n*mu;
  float fall=(salt-fbm(plate*2.7+along*.028));
  mu+=clamp(fall*1.35,-.1,.1)*smoothstep(-.08,.22,mu);
  emission=vec3(.42,.54,.64)*pow(max(0.,dot(reflect(-sunDir,n),view)),28.)*basin*smoothstep(0.,.21,mu);
  // Blown snow dust settling in the canyons just after sunrise.
  emission+=vec3(.12,.16,.21)*can*pow(max(0.,1.-abs(mu)*1.6),2.)*.10;
  rim=vec3(.12,.19,.29)*pow(fres,5.)*smoothstep(-.12,.4,mu);
}
