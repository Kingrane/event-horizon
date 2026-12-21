// Orbital material for Ochre (kind 10). Owned by the Ochre flight profile.
float ochreFbm3(vec3 p){
  float n=0.,a=.55;
  for(int i=0;i<3;i++){
    n+=a*noise3(p);
    p=p.yzx*2.08+vec3(3.1,-1.7,5.3);
    a*=.48;
  }
  return n;
}
vec3 ochreSpin(vec3 q,vec3 c,vec2 rad,float spin,out float r){
  vec3 t1=normalize(cross(vec3(0.,1.,0.),c));
  vec3 t2=cross(c,t1);
  vec3 d=q-c;
  float u=dot(d,t1),v=dot(d,t2);
  vec2 e=vec2(u/rad.x,v/rad.y);
  r=length(e);
  float tw=spin*2.7*exp(-r*r*1.15)/(1.+.55*r*r);
  float ca=cos(tw),sa=sin(tw);
  vec2 er=vec2(ca*e.x-sa*e.y,sa*e.x+ca*e.y);
  return c*dot(q,c)+t1*(er.x*rad.x)+t2*(er.y*rad.y);
}
float ochreRadius(vec3 q,vec3 c,vec2 rad){
  vec3 t1=normalize(cross(vec3(0.,1.,0.),c));
  vec3 t2=cross(c,t1);
  vec3 d=q-c;
  return length(vec2(dot(d,t1)/rad.x,dot(d,t2)/rad.y));
}
float ochreDome(float r){
  return exp(-r*r*.95)-.42*exp(-r*r*11.);
}
float ochreCloudH(vec3 q){
  return noise3(vec3(q.xz*5.5,q.y*13.))+noise3(vec3(q.xz*13.+2.7,q.y*30.+1.9))*.48;
}
void shadeOchre(in vec3 n,in vec3 p,in vec3 view,in vec3 sunDir,in vec3 axis,in float time,in float f,in float fres,inout float mu,out vec3 color,out vec3 emission,out vec3 rim){
  color=vec3(0.);emission=vec3(0.);rim=vec3(0.);
  vec3 C0=normalize(vec3(.86,-.30,.42));vec2 R0=vec2(.25,.165);
  vec3 C1=normalize(vec3(-.52,.26,.81));vec2 R1=vec2(.075,.055);
  vec3 C2=normalize(vec3(-.20,-.42,-.88));vec2 R2=vec2(.095,.075);
  vec3 C3=normalize(vec3(.30,.47,-.83));vec2 R3=vec2(.17,.062);
  // Zonal jets with latitude shear, meandering and converging vortices.
  float shear=time*(.007*sin(p.y*6.1+.4)+.0042*sin(p.y*13.7-1.1))+.14*sin(p.y*8.6+.3)+.07*sin(p.y*17.3-1.4);
  float ca=cos(shear),sa=sin(shear);
  vec3 q=vec3(ca*p.x+sa*p.z,p.y,-sa*p.x+ca*p.z);
  float r0,r1,r2,r3;
  q=ochreSpin(q,C0,R0,1.,r0);
  q=ochreSpin(q,C1,R1,-1.,r1);
  q=ochreSpin(q,C2,R2,1.,r2);
  q=ochreSpin(q,C3,R3,-1.,r3);
  float base=ochreFbm3(vec3(q.xz*6.6,q.y*15.5));
  float eddy=noise3(vec3(q.xz*19.,q.y*42.+3.7));
  float silk=noise3(vec3(q.xz*45.,q.y*108.+base*2.2));
  float bl=q.y+.055*(base-.5)+.020*(eddy-.5);
  float tone=.52+.19*sin(bl*20.+1.6*sin(bl*7.4+.6))+.10*sin(bl*45.+2.0*sin(bl*13.3+1.1))
    +.30*(eddy-.5)+.17*(silk-.5)+.24*(base-.5);
  tone=clamp(tone,0.,1.);
  vec3 deep=vec3(.048,.019,.010);
  vec3 umber=vec3(.095,.040,.020);
  vec3 copper=vec3(.255,.105,.043);
  vec3 caramel=vec3(.42,.228,.096);
  vec3 sand=vec3(.68,.515,.315);
  vec3 ivory=vec3(.86,.76,.58);
  vec3 smoke=vec3(.36,.335,.315);
  vec3 col=mix(deep,umber,smoothstep(.06,.28,tone));
  col=mix(col,copper,smoothstep(.24,.44,tone));
  col=mix(col,caramel,smoothstep(.40,.58,tone));
  col=mix(col,sand,smoothstep(.54,.70,tone));
  col=mix(col,ivory,smoothstep(.68,.84,tone));
  float grey=smoothstep(.58,.86,.46+.42*sin(bl*15.+2.1)+.55*(silk-.5)+.18*(base-.5));
  col=mix(col,smoke,grey*.42);
  float polar=smoothstep(.66,.93,abs(q.y)+.05*(eddy-.5));
  col=mix(col,vec3(.40,.34,.29)*(.8+.3*silk),polar*.36);
  col=mix(col,vec3(.14,.08,.05),polar*polar*.30*(.45+.55*eddy));
  // Large long-lived storm: copper core, dark eye and pale collar.
  float b0=exp(-r0*r0*1.0);
  col=mix(col,vec3(.31,.10,.036)*(.88+.28*eddy),clamp(b0*.9,0.,1.));
  col=mix(col,vec3(.065,.024,.012),clamp(exp(-r0*r0*13.)*.82,0.,1.));
  float c0=(r0-.95)/.24;
  col=mix(col,vec3(.83,.71,.52)*(.9+.16*silk),clamp(exp(-c0*c0)*.62,0.,1.));
  // Smaller bright oval, copper oval and a dark elongated barge.
  col=mix(col,vec3(.86,.78,.63)*(.9+.18*silk),clamp((1.-smoothstep(.62,1.15,r1))*.85,0.,1.));
  col=mix(col,vec3(.96,.90,.78),clamp(exp(-r1*r1*5.)*.32,0.,1.));
  float c1=(r1-1.0)/.22;
  col=mix(col,vec3(.46,.34,.23),clamp(exp(-c1*c1)*.24,0.,1.));
  col=mix(col,vec3(.48,.20,.075),clamp((1.-smoothstep(.45,1.2,r2))*.58,0.,1.));
  col=mix(col,vec3(.17,.07,.032),clamp(exp(-r2*r2*8.)*.5,0.,1.));
  col=mix(col,vec3(.11,.046,.022)*(.88+.25*eddy),clamp((1.-smoothstep(.55,1.22,r3))*.75,0.,1.));
  float c3=(r3-.95)/.25;
  col=mix(col,vec3(.46,.31,.20),clamp(exp(-c3*c3)*.20,0.,1.));
  float high=smoothstep(.56,.82,base*.50+eddy*.32+silk*.18);
  col=mix(col,vec3(.88,.79,.63),high*.26);
  // Self-shadowing: high cloud decks and storm domes shade lower belts.
  vec3 sunTan=sunDir-n*mu;
  float sl=length(sunTan);
  vec3 sd=sl>1.e-4?sunTan/sl:vec3(0.,0.,0.);
  vec3 ps=normalize(p+sd*.022);
  vec3 qs=ps;
  float sr0=ochreRadius(ps,C0,R0),sr1=ochreRadius(ps,C1,R1),sr2=ochreRadius(ps,C2,R2),sr3=ochreRadius(ps,C3,R3);
  float H0=ochreCloudH(q)*.55+(ochreDome(r0)*.58+ochreDome(r1)*.10+ochreDome(r2)*.10+ochreDome(r3)*.10);
  float Hs=ochreCloudH(qs)*.55+(ochreDome(sr0)*.58+ochreDome(sr1)*.10+ochreDome(sr2)*.10+ochreDome(sr3)*.10);
  float castSh=clamp((Hs-H0)*3.6,0.,1.)*smoothstep(-.06,.15,mu);
  col*=mix(vec3(1.),vec3(.48,.40,.36),castSh*.9);
  color=col;
  // Sparse lightning spots inside storm belts on the night hemisphere.
  float night=1.-smoothstep(-.24,.02,mu);
  float lb=noise3(q*58.+vec3(time*2.4,0.,time*1.1));
  float lw=noise3(q*23.+vec3(0.,time*3.4,0.)+vec3(5.3,1.7,2.9));
  float bolt=smoothstep(.84,.95,lb)*smoothstep(.52,.78,lw);
  float stormy=clamp(b0+(1.-smoothstep(.62,1.15,r1))*.5+(1.-smoothstep(.45,1.2,r2))*.75+(1.-smoothstep(.55,1.22,r3))*.5,0.,1.);
  emission=vec3(.80,.89,1.18)*bolt*night*stormy*.75;
  vec3 rimCol=mix(vec3(.68,.36,.15),vec3(.92,.82,.64),smoothstep(-.18,.45,mu));
  rim=rimCol*pow(fres,3.4)*(.35+.65*smoothstep(-.30,.22,mu));
}
