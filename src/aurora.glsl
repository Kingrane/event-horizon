// Cirrus polar aurora fragment shader.
// Evaluated only on the projected ribbon geometry (curtains, veils, polar caps),
// never as a fullscreen pass. Colours are linear HDR; additive premultiplied
// output keeps the bodies-layer alpha untouched so stars and plasma composite
// normally through the sky pass.
uniform float uTime;
uniform float uDetail;
uniform vec3 uSunDir;
varying vec2 vUv;
varying vec4 vOval;
varying vec4 vShape;
varying vec4 vLook;
varying vec3 vFootW;
varying vec3 vRadialW;
varying vec3 vWorldPos;

// Seamless periodic noise along the closed magnetic oval. The x/y axes circle
// through the grain lattice so the curtain wraps around u = 0 / 2pi without a seam.
float ringN(float u, float radius, float z) {
  return noise3(vec3(cos(u) * radius, sin(u) * radius, z));
}
float ridge(float n) {
  return max(1.0 - abs(2.0 * n - 1.0), 0.0001);
}

vec3 auroraPalette(float h, float fiber, float bias, float violet) {
  const vec3 emerald = vec3(0.045, 0.34, 0.22);
  const vec3 teal    = vec3(0.055, 0.40, 0.42);
  const vec3 ice     = vec3(0.13, 0.40, 0.72);
  const vec3 silver  = vec3(0.58, 0.70, 0.83);
  const vec3 lilac   = vec3(0.42, 0.35, 0.72);
  // Height drives the bulk gradient; fibres and the per-layer bias push
  // individual strands between emerald-green and icy blue.
  float hb = clamp(h + 0.11 * (fiber - 0.5) + 0.13 * (bias - 0.5), 0.0, 1.32);
  vec3 col = mix(emerald, teal, smoothstep(0.06, 0.44, hb));
  col = mix(col, ice, smoothstep(0.42, 0.86, hb) * (0.66 + 0.34 * fiber));
  vec3 high = mix(silver, lilac, clamp(0.30 + 0.70 * violet, 0.0, 1.0));
  col = mix(col, high, smoothstep(0.64, 1.00, hb) * (0.42 + 0.42 * fiber));
  return col;
}

vec3 capPalette(float rho, float mott) {
  const vec3 deep = vec3(0.020, 0.15, 0.17);
  const vec3 cyan = vec3(0.050, 0.27, 0.31);
  const vec3 dusk = vec3(0.20, 0.24, 0.44);
  vec3 col = mix(deep, cyan, smoothstep(0.14, 0.88, rho + 0.14 * (mott - 0.5)));
  return mix(col, dusk, 0.30 * smoothstep(0.48, 0.98, rho));
}

