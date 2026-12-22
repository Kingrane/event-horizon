
// Space fixed to the first descent. Units are 10 m as in the contact mesh.
uniform sampler2D nixStencil;
uniform mat3 nixFrame,toLocal;
uniform vec3 nixOrigin;
uniform float nixMotion,nixRange;
float nixLine(float d,float w,float aa){
  return 1.-smoothstep(w-aa,w+aa,abs(d));
}
vec4 shadeNix(SurfaceIn s){
  vec3 p=nixFrame*s.relative+nixOrigin;
  vec3 v=normalize(toLocal*cameraPosition-s.relative);
  vec3 n=normalize(s.n);
  float snow=smoothstep(.38,.73,s.salt+.26*(s.grit-.5)+.1*n.y);
  float wall=1.-smoothstep(.48,.98,n.y);
  float ridge=noise3(s.local*vec3(.15,.021,.15)+.69*s.salt);
  float strata=noise3(vec3(s.local.xz*.011,s.local.y*.41+ridge));
  float wind=noise3(vec3(s.local.x*.38+s.local.z*.062,s.local.z*.036,s.local.y*.077+ridge*.68));
  float rime=smoothstep(.46,.79,.51*s.salt+.29*wind+.2*s.grit);
  snow*=.42+.58*wind;
  float facing=max(0.,dot(n,s.lightDir));
  vec3 rock=mix(vec3(.005,.021,.052),vec3(.085,.28,.38),ridge*ridge);
  rock*=.62+.6*strata;
  vec3 ice=mix(rock,vec3(.61,.78,.92),snow*(1.-wall*.92));
  ice=mix(ice,vec3(.66,.8,.9),rime*(1.-wall*.86));
  ice*=.54+.58*s.grit+.26*wind;
  float wrap=smoothstep(-.37,.78,dot(n,s.lightDir));
  vec3 col=ice*(vec3(.11,.23,.42)+vec3(1.,1.16,1.36)*(1.55*facing+.21*wrap)*s.shadow);
  col+=vec3(.06,.27,.39)*wrap*(.16+.84*ridge)*wall;

  // View-dependent refraction separates the upper and submerged veins.
  vec3 ray=refract(-v,n,.758);
  float lower=abs(noise3((s.local+ray*2.7)*.069+s.salt*.64)-.48);
  float deep=exp(-lower*38.)*(1.-.78*snow);
  vec3 plane=s.local*.01;
  float pressure=dot(plane,vec3(1.,.23,-.38))+.18*s.salt+.044*ridge;
  float secondary=dot(plane,vec3(.51,.91,1.25))+.18*wind+.025*strata;
  float gap=min(abs(fract(pressure)-.5),abs(fract(secondary)-.5)*1.8+.067*rime);
  float crack=exp(-gap*123.)*.012/(.012+fwidth(gap));
  crack+=.38*exp(-s.fracture*85.)*.017/(s.width+.017);
  float beat=.5+.5*nixMotion*sin(6.*time);
  vec3 glow=vec3(.015,.39,.68)*(.19+.52*beat)*(deep*.48+crack)*(.28+ridge);
  col*=1.-.7*exp(-gap*58.);
  col+=vec3(.11,.29,.49)*exp(-abs(gap-.018)*154.)*wind;
  float grazing=pow(1.-clamp(dot(n,v),0.,1.),4.);
  vec3 reflected=reflect(-v,n);
  float sun=length(reflected-s.lightDir);
  float mirror=(.12+.88*grazing)*(1.-snow*.9)*s.shadow;
  col+=mirror*vec3(.39,.8,1.)*(.09+2.7*exp(-sun*12.)+1.32*exp(-sun*4.)*s.grit);
  col+=vec3(.38,.73,1.)*pow(max(0.,2.*s.grit-1.),6.)*wrap;

  float aa=clamp(length(fwidth(p.xz))*.48,.035,3.);
  if(p.y>0. && abs(p.x)<80. && p.z<55. && p.z> -nixRange-55.){
    vec2 pad=p.xz+vec2(0.,p.z< -nixRange*.5?nixRange:0.);
    float r=length(pad);
    float boundary=min(-p.z,p.z+nixRange);
    float trail=smoothstep(18.,38.,boundary);
    float fault=p.x+5.*sin(p.z*.042)+3.*sin(p.z*.116)+5.*(ridge-.5)+1.2*(wind-.5);
    float fork=abs(fault)+sin(p.z*.34+s.salt)*1.6;
    float seam=abs(fault)+.94*(s.grit-.5);
    float crest=.5+.5*nixMotion*sin(6.*time+p.z*.051+1.32);
    float surge=crest*crest*crest;
    float split=nixLine(seam,.62,aa)+.42*nixLine(fork-3.1,.24,aa);
    col*=1.-.93*trail*exp(-abs(seam)*.17);
    glow+=trail*vec3(.045,.72,1.25)*(.62+1.91*surge)*
      (split+exp(-abs(seam)*.51)+.38*exp(-abs(seam)*.16)*ridge);
    // Warm lamps beneath the refrozen landing circles.
    float ring=nixLine(r-22.,.31,aa)+.39*nixLine(r-19.,.18,aa);
    float marks=nixLine(abs(pad.x)-12.,.31,aa)*nixLine(pad.y,12.,aa);
    float bars=nixLine(abs(pad.x)-9.,.38,aa)*nixLine(abs(pad.y)-10.,1.7,aa);
    vec2 uv=vec2(pad.x,-pad.y-10.)/vec2(25.,15.)+.5;
    float registry=texture2D(nixStencil,clamp(uv,0.,1.)).a*step(p.z,-nixRange*.5);
    glow+=vec3(1.,.74,.35)*registry*(.75+.46*strata);
    // Broken reflections and contact shade beneath the metal receivers.
    vec2 echo=vec2(abs(pad.x),pad.y)+vec2(.35,.68)*(wind-.5);
    float base=length((echo-vec2(26.,-13.))*vec2(.8,.44));
    float pool=exp(-abs(r-22.)*.64);
    col*=1.-.77*(1.-smoothstep(20.,24.,r));
    col*=1.-.9*exp(-.49*base);
    glow+=vec3(.95,.36,.065)*(.28*pool+.53*exp(-.66*base))*(.2+.8*wind);
    glow+=vec3(1.,.51,.13)*(ring+marks+bars+.31*exp(-abs(r-22.)*.93))*(.55+.87*ridge);
  }
  float day=smoothstep(-.22,.13,s.lightDir.y);
  col=mix(col,vec3(.08,.18,.33),s.haze*.92);
  vec4 result=terrainColor(col,s.d);
  result.rgb+=glow*(1.-s.haze)+vec3(.016,.043,.082)*(.25+.75*n.y)*(1.-day);
  return result;
}
