varying vec3 surfacePoint,facet;
varying vec4 alloy;
varying vec3 trace;
varying vec2 uvRail;
uniform sampler2D archive;
uniform mat3 latticeFrame;
uniform float elapsed,slice,weave;
float line(float d,float w){
  float footprint=max(.0001,fwidth(d));
  return (1.-smoothstep(max(0.,w-footprint*.5),w+footprint*.5,abs(d)))*min(1.,2.*w/footprint);
}
void main(){
  vec3 p=surfacePoint;
  vec3 eye=cameraPosition-p;
  float d=length(eye);
  // Near clipping is performed by the camera so occluded fragments can fail early depth tests.
  vec3 view=eye/d;
  float seed=alloy.y;
  vec3 n=normalize(mix(normalize(facet),normalize(cross(dFdx(p),dFdy(p))),.64));
  float scan=uvRail.x*.83+trace.y*6.+seed*5.;
  float y=uvRail.y;
  float edge=smoothstep(.288,.49,abs(y));
  vec3 flange=normalize(cross(n,abs(n.y)<.8?vec3(0,1,0):vec3(1,0,0)));
  n=normalize(n+flange*(edge*y*.37+seed*.042));
  vec3 reflected=reflect(-view,n);
  float a=noise3(vec3(scan*.42,y*.3,seed*33.));
  float brush=noise3(vec3(scan*4.,y*46.,seed*13.));
  float streak=noise3(vec3(scan*1.3,y*8.,seed*96.));
  float band=fract(scan*.16+seed);
  float seam=line(band-.5,.002);
  float gutter=line(abs(y)-.38,.035);
  float heat=trace.x;
  vec3 graphite=mix(vec3(.021,.024,.029),vec3(.44,.45,.415),clamp(alloy.x*.92,0.,1.));
  vec3 metal=mix(graphite,vec3(.26,.177,.095),smoothstep(.42,.91,seed));
  metal*=.58+.35*streak+.16*brush+.18*step(.48,band);
  vec3 key=normalize(vec3(-.69,.55,-.25));
  float lightMask=.13+.87*smoothstep(-.55,.61,sin(.67*p.x+.71*p.y-.37*p.z+slice*.9)+.43*sin(p.y*2.+p.z*1.5));
  float keyLight=.115+1.92*max(0.,dot(n,key))*lightMask;
  vec3 color=metal*keyLight;
  float fres=pow(max(0.,1.-abs(dot(n,view))),4.);
  vec3 env=vec3(.51,.68,.85)*smoothstep(.67,1.,reflected.y)*.45;
  float stripe=abs(dot(reflected,normalize(vec3(.2,.8,.41)))+.28*(a-.5));
  env+=vec3(.95,.76,.53)*exp(-stripe*18.)*(.25+lightMask*2.);
  env+=vec3(.64,.74,.92)*pow(max(0.,dot(reflected,key)),32.)*1.72;
  color+=env*(.08+fres*.54+edge*.38+seed*.12)*(.47+streak);
  color*=1.-.72*max(seam,gutter);
  float wire=line(abs(y)-.451,.013);
  float lit=step(.93,seed)*(.19+.51*heat)+step(.88,alloy.x)*.04;
  color+=vec3(1.,.69,.36)*(wire*.14+lit*(.19+wire)*(.31+1.62*a));
  color+=vec3(.72,.86,1.)*pow(max(0.,dot(reflected,normalize(vec3(.42,-.18,.87)))),90.)*edge;
  // Material windows: selected historic light travels along successive
  // slits of the same volume, rather than a separate replay on the HUD.
  vec2 chart=alloy.z<.244?p.zy:alloy.z<.44?p.zx:p.xy;
  vec2 sampleAt=fract(chart*vec2(.127,.224)+vec2(.52,.46+slice*.082));
  vec2 mask=smoothstep(vec2(0.),vec2(.065),min(sampleAt,1.-sampleAt));
  float window=mask.x*mask.y*(.022+.19*smoothstep(.56,.91,alloy.x));
  vec3 memory=texture2D(archive,sampleAt+vec2(.002*seed,.0015*brush)).rgb;
  vec3 skySpec=texture2D(archive,fract(reflected.xy*.44+.5)).rgb;
  color+=min(memory,vec3(2.4))*window*(.33+.67*streak);
  color+=min(skySpec,vec3(1.7))*(.026+.176*fres+.035*edge);
  float lightWell=pow(max(0.,dot(view,normalize(vec3(.39,.14,1.)))),12.);
  float occlusion=.27+.57*smoothstep(-.2,.9,sin(dot(p,vec3(.75,.08,.51))+slice)*.74+cos(p.y*.82+p.z*.12)*.42);
  color*=mix(.31,1.,smoothstep(.06,.68,brush))*occlusion;
  color=pow(max(color,vec3(0.)),vec3(1.17));
  color+=vec3(.45,.55,.72)*edge*lightWell*pow(streak,6.);
  // The selected instant cuts through each bundle at a different depth.
  float width=max(.003,fwidth(trace.y));
  float age=abs(trace.y-(.5+.5*slice));
  float front=1.-smoothstep(.004,.012+width,age);
  if(alloy.w>3.5 && alloy.w<4.5){
    // Selected leaves catch light from the recording. Neighbouring
    // laminae receive a broader, weaker bounce across the stack.
    float bounce=exp(-age*24.);
    float slit=abs(fract(uvRail.x*.83)-.5);
    float pane=1.-smoothstep(.31,.47,slit);
    vec3 ivory=mix(vec3(.79,.85,.86),vec3(1.,.78,.44),seed);
    color+=ivory*(.36+.7*heat)*(.27+.73*streak)*
      (front*(.32+edge*2.7+pane*.78)+bounce*(.22+.43*edge));
  }
  color+=front*(.025+.085*heat)*vec3(.78,.86,.92)*(.07+.93*edge)*(.17+.83*brush)*occlusion;
  // Common light field shared by recordings and the crossing plates.
  vec3 joint=latticeFrame*(3.5-mod(transpose(latticeFrame)*p,7.));
  float radius2=dot(joint,joint);
  float pool=max(0.,1.-radius2*.087);
  float facing=max(0.,dot(joint,n)*inversesqrt(radius2+.04));
  float bounce=pool*pool/(.38+radius2);
  vec3 lamp=mix(vec3(1.,.75,.41),vec3(.71,.86,1.),smoothstep(.2,.82,seed));
  color+=lamp*bounce*(.26+1.24*facing)*(.92+metal+front*.72);
  // Light scattered from the recessed ends is visible between the sheets.
  float scatter=exp(-radius2*.31);
  color+=vec3(.39,.31,.185)*scatter*(.48+.85*streak);
  if(alloy.w>4.5){
    float bevel=smoothstep(.41,.5,abs(y));
    float current=exp(-age*18.);
    float lacquer=.48+.45*seed;
    color*=lacquer;
    color+=lamp*(.13+.34*current)*bevel*(.12+streak);
    color+=lamp*current*(.06+.27*bounce)*(.35+heat);
    float ends=smoothstep(2.24,3.54,abs(uvRail.x));
    color+=vec3(1.,.84,.56)*ends*(.12+bevel*.25+current*.48)*(.65+.6*seed);
  }
  float fade=smoothstep(14.,27.,d);
  float light=pow(max(0.,dot(-view,normalize(vec3(-.19,.08,-1.)))),12.);
  vec3 air=vec3(.008,.009,.012)+light*vec3(.12,.106,.073);
  float mist=(1.-exp(-d*.031))*.44;
  color=mix(color,air,clamp(fade+mist,0.,1.));
  gl_FragColor=vec4(color,1.);
}