void main() {
  float u = vUv.x * TAU;
  float v = vUv.y;
  float kind = vOval.w;
  float phase = vOval.z;
  float freq = vShape.z;
  float gain = vShape.w;
  float seed = vLook.x;
  float bias = vLook.y;
  float fineW = vLook.z;
  float arcFrag = vLook.w;
  float t = uTime;
  float detail = clamp(uDetail, 0.0, 1.0);

  // Aurora is driven by the dark side: nearly extinguished under full daylight,
  // faint around the terminator and bright over the night hemisphere.
  float mu = dot(normalize(vFootW), normalize(uSunDir));
  float night = 1.0 - smoothstep(-0.24, 0.32, mu);
  float dayFade = mix(0.055, 1.0, night);

  if (kind > 2.5) {
    // Subtle diffuse glow inside the oval. The cloud tops and polar vortex of
    // the planet stay readable underneath, so this is a soft haze, not a disc.
    float rho = v;
    float sec  = ringN(u - t * 0.007, 1.55, seed * 0.37 + t * 0.012);
    float sec2 = ringN(u + 1.3, 3.1, seed * 0.59 + 4.7 - t * 0.017);
    float mott = ringN(u + 0.12 * sin(rho * 4.0 + phase), 2.5, seed * 1.2 + rho * 1.4 + t * 0.022);
    float prof = smoothstep(0.03, 0.46, rho) * (1.0 - smoothstep(0.58, 1.0, rho));
    float capPatch = smoothstep(0.34, 0.74, sec * 0.60 + sec2 * 0.40 + 0.12 * (mott - 0.5));
    float I = gain * prof * (0.22 + 0.88 * capPatch) * (0.55 + 0.45 * smoothstep(0.26, 0.76, mott));
    I *= (0.35 + 0.65 * smoothstep(0.0, 0.45, detail));
    gl_FragColor = vec4(capPalette(rho, mott) * I * dayFade, 0.0);
    return;
  }

  // ---- Closed oval coordinates, warped gently so rays flow and ripple ----
  float uw = u + 0.055 * sin(u * 2.0 + phase + t * 0.061)
               + 0.022 * sin(u * 5.0 - phase * 1.3 - t * 0.094);

  // Large-scale uneven activity: some sectors blaze, others nearly vanish.
  float secA = ringN(u - t * 0.008, 1.18, seed * 0.31 + 0.07 + t * 0.0115);
  float secB = ringN(u - t * 0.011 + 1.9, 2.55, seed * 0.53 + 4.1 - t * 0.016);
  float act = secA * 0.60 + secB * 0.40;
  float sectorOn = smoothstep(0.31, 0.65, act);
  float hot = smoothstep(0.52, 0.74, act);
  float spot = smoothstep(0.58, 0.80, ringN(u - t * 0.006 + 0.7, 3.6, seed * 0.71 + 8.6 + t * 0.019));

  // Folded drapery along the oval.
  float foldN = ringN(uw, 4.7 * freq, seed * 4.1 + 12.3 + t * 0.017);
  float drape = 0.64 + 0.40 * smoothstep(0.24, 0.76, foldN);

  // Height variation: active rays throw higher pickets, quiet sectors stay low.
  float topN = ringN(uw + 0.4, 2.8, seed * 6.1 + 15.7 + t * 0.021);
  float topVar = 0.54 + 0.48 * topN + 0.34 * hot + 0.12 * (drape - 0.84);
  if (kind > 0.5 && kind < 1.5) topVar = 0.72 + 0.30 * topN;
  topVar = clamp(topVar, 0.34, 1.18);
  float hh = v / topVar;
  float lower = smoothstep(0.0, 0.17, v);
  float endFade = 1.0 - smoothstep(0.66, 1.0, v);

  // Parallel vertical fibres: three periodic octaves stretched along altitude.
  float nA = ringN(uw, 8.2 * freq, seed * 1.31 + hh * 0.52 + t * 0.033);
  float nB = ringN(uw + 0.015 * v, 17.5 * freq, seed * 2.17 + 3.7 + hh * 0.74 - t * 0.046);
  float nC = 0.5;
  if (detail > 0.42) nC = ringN(uw - 0.012 * v, 33.0 * freq, seed * 3.13 + 8.2 + hh * 0.96 + t * 0.059);
  float broad = smoothstep(0.27, 0.71, nA * 0.66 + nB * 0.34);
  float strands = pow(ridge(nB), 2.4) * 0.58 + pow(ridge(nC), 3.2) * 0.42 * smoothstep(0.42, 0.56, detail);
  float fineGate = fineW * smoothstep(0.26, 0.72, detail);
  float fineMix = mix(broad, broad * (0.13 + 1.18 * strands), fineGate);

  float I;
  if (kind < 0.5) {
    // Main curtain: bright lower border, tall striated body, soft crown.
    float baseBand = exp(-hh * hh * 20.0);
    float body = exp(-hh * 1.10) * (1.0 - smoothstep(0.44, 1.02, hh)) * endFade;
    I = (0.34 * baseBand * lower * (0.48 + 0.52 * broad) + 1.34 * body * fineMix) * 1.20;
  } else if (kind < 1.5) {
    // Diffuse low veil: soft folded haze, no flat sheets.
    float veilN = ringN(uw, 7.4 * freq, seed * 3.37 + 6.1 + hh * 0.62 + t * 0.027);
    float veilS = ringN(uw + 0.02 * v, 12.5 * freq, seed * 2.71 + 4.4 + hh * 0.80 - t * 0.031);
    float veilM = (0.40 + 0.60 * smoothstep(0.25, 0.75, veilN)) * (0.60 + 0.40 * smoothstep(0.30, 0.74, veilS));
    float body = exp(-hh * 1.45) * (1.0 - smoothstep(0.28, 1.02, hh)) * smoothstep(0.0, 0.34, v) * endFade;
    I = (0.10 * exp(-hh * hh * 14.0) * lower + 0.62 * body * veilM * (0.52 + 0.48 * broad)) * 1.04;
  } else {
    // Tall sparse crown rays above the main oval.
    float body = smoothstep(0.05, 0.44, hh) * (1.0 - smoothstep(0.70, 1.04, hh)) * smoothstep(0.02, 0.22, v) * endFade;
    float rays = mix(broad, strands * 1.18, fineGate);
    float tallness = smoothstep(0.18, 0.96, hh);
    I = 0.94 * body * (0.26 + 0.94 * rays) * (0.36 + 0.82 * tallness);
  }

  // Localized bright regions, fragments of inner arcs, and slow surges.
  float arcN = ringN(u - t * 0.009 + 2.3, 3.15, seed * 0.83 + 2.7 + t * 0.014);
  float arcMask = smoothstep(0.35, 0.70, secB * 0.55 + arcN * 0.45);
  float surge = ringN(u - t * 0.045, 6.5 * freq, seed * 0.27 + hh * 0.35 + t * 0.14);
  // Quiet sectors fade all the way out: no faint flat panes survive in the gaps.
  float presence = smoothstep(0.28, 0.62, act) * (0.64 + 0.78 * hot) * (0.80 + 0.40 * spot);
  if (kind > 0.5 && kind < 1.5) presence = smoothstep(0.34, 0.70, act * 0.80 + 0.20 * topN) * (0.52 + 0.48 * hot);
  if (kind > 1.5) presence = smoothstep(0.24, 0.62, secB * 0.55 + spot * 0.45 + 0.10 * hot) * (0.44 + 0.80 * hot + 0.48 * spot);
  presence *= mix(1.0, arcMask * arcMask, arcFrag);
  presence *= 0.84 + 0.32 * smoothstep(0.18, 0.82, surge);

  // A thin vertical sheet seen near the limb traverses more emitting gas.
  vec3 viewDir = normalize(cameraPosition - vWorldPos);
  float grazing = 1.0 - abs(dot(viewDir, normalize(vRadialW)));
  float viewGain = mix(0.90, 1.26, grazing * grazing);

  float intensity = gain * I * presence * drape * viewGain * dayFade * 0.96;
  float hcol = clamp(hh, 0.0, 1.16);
  float violet = smoothstep(0.58, 0.98, hh) * (0.28 + 0.44 * ringN(uw, 2.1, seed * 7.3 + 3.3 + t * 0.010));
  if (kind > 1.5) violet = 0.38 + 0.36 * violet;
  vec3 col = auroraPalette(hcol, clamp(fineMix + (kind > 1.5 ? 0.24 : 0.0), 0.0, 1.0), bias, violet);
  gl_FragColor = vec4(col * intensity, 0.0);
}
