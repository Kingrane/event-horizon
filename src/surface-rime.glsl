// Near-field material for Rime (surface kind 0). Owned by the Rime flight profile.
vec4 shadeRime(SurfaceIn s){
  vec3 local=s.local; vec3 relative=s.relative; vec3 n=s.n; vec3 slope=s.slope; vec3 lightDir=s.lightDir; vec2 groundOffset=s.groundOffset;
  float salt=s.salt; float grit=s.grit; float vein=s.vein; float fracture=s.fracture; float width=s.width; float detailWeight=s.detailWeight;
  float height=s.height; float shadow=s.shadow; float haze=s.haze; float d=s.d;
  float crust=smoothstep(.28,.65,salt+.23*(grit-.5));
  vec3 rock=mix(vec3(.068,.048,.045),vec3(.37,.23,.145),salt);
  float frost=smoothstep(.48,.97,n.y)*(.35+.65*crust);
  vec3 base=mix(rock,vec3(.76,.79,.78),frost);
  base=mix(base,vec3(.26,.061,.018),exp(-vein*13.)*.78);
  base*=1.-.86*exp(-fracture*80.)*.035/(width+.035);
  vec3 grainNormal=vec3(salt-.5,0.,grit-.5);
  n=normalize(n+grainNormal*.21);
  float strata=noise3(vec3(local.xz*.019,local.y*.29+salt*1.6));
  base*=.69+.52*strata;
  float facing=max(0.,dot(n,lightDir));
  vec3 col=base*(.56+.86*grit)*(vec3(.085,.112,.166)+vec3(2.9,1.93,1.05)*facing*shadow);
  col+=vec3(.35,.47,.65)*exp(-height*.14)*exp(-length(groundOffset-vec2(0.,4.))*.46)*frost;
  col=mix(col,vec3(.41,.34,.31),haze*.72);
  return terrainColor(col,d);
}
