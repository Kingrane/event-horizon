varying vec3 vPos, vNormal, vLocal;
varying float seed;
uniform float time;
float hash(float n){return fract(sin(n*54.71)*4173.32);}
float strip(float x,float width){return 1.-smoothstep(width,width+max(.00025,fwidth(x)),abs(x));}
void main(){
  vec3 n=normalize(vNormal);
  vec3 dir=normalize(cameraPosition-vPos);
  vec3 reflected=reflect(-dir,n);
  float distanceToEye=distance(vPos,cameraPosition);
  if(distanceToEye<.12)discard;
  float s=abs(vLocal.y)>.4999?vLocal.z:vLocal.y;
  float x=vLocal.x;
  vec2 panel=vec2(84.*x,10.*s);
  float face=hash(seed+floor(panel.x)*2.1+floor(panel.y)*.71);
  float scratch=noise3(vec3(panel.x*.4,panel.y*9.,seed*24.));
  float smudge=fbm(vec3(panel*1.35,seed));
  float worn=.16+.64*face+.22*scratch+.13*smudge;
  vec3 albedo=mix(vec3(.095,.108,.13),vec3(.39,.212,.086),smoothstep(.42,.91,seed));
  float seams=strip(fract(panel.x)-.5,.009)+strip(fract(panel.y)-.5,.02);
  float rim=strip(abs(s)-.485,.011);
  float recess=strip(abs(s)-.31,.04)+strip(s,.075);
  float profile=1.-.73*recess+.42*rim;
  vec3 day=normalize(vec3(-.44,.58,-.7));
  float sun=dot(day,n)*.5+.5;
  float shadow=.17+.83*smoothstep(-.25,.25,sin(vPos.z*1.21+vPos.x*.72+vPos.y*.26+time*.12));
  float sheen=pow(max(0.,dot(day,reflected)),8.);
  float grazing=pow(1.-abs(dot(n,dir)),3.);
  vec3 color=albedo*(.03+sun*sun*.52*shadow)*worn*profile;
  float band=abs(sin(reflected.y*13.+reflected.z*6.+smudge*.4));
  color+=mix(vec3(.47,.64,.85),vec3(1.,.72,.44),seed)*(sheen*(.3+worn)*3.+.085*grazing+.11*pow(band,18.))*worn*profile;
  color*=1.-min(.7,seams*.58);
  float rail=strip(abs(s)-.424,.0055)+.46*strip(abs(s)-.29,.004);
  float leads=step(.73,face)*strip(abs(s)-.18,.012);
  color+=vec3(1.,.51,.19)*(rail*(.023+1.25*pow(seed,7.))+leads*.13);
  color*=.64+.43*shadow;
  float sparkle=pow(max(0.,dot(normalize(vec3(-.6,.24,-1.)),reflected)),54.);
  color+=vec3(1.,.73,.42)*sparkle*shadow*2.;
  color+=vec3(.62,.81,1.)*rim*rim*worn*.14;
  float d=distanceToEye;
  float haze=1.-exp(-.0038*d-.00182*d*d);
  vec3 air=mix(vec3(.085,.096,.112),vec3(.55,.41,.275),pow(max(0.,dot(-dir,normalize(vec3(.27,.1,-1.)))),13.));
  air+=vec3(.44,.52,.62)*pow(max(0.,dot(-dir,day)),9.);
  gl_FragColor=vec4(mix(color,air,haze),1.);
}
