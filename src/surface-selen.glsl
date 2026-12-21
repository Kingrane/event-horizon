// Near-field material for Selen (surface kind 12). Owned by the Selen flight profile.
vec4 shadeSelen(SurfaceIn s){
  vec3 local=s.local; vec3 relative=s.relative; vec3 n=s.n; vec3 slope=s.slope; vec3 lightDir=s.lightDir; vec2 groundOffset=s.groundOffset;
  float salt=s.salt; float grit=s.grit; float fracture=s.fracture; float width=s.width; float shadow=s.shadow; float haze=s.haze; float d=s.d;
  // Selen (Nereid moon): pale cratered regolith, short airless light boundary.
  vec3 a=vec3(.18,.20,.23), b=vec3(.72,.74,.76), hz=vec3(.10,.12,.16);
  vec3 rego=mix(a,b,salt*.7+grit*.3);
  float facing=max(0.,dot(n,lightDir));
  vec3 col=rego*(.72+.55*grit)*(vec3(.045,.055,.075)+vec3(2.2,1.88,1.45)*facing*shadow);
  col=mix(col,hz,haze*.32);
  return terrainColor(col,d);
}
