// Near-field cloud deck material for Ochre (surface kind 5). Owned by the Ochre flight profile.
vec4 shadeOchre(SurfaceIn s){
  vec3 local=s.local; vec3 relative=s.relative; vec3 n=s.n; vec3 lightDir=s.lightDir; vec2 groundOffset=s.groundOffset;
  float salt=s.salt; float shadow=s.shadow; float height=s.height; float d=s.d;
  // Ochre: deep bronze, copper & amber converging storm decks
  vec2 wind=vec2(-time*4.2,time*.75);
  vec3 cp=local+vec3(wind.x,0.,wind.y);
  float swirl=fbm(cp*vec3(.006,.018,.0036)+salt*.48);
  float eddy=fbm(cp*vec3(.020,.026,.013)+vec3(time*.10,0.,-swirl*1.3));
  float bands=.5+.5*sin(cp.z*.0058+swirl*4.1);
  float ridge=smoothstep(.28,.86,eddy*.52+bands*.48+local.y*.014);
  vec3 deepRust=vec3(.075,.028,.012);
  vec3 copper=vec3(.28,.125,.048);
  vec3 cream=vec3(.68,.46,.26);
  vec3 cloudBase=mix(deepRust,copper,clamp(bands*.55+swirl*.45,0.,1.));
  cloudBase=mix(cloudBase,cream,ridge*ridge);
  float wrap=clamp((dot(n,lightDir)+.35)/1.35,0.,1.);
  float mist=smoothstep(0.,1.,1.-exp(-length(groundOffset)*.00034));
  vec3 col=cloudBase*(vec3(.14,.08,.045)+vec3(1.22,.98,.72)*wrap*(.78+.22*shadow));
  col+=vec3(.78,.46,.22)*pow(max(0.,dot(-normalize(vec3(groundOffset.x,max(8.,height),groundOffset.y)),lightDir)),3.)*.18;
  col=mix(col,vec3(.26,.13,.065),mist*.80);
  return terrainColor(col,d);
}
