// Rotating dipole, optically thin polar jets and the magnetosphere.
vec3 vesper(vec3 ray){
  vec3 axis=normalize(vec3(.44+.12*cos(time*1.14),1.,.34*sin(time*1.14)));
  float d=dot(ray,-eye);
  float r=length(cross(ray,eye));
  vec3 skyDir=normalize(ray+normalize(eye)*(.16/max(.5,r))*smoothstep(0.,2.,d));
  vec3 c=skyColor(skyDir)*vec3(.52,.79,1.3);
  float nebula=fbm(ray*5.7+vec3(3.,.5,1.));
  float dust=detail(ray*34.+nebula*6.);
  float gas=exp(-abs(ray.y+ray.x*.35-.03+nebula*.5)*3.);
  c+=mix(vec3(.24,.065,.37),vec3(.035,.31,.48),dust)*gas*pow(nebula,3.);
  if(d>0.){
    float outDist=max(0.,r-.97);
    c+=vec3(.32,.68,1.)*(.92*exp(-outDist*3.1)+.14*exp(-outDist*.32));
    vec3 n=normalize(eye+ray*(d-sqrt(max(0.,.9409-r*r))));
    if(r<.97) {
      float storm=fbm(n*8.+time*.23);
      c=vec3(1.65,3.,4.7)*(.55+storm*storm*3.);
    }
    // Dipole field lines r = L sin²(theta), sampled on the sky plane.
    vec3 p=eye+ray*d;
    float lat=dot(axis,p)/max(.001,r);
    float L=r/max(.018,1.-lat*lat);
    float strand=abs(sin(L*3.5+sin(L*.76)+time*.32+2.*dust));
    float arc=exp(-16.*strand)*smoothstep(.97,1.32,r)*exp(-L*.19);
    c+=vec3(.12,.48,1.)*arc*(.05+nebula)*dust*.62;
  }
  float k=dot(axis,ray);
  float dist=(dot(axis,eye)*k-dot(eye,ray))/max(.001,1.-k*k);
  if(dist>0.){
    vec3 p=eye+ray*dist;
    float z=abs(dot(axis,p)), w=length(cross(p,axis));
    float width=.095+z*.051;
    float knot=detail(vec3(p*2.-axis*sign(dot(axis,p))*time*2.7));
    float jet=exp(-w/width)*(1.+knot*2.)*exp(-.094*z);
    c+=vec3(.14,.46,1.)*jet+vec3(.6,1.,1.)*exp(-w*5./width)*jet*2.;
  }
  return c;
}
// Advect the last exterior light on a family of bent cylindrical shells.
// A ray at radius r meets each shell at a different optical travel time.
vec3 passage(vec2 uv,float progress){
  float t=progress*13.8;
  float motion=mix(1.,.28,reduced);
  float unroll=smoothstep(.35,.91,progress);
  float pull=smoothstep(.09,.47,progress);
  vec2 bend=motion*vec2(sin(t*.83),cos(t*.68))*.12;
  vec2 p=uv+bend*.55;
  float r=max(.001,length(p));
  float square=pow(pow(abs(p.x),6.)+pow(abs(p.y),6.),1./6.);
  float rho=mix(r,square,unroll);
  vec2 dir=p/r;
  float z=1./(.032+rho);
  float a=atan(p.y,p.x);
  float advance=motion*t;
  float spin=z*.38+advance*.28;
  vec3 c=vec3(0.);
  for(int j=0;j<12;j++){
    float s=float(j)/12.;
    float depth=z*(.72+s*.88);
    float phaseZ=depth-advance*1.6;
    float angle=a+(1.-unroll)*(.34*depth+.18*advance+2.7*s);
    vec2 d=vec2(cos(angle),sin(angle));
    float flow=noise3(vec3(d*4.,phaseZ*.35+13.*s));
    float skin=noise3(vec3(d*37.+flow*1.2,phaseZ*.65));
    float ridge=abs(sin(phaseZ*2.7+flow*2.+skin*.5+s*2.));
    float lum=(.0035/(ridge+.014)+.029*pow(skin,5.))*smoothstep(.06,.32,rho);
    vec2 memory=.5+vec2(.285,.11)*d*(.8+.28*flow)+vec2(.0,.032*cos(phaseZ));
    vec3 inherited=texture2D(archive,clamp(memory,.003,.997)).rgb;
    vec3 starlight=skyColor(normalize(vec3(d*.64,sin(depth*.4)+.3)));
    vec3 scatter=mix(vec3(.18,.27,.54),vec3(.87,.64,.38),flow);
    vec3 color=mix(scatter,inherited*1.3,.57)+starlight*3.;
    c+=color*lum*(.48+skin);
  }
  float seam=noise3(vec3(dir*180.,t*.11));
  float fibers=pow(seam,10.)*smoothstep(.065,.39,r);
  vec3 matter=texture2D(archive,.5+vec2(.27,.105)*dir).rgb;
  c+=mix(vec3(.6,.81,1.),matter,.53)*fibers*(1.3+.7*cos(spin));
  float crest=abs(rho-mix(1.37,.032,pull)-.019*(1.-pull)*sin(4.*a+advance));
  c+=vec3(.92,.67,.39)*.004/(crest+.009)*(1.-unroll)*(1.-smoothstep(.72,1.,pull));
  float twist=a+spin*.6;
  vec2 slice=vec2(cos(twist),sin(twist));
  vec3 fromDisk=texture2D(archive,.5+slice*vec2(.31,.14)*(1.+.21*sin(z*1.6-advance))).rgb;
  float stream=noise3(vec3(slice*7.,z*.29-advance*.55));
  c+=fromDisk*pow(stream,4.)*smoothstep(.024,.27,rho)*1.9;
  c+=vec3(.45,.65,1.)*pow(seam,10.)*.65;
  // Light returns from the edge of the captured field, after the dark drift.
  float arrival=smoothstep(.154,.38,progress+.061*smoothstep(.0,.9,r));
  return c*arrival;
}
