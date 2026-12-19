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
vec3 passage(vec2 uv, float t){
  float speed=mix(1.,.28,reduced);
  float advance=t*speed*4.;
  vec3 c=vec3(.001,.002,.006);
  vec2 bend=vec2(sin(t*1.4),cos(t*1.1))*.13*speed;
  // Transparent cross sections of a curved light cone, travelling towards the eye.
  for(int j=0;j<20;j++){
    float z=mod(float(j)-advance,20.)+.08;
    vec2 p=uv*z+bend*sin(z*.44)+bend*z*.56;
    float a=atan(p.y,p.x)+z*.21+advance*.1;
    vec2 dir=vec2(cos(a),sin(a));
    float dust=noise3(vec3(dir*6.,floor(advance+z)*.27));
    float clump=detail(vec3(dir*29.,z*.48+advance*.48+dust*3.));
    dust+=.24*(clump-.5);
    float r=length(p);
    float wall=abs(r-(1.26+.65*dust+.12*sin(4.*a+z*.58)));
    float energy=(.009/(wall+.007)+.15*exp(-wall*5.))*exp(-z*.058);
    vec3 hue=mix(vec3(.028,.145,.49),vec3(1.3,.49,.096),smoothstep(.17,.8,dust));
    vec3 shell=skyColor(normalize(vec3(dir,r-1.-dust)));
    c+=(hue*energy*(.16+.84*dust)*pow(2.*clump,2.)+shell*energy*4.)*smoothstep(.1,2.2,z);
  }
  vec2 p=uv+bend*.55;
  vec2 dir=normalize(p+vec2(.0001));
  float line=noise3(vec3(dir*260.,time*.65));
  float r=length(p);
  c+=vec3(.44,.67,1.)*pow(line,14.)*smoothstep(.11,.74,r)*1.8;
  c+=vec3(.55,.74,1.)*.002/(.001+r*r);
  return c;
}
