varying vec2 uv0;
uniform sampler2D hdr, b0, b1, b2, b3, b4, b5;
uniform vec2 pixel;
uniform float uExposure, uBloom, uBloomThr, uContrast, uSat, uGamma;
uniform sampler2D metered;
uniform float uUltra,uHalation;
uniform float uMotion, uDiffract, uChroma, uSharp, uTime, uGrain;
float L(vec3 c){return dot(c,vec3(.2126,.7152,.0722));}
vec3 src(vec2 p){return texture2D(hdr,p).rgb;}

// Soft edge-directed luminance antialiasing preserving razor-sharp stars and hull edges.
vec3 antialias(vec2 p){
  vec3 c=src(p);
  float a=L(src(p+pixel*vec2(-.65,.65))), b=L(src(p+pixel*.65));
  float d=L(src(p-pixel*.65)), e=L(src(p+pixel*vec2(.65,-.65)));
  float lo=min(min(a,b),min(d,e)),hi=max(max(a,b),max(d,e));
  if(hi-lo<max(.038,L(c)*.14)) return c;
  vec2 dir=vec2(d+e-a-b,a+d-b-e);
  dir=clamp(dir/(min(abs(dir.x),abs(dir.y))+.04*(a+b+d+e)+.008),-4.,4.)*pixel;
  vec3 m=.5*(src(p+.2*dir)+src(p-.2*dir));
  vec3 f=.5*m+.25*(src(p+.5*dir)+src(p-.5*dir));
  return mix(c,(L(f)<lo||L(f)>hi)?m:f,.76);
}

// Lightweight contrast-adaptive sharpening active only when internal scale < 1.0 (zero halos).
vec3 adaptiveSharpen(vec2 p, vec3 base){
  if(uSharp<.005) return base;
  vec3 n=src(p+vec2(0.,pixel.y)), s=src(p-vec2(0.,pixel.y));
  vec3 e=src(p+vec2(pixel.x,0.)), w=src(p-vec2(pixel.x,0.));
  vec3 lo=min(base,min(min(n,s),min(e,w)));
  vec3 hi=max(base,max(max(n,s),max(e,w)));
  float k=clamp(uSharp*.48,0.,.26);
  vec3 sharp=base+(base-(n+s+e+w)*.25)*k*3.2;
  return clamp(sharp,lo,hi);
}
// Optional delicate radial boost blur (respects Reduced motion, uMotion = 0 at rest).
vec3 radialSample(vec2 p, vec3 base){
  if(uMotion<.005) return base;
  vec2 dir=(p-.5)*uMotion*.014;
  float edgeMask=smoothstep(.18,.68,length(p-.5));
  dir*=edgeMask;
  if(dot(dir,dir)<1e-8) return base;
  vec3 acc=base*.42;
  acc+=src(p-dir*.35)*.22;
  acc+=src(p-dir*.70)*.18;
  acc+=src(p-dir*1.05)*.12;
  acc+=src(p-dir*1.45)*.06;
  return acc;
}

// Whisper-light tight optical diffraction on pinpoint HDR highlights (zero sliding ghost/streak).
vec3 microDiffraction(vec2 p){
  if(uDiffract<.001) return vec3(0.);
  vec2 ax=vec2(pixel.x*10.,0.), ay=vec2(0.,pixel.y*10.);
  vec3 sx=max(vec3(0.),texture2D(b1,p+ax).rgb+texture2D(b1,p-ax).rgb-vec3(2.35));
  vec3 sy=max(vec3(0.),texture2D(b1,p+ay).rgb+texture2D(b1,p-ay).rgb-vec3(2.35));
  return min(sx+sy,vec3(1.1))*uDiffract*.008;
}

// Ultra-delicate edge chromatic hint (center ~74% completely untouched).
vec3 edgeChroma(vec2 p, vec3 base){
  vec2 off=p-.5;
  float r2=dot(off,off);
  float mask=smoothstep(.15,.42,r2);
  float amt=(uChroma*.65+uMotion*.10)*mask;
  if(amt<.0004) return base;
  vec2 shift=off*pixel*(amt*1.65);
  if(dot(shift,shift)<1e-10) return base;
  float r=src(p+shift).r;
  float b=src(p-shift).b;
  return vec3(mix(base.r,r,.45),base.g,mix(base.b,b,.45));
}

