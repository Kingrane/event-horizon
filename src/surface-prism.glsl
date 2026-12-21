// Near-field material for Opal (surface kind 8). Owned by the Opal flight profile.
vec4 shadePrism(SurfaceIn s){
  vec3 local=s.local; vec3 relative=s.relative; vec3 n=s.n; vec3 slope=s.slope; vec3 lightDir=s.lightDir; vec2 groundOffset=s.groundOffset;
  float salt=s.salt; float grit=s.grit; float fracture=s.fracture; float width=s.width; float shadow=s.shadow; float haze=s.haze; float d=s.d;
  // Opal (Vesper prismatic world): terraced obsidian with emerald & copper crystal seams.
  float band=smoothstep(.15,.28,fract(local.y*.08+salt*1.4));
  vec3 obs=mix(vec3(.018,.024,.034),vec3(.042,.23,.21),salt*.65+band*.35);
  obs=mix(obs,vec3(.50,.28,.10),smoothstep(.60,.92,fract(salt*3.1+local.y*.05))*.70);
  float facing=max(0.,dot(n,lightDir));
  vec3 col=obs*(.65+.58*grit)*(vec3(.04,.08,.14)+vec3(.78,.98,1.35)*facing*shadow);
  col+=mix(vec3(.06,.62,.56),vec3(.84,.54,.19),band)*exp(-fracture*62.)*.52;
  col=mix(col,vec3(.05,.15,.20),haze*.48);
  return terrainColor(col,d);
}