// ACES Filmic curve with gentle hue-preserving highlight rolloff (retains plasma filament detail!).
vec3 acesRolloff(vec3 x){
  x=max(x,vec3(0.));
  vec3 mapped=(x*(2.51*x+.03))/(x*(2.43*x+.59)+.14);
  float peak=max(x.r,max(x.g,x.b));
  return mix(mapped,vec3(1.),.14*smoothstep(3.2,10.5,peak));
}

// Ultra-fast trig-free 70mm film grain weighted toward dark/mid gradients
// to dissolve banding without fizz over bright stars or the pitch-black shadow.
float hash12(vec2 p){
  vec3 p3=fract(vec3(p.xyx)*.1031);
  p3+=dot(p3,p3.yzx+33.33);
  return fract((p3.x+p3.y)*p3.z);
}
float filmGrain(vec2 coord, float t){
  float s=floor(t*24.)*.37;
  vec2 c=coord+vec2(s*11.3,s*7.7);
  return hash12(c)+hash12(c+vec2(17.1,31.7))-1.;
}
// Smooth triangular-PDF dither eliminates 8-bit banding in deep space gradients.
float triDither(vec2 coord){
  float r1=fract(52.9829189*fract(dot(coord,vec2(.06711056,.00583715))));
  float r2=fract(52.9829189*fract(dot(coord+vec2(17.1,31.7),vec2(.06711056,.00583715))));
  return (r1+r2-1.)*.0065;
}

void main() {
  vec2 p=uv0;
  float adaptation=1.;
  if(uUltra>0.)adaptation=mix(1.,2.*texture2D(metered,vec2(.5)).r,uUltra);
  vec3 c=edgeChroma(p,radialSample(p,adaptiveSharpen(p,antialias(p))))*uExposure*adaptation;
  float lum=L(c);

  // Physically weighted multi-octave bloom: bright cores get crisp halation without washing blacks.
  vec3 broad=texture2D(b4,p).rgb*.142+texture2D(b5,p).rgb*.165;
  vec3 b3s=texture2D(b3,p).rgb;
  vec3 glow=texture2D(b0,p).rgb*.052+texture2D(b1,p).rgb*.068+
    texture2D(b2,p).rgb*.090+b3s*.112+
    broad;
  float glowLum=L(glow);
  float gate=uBloomThr<=0.001?1.:smoothstep(uBloomThr-.08,uBloomThr+.75,max(lum,glowLum*1.35));
  // Limit the broad veil in shadows, preserve short-range halation.
  glow*=uBloom*gate*adaptation*mix(1.,.58+.32*smoothstep(.005,.24,glowLum),uUltra);
  // Soft warm-champagne volumetric scattering emerging from darkness. Reuses existing
  // b3/b4/b5 bloom octaves (zero extra passes), keeps deep shadow center pitch black.
  vec3 veil=b3s*.08+broad;
  float scatter=smoothstep(.016,.21,L(veil))*(1.-smoothstep(.045,.66,lum));
  float emergeBoost=1.+.42*smoothstep(.96,1.32,adaptation);
  vec3 scatterTint=mix(vec3(1.),vec3(1.07,.92,.74),.55);
  c+=veil*scatterTint*(.16*uHalation*scatter*emergeBoost*adaptation);
  c+=glow*.145+microDiffraction(p);

  // Gentle lens vignette keeping shadows deep & neutral.
  c*=1.10-.28*dot(p-.5,p-.5);

  vec3 mapped=acesRolloff(c);
  mapped=(mapped-.5)*uContrast+.5;
  mapped=max(mapped,vec3(0.));
  float lm=L(mapped);
  mapped=mix(vec3(lm),mapped,uSat);

  // Linear-to-display encoding with gentle 70mm film grain + anti-banding dither.
  float grainMask=smoothstep(.008,.09,lm)*(1.-smoothstep(.58,.96,lm));
  float fg=filmGrain(gl_FragCoord.xy,uTime)*uGrain*(.35+.65*grainMask);
  vec3 outCol=pow(clamp(mapped,0.,1.),vec3(1./uGamma))+vec3(triDither(gl_FragCoord.xy)+fg);
  gl_FragColor=vec4(clamp(outCol,0.,1.),1.);
}
