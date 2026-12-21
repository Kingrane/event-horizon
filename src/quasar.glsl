// QUASAR — Active Galactic Nucleus Volumetric GLSL ES 3.00 Overhaul (Iter 2).
// High-contrast cinema lighting inspired by Event Horizon AGN references:
//   - Deep velvety charcoal-graphite cloud towers & clear dark canyons (NO tan fog!)
//   - Blazing ivory / champagne / molten-gold / amber filament rivers with crisp dark troughs
//   - Razor-sharp golden-amber backlit cloud rims (forward Mie scattering) vs cool dark interiors
//   - Wide electric white-blue / sapphire braided twin relativistic jets with true occlusion
//   - Continuous monotonic dual-phase Keplerian motion (clearly alive at 0.000 c!)
//   - Zero polar/atan wood-grain, zero temporal jitter, zero flat horizontal disc shelf

in vec2 uv0;
out vec4 fragColor;

uniform sampler2D uNoise;
uniform sampler3D uVol3D;
uniform sampler2D sky;
uniform mat3 frame;
uniform vec2 plane;
uniform vec3 eye;
uniform vec3 uAxis;
uniform float uRs, time, reduced, uQuality, uCamNear, uCamFar;

const float DISC_IN = 2.05;
const float DISC_OUT = 208.0;
const float DISC_MAX_H = 26.0;
const float TORUS_IN = 43.0;
const float TORUS_OUT = 338.0;
const float TORUS_MAX_H = 96.0;
const float JET_MAX_Y = 300.0;

mat3 makeBasis(vec3 axis) {
  vec3 up = normalize(axis);
  vec3 ref = abs(up.y) < 0.9 ? vec3(0.0, 1.0, 0.0) : vec3(1.0, 0.0, 0.0);
  vec3 right = normalize(cross(ref, up));
  vec3 fwd = cross(up, right);
  return mat3(right, up, fwd);
}

vec2 rot2(vec2 p, float a) {
  float c = cos(a), s = sin(a);
  return vec2(c * p.x - s * p.y, s * p.x + c * p.y);
}

vec4 sampleVol(vec3 p) {
  return texture(uVol3D, p);
}

// High-contrast AGN temperature palette matching Ref 1 & Ref 2:
// deep cool charcoal-graphite -> obsidian bronze -> rich copper -> vibrant amber
// -> molten gold -> champagne -> ivory -> incandescent pearl blue-white core.
vec3 qPlasmaPalette(float t, float coreBlue) {
  t = clamp(t, 0.0, 1.0);
  vec3 c = mix(vec3(0.008, 0.009, 0.013), vec3(0.055, 0.026, 0.014), smoothstep(0.0, 0.18, t));
  c = mix(c, vec3(0.24,  0.095, 0.028), smoothstep(0.16, 0.36, t));
  c = mix(c, vec3(0.62,  0.26,  0.062), smoothstep(0.34, 0.56, t));
  c = mix(c, vec3(1.02,  0.58,  0.16),  smoothstep(0.54, 0.74, t));
  c = mix(c, vec3(1.12,  0.84,  0.42),  smoothstep(0.72, 0.88, t));
  c = mix(c, vec3(1.18,  1.00,  0.74),  smoothstep(0.86, 0.96, t));
  c = mix(c, vec3(1.28,  1.22,  1.15),  smoothstep(0.95, 1.00, t));
  return mix(c, vec3(0.82, 0.94, 1.32), coreBlue * smoothstep(0.56, 1.0, t));
}

vec2 hitSphere(vec3 ro, vec3 rd, float radius) {
  float b = dot(ro, rd);
  float c = dot(ro, ro) - radius * radius;
  float h = b * b - c;
  if (h < 0.0) return vec2(-1.0);
  float s = sqrt(h);
  return vec2(-b - s, -b + s);
}

vec2 hitSlab(float oy, float dy, float halfH) {
  if (abs(dy) < 1e-5) {
    return abs(oy) <= halfH ? vec2(0.0, 720.0) : vec2(-1.0);
  }
  float inv = 1.0 / dy;
  float t1 = (-halfH - oy) * inv;
  float t2 = ( halfH - oy) * inv;
  return vec2(max(0.0, min(t1, t2)), max(t1, t2));
}

vec2 hitSingleCone(vec3 ro, vec3 rd, float jetSign, float base, float slope, float yMin, float yMax) {
  float dy = rd.y * jetSign;
  float oy = ro.y * jetSign;
  float tLo = 0.0, tHi = 720.0;
  if (abs(dy) < 1e-5) {
    if (oy < yMin || oy > yMax) return vec2(-1.0);
  } else {
    float a = (yMin - oy) / dy;
    float b = (yMax - oy) / dy;
    tLo = max(0.0, min(a, b));
    tHi = min(720.0, max(a, b));
  }
  if (tHi <= tLo) return vec2(-1.0);

  float c0 = base + slope * oy;
  float dk = slope * dy;
  float A = dot(rd.xz, rd.xz) - dk * dk;
  float B = 2.0 * (dot(ro.xz, rd.xz) - c0 * dk);
  float C = dot(ro.xz, ro.xz) - c0 * c0;

  if (abs(A) < 1e-5) {
    if (abs(B) < 1e-5) return C <= 0.0 ? vec2(tLo, tHi) : vec2(-1.0);
    float tRoot = -C / B;
    if (B > 0.0) tHi = min(tHi, tRoot);
    else tLo = max(tLo, tRoot);
    return tHi > tLo ? vec2(tLo, tHi) : vec2(-1.0);
  }
  float disc = B * B - 4.0 * A * C;
  if (A > 0.0) {
    if (disc < 0.0) return vec2(-1.0);
    float s = sqrt(disc);
    float i0 = max(tLo, (-B - s) / (2.0 * A));
    float i1 = min(tHi, (-B + s) / (2.0 * A));
    return i1 > i0 ? vec2(i0, i1) : vec2(-1.0);
  } else {
    if (disc < 0.0) return vec2(tLo, tHi);
    float s = sqrt(disc);
    float r1 = (-B + s) / (2.0 * A);
    float r2 = (-B - s) / (2.0 * A);
    if (r1 > tLo) return vec2(tLo, min(tHi, r1));
    if (r2 < tHi) return vec2(max(tLo, r2), tHi);
    return vec2(-1.0);
  }
}

vec3 sampleSky(vec3 worldDir, float dim) {
  float u = atan(worldDir.z, worldDir.x) / TAU + 0.5;
  float v = asin(clamp(worldDir.y, -1.0, 1.0)) / PI + 0.5;
  return texture(sky, vec2(u, v)).rgb * dim;
}

// Smoothly asymptotic flared profile — ZERO flat horizontal min() kink!
float discBaseH(float r) {
  return 0.36 + 13.5 * (r / (r + 135.0));
}

// Dual-phase monotonically advected 3D Cartesian spiral coordinates.
// Guarantees continuous visible differential Keplerian motion even at 0.000 c!
vec4 sampleDiscFlow(vec3 p, float r, float logR, float tAnim, float scale, float speedMul, float spiralTwist) {
  float omega = speedMul * (0.24 + 1.85 / (1.0 + 0.085 * r));
  float spiral = -spiralTwist * logR;
  float cycle = 14.0;
  float ph0 = fract(tAnim / cycle);
  float ph1 = fract(tAnim / cycle + 0.5);
  // Crisp short crossfade keeps dual-phase textures sharp instead of double-vision blurred!
  float w = clamp((abs(ph0 * 2.0 - 1.0) - 0.18) / 0.64, 0.0, 1.0);
  float bw = w * w * (3.0 - 2.0 * w);

  float a0 = spiral + omega * (ph0 - 0.5) * cycle;
  float a1 = spiral + omega * (ph1 - 0.5) * cycle;
  vec3 q0 = vec3(rot2(p.xz, a0), p.y).xzy * scale;
  vec3 q1 = vec3(rot2(p.xz, a1), p.y).xzy * scale + vec3(0.41, 0.23, 0.57);
  return mix(sampleVol(q0), sampleVol(q1), bw);
}

void evalVolume(vec3 pos, float r, float camDist, float tAnim, vec3 ro, out float dens, out vec3 emit, out float clumpOut) {
  dens = 0.0; emit = vec3(0.0); clumpOut = 0.0;
  if (r < DISC_IN || r > DISC_OUT) return;
  float ay = abs(pos.y);
  float baseH = discBaseH(r);
  if (ay > baseH * 2.3 && (r < 5.0 || r > 155.0)) return;

  float logR = log(max(1.05, r));
  float ySide = pos.y >= 0.0 ? 1.0 : -1.0;

  // Macro swirling cloud banks + spiral rivers in 3D Cartesian space (ZERO atan seams!).
  vec4 vMacro = sampleDiscFlow(vec3(pos.x, pos.y * 1.4, pos.z), r, logR, tAnim, 0.015, 0.44, 2.35);
  vec3 warp = (vMacro.rgb - 0.5) * 16.0;
  vec4 vMid = sampleDiscFlow(pos + warp * 0.52, r, logR, tAnim * 1.25, 0.038, 0.56, 2.95);

  vec2 unitXZ = pos.xz / max(1e-3, r);
  float spinWave = 0.26 * tAnim / (1.0 + 0.04 * r) - 4.2 * logR;
  vec2 swXZ = rot2(unitXZ, spinWave);
  float armWave = 0.5 + 0.5 * (swXZ.x * swXZ.x - swXZ.y * swXZ.y);
  // Strong contrast between glowing spiral rivers & dark velvety inter-arm bays!
  float arms = smoothstep(0.18, 0.88, armWave * 0.58 + vMacro.r * 0.42);
  // Break ring tracks organically with 3D turbulence & height so equatorial flight
  // shows billowing volumetric clouds instead of hard concentric cylinders or planks!
  float ringPhase = fract(logR * 3.4 + (vMacro.r - 0.5) * 1.15 + (vMid.b - 0.5) * 0.65 + pos.y * 0.045 * (vMacro.b - 0.5));
  float ringTrack = smoothstep(0.18, 0.92, 1.0 - abs(ringPhase * 2.0 - 1.0));
  ringTrack = ringTrack * ringTrack;

  // Organic height billows: peaks bulge upward/downward smoothly — ZERO flat shelf!
  float waveH = (vMacro.r - 0.48) * baseH * 1.35 + (vMid.b - 0.5) * baseH * 0.72;
  float hEnv = baseH * (0.48 + 1.42 * vMacro.r * vMacro.r + 0.55 * vMid.b);
  float yRel = pos.y - waveH * 0.52;
  float yNorm = abs(yRel) / max(0.45, hEnv);
  float ceiling = 1.0 - smoothstep(DISC_MAX_H * 0.34, DISC_MAX_H * 0.96, ay);
  ringTrack *= exp(-yNorm * yNorm * 2.2);

  // Delicate rising plasma winds & dust arches curling off BOTH faces of the disc!
  float plumeFadeIn = smoothstep(hEnv * 0.25, hEnv * 0.85, ay);
  float plumeEnv = smoothstep(5.0, 15.0, r) * (1.0 - smoothstep(82.0, 155.0, r)) * ceiling * plumeFadeIn;
  float plumeBody = 0.0;
  if (plumeEnv > 0.008) {
    vec3 pWind = vec3(pos.x, pos.y - ySide * mod(tAnim * 4.5, 40.0), pos.z) * 0.025;
    vec4 vP = sampleVol(pWind + vec3(vMacro.b * 0.25, 0.0, vMid.r * 0.25));
    float tuft = smoothstep(0.42, 0.84, vP.r * 0.55 + vP.g * 0.45);
    float riseFade = exp(-max(0.0, ay - hEnv * 0.35) / max(3.2, 0.14 * r));
    plumeBody = plumeEnv * tuft * riseFade * (0.35 + 0.65 * arms) * 0.62;
  }

  float mainVert = exp(-yNorm * yNorm * 1.75) * (1.0 - smoothstep(0.95, 1.70, yNorm));
  if (mainVert < 0.008 && plumeBody < 0.008) return;

  // Smooth distance-adaptive micro-detail: zero grazing stippling far away, crisp close up!
  float closeFade = 1.0 - smoothstep(20.0, 96.0, camDist);
  float fineGrit = vMid.a;
  float fineRidge = vMid.g;
  if (closeFade > 0.03) {
    vec4 vFine = sampleDiscFlow(pos + (vMid.rgb - 0.5) * 5.0, r, logR, tAnim * 1.4, 0.092, 0.60, 3.0);
    fineGrit = mix(vMid.a, vFine.a, closeFade);
    fineRidge = mix(vMid.g, max(vMid.g, vFine.g * 0.90 + vFine.a * 0.25), closeFade);
  }

  // Sharp incandescent plasma veins separated by dark cool troughs (no stipple aliasing!).
  float fMacro = vMacro.g * vMacro.g;
  float fMid = fineRidge * fineRidge;
  float fCrisp = smoothstep(0.56, 0.94, fineGrit * 0.58 + fineRidge * 0.52);
  float rivers = clamp(fMacro * 0.38 + fMid * 0.64 + fCrisp * 0.36 * closeFade + ringTrack * 0.46, 0.0, 1.40);

  // Heavy dark graphite-espresso dust lanes carving dramatic contrast across the disc (Ref 1)!
  float cval = vMacro.r * 0.55 + vMid.r * 0.45 - 0.24 * arms - 0.18 * ringTrack;
  float clump = clamp(smoothstep(0.28, 0.62, cval) * smoothstep(6.0, 26.0, r) * (0.45 + 0.55 * smoothstep(-0.3, 0.8, yRel)), 0.0, 0.95);

  float inner = smoothstep(DISC_IN, DISC_IN + 1.0, r);
  float outer = 1.0 - smoothstep(76.0, DISC_OUT, r + (vMacro.r - 0.5) * 58.0 + (vMid.r - 0.5) * 28.0);
  float env = inner * outer * ceiling;

  float bodyTex = smoothstep(0.10, 0.88, vMacro.r * 0.50 + vMid.r * 0.36 + vMid.b * 0.20);
  float mainDens = env * mainVert * (0.14 + 0.86 * bodyTex);
  dens = mainDens + env * plumeBody * 0.70;
  clumpOut = clump;

  // Relativistic Doppler beaming.
  vec3 tanVel = vec3(-unitXZ.y, 0.0, unitXZ.x);
  float vel = dot(tanVel, normalize(ro - pos + vec3(1e-6)));
  float dBase = clamp(1.0 + vel * 0.36 * inversesqrt(max(2.0, r * 0.55)), 0.68, 1.40);
  float dop = dBase * dBase;

  // Controlled HDR energy gradient: blazing ivory core, crisp gold/amber rivers, DARK troughs!
  float rRatio = 4.4 / max(2.2, r);
  float rNorm = sqrt(clamp(rRatio, 0.0, 1.0));
  float coreBlue = 1.0 - smoothstep(2.6, 17.0, r);
  float heat = (0.075 + 2.85 * rRatio * sqrt(rRatio) + 0.36 * exp(-r * 0.022)) * dop;
  float temp = clamp(rNorm * 1.15 + 0.56 * rivers + 0.16 * arms - 0.62 * clump - 0.18, 0.0, 1.0);

  // High dynamic contrast: bright ridges pop dramatically out of velvety dark graphite dust.
  float ridgeGlow = 0.22 + 2.65 * rivers * rivers;
  float emission = min(ridgeGlow, 5.2) * (0.18 + 0.82 * (1.0 - clump * 0.90)) * (0.42 + 0.58 * arms);
  float corona = exp(-max(0.0, r - DISC_IN) * 0.16) * (0.68 + 0.32 * vMid.b);

  vec3 paint = qPlasmaPalette(temp, coreBlue);
  vec3 rad = paint * heat * emission * 1.38
           + mix(vec3(1.12, 0.96, 0.76), vec3(0.84, 0.96, 1.40), coreBlue) * corona * 1.25;

  // Deep velvety cool-graphite shadow inside dense dust clumps (NOT tan mud!).
  vec3 dustShadow = mix(vec3(0.008, 0.009, 0.013), vec3(0.032, 0.018, 0.011), exp(-r * 0.022));
  rad = mix(rad, paint * 0.06 * heat + dustShadow, clump * 0.86);

  // Blazing golden-amber rim sparks kissing the borders of dark cloud banks (Ref 1!).
  float rDiff = (cval - 0.30) * 16.0;
  float rim = exp(-rDiff * rDiff) * env * smoothstep(0.32, 0.78, vMid.g + 0.25 * vMacro.b);
  rad += vec3(1.25, 0.62, 0.16) * rim * (0.35 + 0.65 * arms) * 0.82 * exp(-r * 0.005);

  // Rising plasma wisps: warm golden-bronze backlit below, sapphire-cyan kiss near polar jets.
  float jetProx = exp(-r * 0.045) * smoothstep(2.0, 11.0, ay);
  vec3 plumeCol = mix(vec3(0.08, 0.05, 0.04), vec3(0.95, 0.62, 0.24), smoothstep(0.35, 0.85, vMid.g) * (0.4 + 0.6 * exp(-r * 0.025)));
  plumeCol = mix(plumeCol, vec3(0.34, 0.66, 1.15) * 0.95, clamp(jetProx * 0.82, 0.0, 0.75));
  rad = mix(rad, plumeCol, clamp(plumeBody * 1.25 / max(0.08, dens), 0.0, 0.68));

  emit = rad / (1.0 + 0.12 * max(rad.r, max(rad.g, rad.b)));
}

// Single inward density tap lights inner-facing ridges of billowing 3D clouds!
float coreLight(vec3 p, float r, float tAnim, float baseD) {
  float ri = max(DISC_IN, r - clamp(r * 0.09, 0.6, 8.5));
  vec3 pIn = vec3(p.xz * (ri / max(1e-3, r)), p.y).xzy;
  vec4 vIn = sampleVol(pIn * 0.015 + vec3(0.0, 0.0, -mod(tAnim * 0.01, 1.0)));
  float hEnv = discBaseH(ri) * (0.42 + 1.28 * vIn.r * vIn.r);
  float yN = abs(p.y) / max(0.35, hEnv);
  float dIn = exp(-yN * yN * 2.15) * (0.14 + 0.86 * vIn.r);
  return clamp(0.32 + (baseD - dIn * 0.85) * 2.35, 0.14, 2.35);
}

// Wide, majestic, flaring turbulent relativistic jets (Ref 1!).
float jetRadius(float ay, float tAnim, float jetSign) {
  float base = 1.55 + 0.155 * ay + 0.00135 * ay * ay;
  float pinch = 1.0 + 0.11 * sin(ay * 0.066 - tAnim * 1.65 + jetSign * 1.1)
                    + 0.06 * sin(ay * 0.15 - tAnim * 2.9);
  return base * pinch;
}

vec2 jetCenter(float ay, float tAnim, float jetSign) {
  float sway = smoothstep(10.0, 125.0, ay) * 3.4;
  return vec2(
    sin(ay * 0.036 - tAnim * 0.52 + jetSign) * sway,
    cos(ay * 0.031 - tAnim * 0.46 + jetSign * 1.7) * sway * 0.82
  );
}

vec4 evalJet(vec3 p, float ay, float tAnim, float jetSign) {
  if (ay < 1.2 || ay > JET_MAX_Y) return vec4(0.0);
  vec2 off = p.xz - jetCenter(ay, tAnim, jetSign);
  float r = length(off);
  float jR = jetRadius(ay, tAnim, jetSign);
  if (r > jR * 1.80) return vec4(0.0);

  float rn = r / jR;
  float flowFast = mod(tAnim * 0.38, 1.0);
  float flowSlow = mod(tAnim * 0.18, 1.0);
  float helix = ay * 0.058 * jetSign - tAnim * 0.54;
  vec2 hOff = rot2(off / max(1.0, jR * 0.85), helix);

  vec3 qA = vec3(hOff * 0.44, ay * 0.011 - flowSlow * 2.0);
  vec3 qB = vec3(rot2(hOff, -helix * 0.65) * 0.92, ay * 0.025 - flowFast * 3.0);
  vec4 vA = sampleVol(qA);
  vec4 vB = sampleVol(qB + (vA.rgb - 0.5) * 0.32);

  float edgeWarp = (vA.r - 0.5) * 0.78 + (vB.b - 0.5) * 0.52 + (vB.a - 0.5) * 0.28;
  float rWarped = max(0.0, rn + edgeWarp * (0.45 + 0.38 * smoothstep(10.0, 110.0, ay)));

  // Bright axial plasma spine + braided helical sapphire magnetic streams + wide turbulent sheath!
  float spineW = mix(0.16, 0.28, smoothstep(6.0, 140.0, ay));
  float spine = exp(-(rn * rn) / (spineW * spineW)) * (0.58 + 1.05 * vB.g * (0.52 + 0.48 * vA.a));
  float fil = clamp(vA.g * 0.46 + vB.g * 0.54 + vB.a * 0.30, 0.0, 1.0);
  fil = fil * fil;
  float sheath = exp(-rWarped * rWarped * 1.65) * (0.22 + 0.78 * smoothstep(0.24, 0.84, vA.r * 0.55 + vB.r * 0.45));
  float outerMist = exp(-rWarped * rWarped * 0.72) * (0.14 + 0.68 * vA.b) * (1.0 - smoothstep(0.75, 1.78, rn));

  float kPhase = fract(ay * 0.021 - tAnim * 0.24 + vA.r * 0.22);
  float knot = max(0.0, 1.0 - abs(kPhase - 0.5) * 3.1);
  knot = knot * knot * exp(-rn * rn * 1.9) * (0.55 + 0.45 * vB.r);

  // A pair of opposed filaments twists around the spine. A moving knot
  // compresses the sheath, increasing its brightness as the radius narrows.
  vec2 braidPos=rot2(off/jR,helix+vA.r*.62);
  float separation=.43+.075*(vB.r-.5)-.14*knot;
  vec2 strand=vec2(abs(braidPos.x)-separation,braidPos.y);
  float braid=exp(-dot(strand,strand)*42.)*(.46+.85*fil);
  float shock=exp(-abs(rWarped-.72+.27*knot)*10.)*knot;
  float baseFade = smoothstep(1.2, 4.0, ay);
  float distFade = 1.0 - smoothstep(160.0, JET_MAX_Y, ay);
  float basePower = 0.94 + 1.65 * exp(-ay * 0.085);
  float env = baseFade * distFade;
  // Expansion dilutes the diffuse gas. Keep narrow shocks and the
  // co-moving magnetic strands luminous against the transparent sheath.
  float dilution = 2.8 / (2.8 + jR);
  float channel = smoothstep(.34, .78, fil);
  float diffuse = mix(.24, 1., dilution) * (.4 + .6 * channel);

  vec3 cMist     = vec3(0.025, 0.080, 0.24);
  vec3 cSapphire = vec3(0.085, 0.32,  0.86);
  vec3 cCyan     = vec3(0.32,  0.72,  1.18);
  vec3 cCore     = vec3(1.18,  1.24,  1.52);

  vec3 col = cMist * outerMist * 1.55 * diffuse;
  col += mix(cSapphire, cCyan, fil) * sheath * diffuse * (0.68 + fil * 2.55);
  col += mix(cCyan, cCore, clamp(spine * 0.88 + knot * 0.55, 0.0, 1.0)) * (spine * (0.48 + 1.32 * dilution) + knot * 0.78);
  col += vec3(1.12, 0.76, 0.38) * exp(-ay * 0.11) * (sheath * 0.55 + outerMist * 0.38);

  col+=mix(cSapphire,cCore,knot)*braid*1.52+cCyan*shock*1.9;
  float atten = 1.0 / (1.0 + ay * 0.0072);
  float alpha = env * (dilution * (outerMist * 0.14 + sheath * (0.18 + 0.30 * fil) + spine * 0.26) + braid*.095 + shock*.12) * (0.60 + 0.40 * atten);
  return vec4(col * (env * basePower * atten), alpha);
}

void marchJetCone(vec3 ro, vec3 rd, float jetSign, float tMaxClip, float tAnim, int steps, inout vec3 acc, inout float trans) {
  if (trans < 0.025) return;
  vec2 hit = hitSingleCone(ro, rd, jetSign, 8.2, 0.60, 1.2, JET_MAX_Y);
  if (hit.y < 0.0) return;
  float t0 = hit.x;
  float t1 = min(hit.y, tMaxClip);
  if (t1 <= t0) return;

  float dt = (t1 - t0) / float(steps);
  float t = t0 + dt * 0.5;
  for (int i = 0; i < 24; i++) {
    if (i >= steps || trans < 0.025) break;
    vec3 p = ro + rd * t;
    float ay = abs(p.y);
    float jR = jetRadius(ay, tAnim, jetSign);
    vec2 off = p.xz - jetCenter(ay, tAnim, jetSign);
    if (dot(off, off) < jR * jR * 3.24) {
      vec4 s = evalJet(p, ay, tAnim, jetSign);
      if (s.a > 0.0005) {
        // Looking down the flow, the launch region
        // fills many samples. Limit axial optical depth near the base.
        float axial = smoothstep(.62, .98, -rd.y * jetSign);
        float opt = dt * .36 * mix(1., .16 + .84 * smoothstep(5., 35., ay), axial);
        float a = 1.0 - exp(-s.a * opt);
        acc += s.rgb * (trans * a * 1.05);
        trans *= 1.0 - a;
      }
    }
    t += dt;
  }
}

void marchDisc3D(vec3 ro, vec3 rd, float maxRayT, float tAnim, int steps, inout vec3 acc, inout float trans) {
  if (trans < 0.025) return;
  vec2 slab = hitSlab(ro.y, rd.y, DISC_MAX_H);
  vec2 dSph = hitSphere(ro, rd, DISC_OUT + 8.0);
  if (slab.y <= 0.0 || dSph.y <= 0.0) return;
  float t0 = max(slab.x, dSph.x);
  float t1 = min(min(slab.y, dSph.y), maxRayT);
  if (t1 <= t0) return;

  float span = t1 - t0;
  float invS = 1.0 / float(steps);
  // Gentle quadratic near-camera clustering eliminates thick first-slice walls when inside the disc!
  for (int i = 0; i < 28; i++) {
    if (i >= steps || trans < 0.025) break;
    float u0 = float(i) * invS;
    float u1 = float(i + 1) * invS;
    float um = (u0 + u1) * 0.5;
    float w0 = u0 * 0.52 + u0 * u0 * 0.48;
    float w1 = u1 * 0.52 + u1 * u1 * 0.48;
    float wm = um * 0.52 + um * um * 0.48;
    float t = t0 + span * wm;
    float dt = span * (w1 - w0);
    vec3 p = ro + rd * t;
    float r = length(p.xz);
    if (r > DISC_IN && r < DISC_OUT) {
      float dens, clump; vec3 emit;
      evalVolume(p, r, t, tAnim, ro, dens, emit, clump);
      if (dens > 0.008) {
        float light = coreLight(p, r, tAnim, dens);
        float sigma = mix(0.18, 0.055, smoothstep(8.0, 145.0, r));
        float camFade=smoothstep(.45,8.,t);
        float a = (1.0 - exp(-dens * dt * sigma)) * camFade;
        acc += emit * light * (trans * a);
        trans *= 1.0 - a * 0.84;
      }
    }
  }
}

// TRUE 3D Volumetric Dust Torus — Ref 2 cavernous DARK graphite cumulus walls
// carved by HUGE OPEN BLACK CANYONS with blazing razor-thin GOLDEN backlit rims!
void marchTorus3D(vec3 ro, vec3 rd, float t0, float t1, float tAnim, int steps, inout vec3 acc, inout float trans) {
  if (t1 <= t0 || trans < 0.025) return;
  float drift = tAnim*.004;
  float span=t1-t0;
  float dt=span/float(steps);
  float t=t0+.5*dt;
  for (int i = 0; i < 22; i++) {
    if (i >= steps || trans < 0.025) break;
    vec3 p = ro + rd * t;
    float r = length(p.xz);
    if (r > TORUS_IN && r < TORUS_OUT) {
      float uR = (r - TORUS_IN) / (TORUS_OUT - TORUS_IN);
      float hMax = mix(42., TORUS_MAX_H, smoothstep(0.,.44,uR));
      float yNorm = abs(p.y) / max(8.0, hMax);
      if (yNorm < 1.12) {
        // Gentle orbital rotation in 3D Cartesian space (ZERO wood-grain!).
        vec3 pOrb = vec3(rot2(p.xz, -tAnim * 0.008), p.y).xzy;
        vec4 vBig = sampleVol(pOrb * 0.0088 + vec3(drift, 0.0, -drift * 0.45));
        // Carve HUGE open black canyons & flying corridors between dense dark cumulus towers!
        float lobe = smoothstep(0.32, 0.72, vBig.r);
        float shape = smoothstep(0.0, 0.18, uR) * (1.0 - smoothstep(0.70, 1.0, uR))
                    * (1.0 - smoothstep(0.18 + 0.72 * vBig.r, 1.08, yNorm));
        // Dust rises from the inner rim, spreading outwards above and below the disc.
        float h=abs(p.y);
        float windRadius=54.+h*.89+13.*(vBig.b-.5);
        float wall=1.-smoothstep(3.,28.,abs(r-windRadius));
        float wind=wall*smoothstep(0.,.06,uR)*(1.-smoothstep(.62,1.05,yNorm));
        vec3 advect=vec3(0.,-sign(p.y)*tAnim*.009,0.);
        float curl=sampleVol(pOrb*.018+advect+vBig.rgb*.18).r;
        // Break up the inner wall into banks separated by lower-density channels.
        float bank=smoothstep(.27,.69,.58*curl+.42*vBig.r);
        float baseCloud=max(shape*lobe*(.53+.67*bank),wind*bank);
        if (baseCloud > 0.015) {
          float closeFade = 1.0 - smoothstep(42.0, 210.0, t);
          vec3 pDet = pOrb * 0.025 + (vBig.rgb - 0.5) * 0.24;
          vec4 vDet = sampleVol(pDet);
          // Second crisp eroding detail layer reveals tendrils & pores inside canyons!
          float dens = max(0.0, baseCloud * (0.48 + 0.78 * vDet.r) - (1.0 - vDet.r) * 0.34);
          if (dens > 0.020) {
            // 1 fast core-shadowing tap determines dark interior vs blazing sunlit edge!
            float invP = inversesqrt(max(1.0, dot(p, p)));
            vec3 toCore = -p * invP;
            vec3 sPos = p + toCore * 14.0;
            vec3 sOrb = vec3(rot2(sPos.xz, -tAnim * 0.008), sPos.y).xzy;
            float dCore = sampleVol(sOrb * 0.0088 + vec3(drift, 0.0, -drift * 0.45)).r;
            // Tight exponential self-shadow keeps 85%+ of cloud interiors DEEP VELVETY GRAPHITE (Ref 2)!
            float sunVis=exp(-max(0.,dCore-.22)*5.6)*(.25+.75*exp(-uR*2.));
            float litFace=smoothstep(.015,.26,vBig.r-dCore+.12*(vDet.g-.5));
            sunVis+=litFace*(.13+.34*wind)*exp(-dens*.85);

            // Razor-sharp golden-amber backlit rims ONLY on the thin outer edges facing the core!
            float fwd = max(0.0, dot(rd, toCore));
            float mie = 0.025 + 2.6 * fwd * fwd * fwd * fwd;
            float edge = smoothstep(0.02, 0.10, dens) * (1.0 - smoothstep(0.08, 0.24, dens));
            float lace = vDet.g * vDet.g * vDet.g * (0.45 + 0.55 * closeFade);

            // Deep dark charcoal-espresso interior (NEVER beige fog!).
            vec3 bodyCol = mix(vec3(0.002, 0.003, 0.006), vec3(0.012, 0.007, 0.006), vDet.b * 0.45);
            vec3 rimCol = vec3(1.04, 0.59, 0.29) * sunVis * mie * (edge * 1.75 + lace * 2.4);
            // Delicate icy sapphire-blue scatter on tall upper faces illuminated by the polar jets!
            float jetFace = smoothstep(0.30, 0.94, yNorm) * exp(-uR * 2.3);
            vec3 jetKiss = vec3(.16,.27,.44) * jetFace * (.13+.87*vDet.g) * (.36+litFace*.94);

            float sigma = mix(0.062, 0.088, closeFade);
            float camFadeT=smoothstep(.35,6.,t)*(1.-.38*wind);
            float a = (1.0 - exp(-dens * dt * sigma)) * camFadeT;
            acc += (bodyCol + rimCol + jetKiss) * (trans * a);
            trans *= 1.0 - a * 0.96;
          }
        }
      }
    }
    t += dt;
  }
}

void main() {
  vec2 screen = 2.0 * uv0 - 1.0;
  vec2 uv = screen * plane;
  vec3 worldRay = normalize(frame * vec3(uv, -1.0));
  vec3 camFwd = normalize(frame * vec3(0.0, 0.0, -1.0));

  mat3 basis = makeBasis(uAxis);
  mat3 invBasis = transpose(basis);
  vec3 ro = invBasis * eye;
  vec3 rd = normalize(invBasis * worldRay);

  float tAnim = time * (reduced > 0.5 ? 0.18 : 1.05);
  int qDisc = uQuality > 4.5 ? 24 : uQuality > 3.2 ? 18 : 14;
  int qJet  = uQuality > 4.5 ? 16 : uQuality > 3.2 ? 12 : 10;
  int qTorN = uQuality > 4.5 ? 16 : uQuality > 3.2 ? 12 : 9;
  int qTorF = uQuality > 4.5 ? 12 : uQuality > 3.2 ? 10 : 8;

  vec3 L = cross(ro, rd);
  // An outward ray has its closest point at the camera. Its impact
  // parameter on the infinite line would mirror the nucleus behind us.
  float approach = dot(-ro, rd);
  float b = length(L);
  float facing = smoothstep(0.0, 0.32 * length(ro), approach);
  float crit = 2.598076 * uRs;
  bool hitBH = false;
  float tBH = 1e6;
  vec3 skyRay = worldRay;
  vec3 lensedArc = vec3(0.0);
  float lensedAlpha = 0.0;
  float photonRing = 0.0;

  float lensBlend = facing * (1.0 - smoothstep(10.0 * uRs, 19.0 * uRs, b));
  if (lensBlend > 0.0) {
    vec3 p = ro, d = rd;
    float h2 = dot(L, L);
    float prevY = p.y, totalT = 0.0;
    float startR = length(p);
    vec2 coreSph = hitSphere(ro, rd, min(startR - 0.1, 25.0 * uRs));
    if (startR > 25.0 * uRs && coreSph.x > 0.0) {
      totalT = coreSph.x; p = ro + rd * totalT; prevY = p.y;
    }
    int gSteps = uQuality > 4.5 ? 38 : 32;
    for (int i = 0; i < 38; i++) {
      if (i >= gSteps) break;
      float r = length(p);
      if (r <= uRs * 1.02) { hitBH = true; tBH = totalT; break; }
      if (r > 27.0 * uRs && dot(p, d) > 0.0) break;
      float dt = clamp((r - uRs * 0.78) * 0.30, 0.07 * uRs, 2.2 * uRs);
      float r2 = r * r;
      vec3 acc = -1.5 * uRs * h2 * p / max(1e-5, r2 * r2 * r);
      vec3 pMid = p + d * (dt * 0.5), dMid = d + acc * (dt * 0.5);
      float rM = length(pMid);
      float rM2 = rM * rM;
      vec3 accM = -1.5 * uRs * h2 * pMid / max(1e-5, rM2 * rM2 * rM);
      vec3 nextP = p + dMid * dt, nextD = d + accM * dt;
      float nextY = nextP.y;
      if (prevY * nextY <= 0.0 && totalT > 2.0) {
        float k = abs(prevY) / max(1e-4, abs(prevY - nextY));
        vec3 cp = mix(p, nextP, k);
        float cr = length(cp.xz);
        if (cr > DISC_IN && cr < 24.0) {
          float farWeight = smoothstep(-2.0, 2.5, dot(cp - ro, rd) - dot(-ro, rd));
          float archMask = farWeight * smoothstep(crit * 0.96, crit * 1.24, b) * lensBlend * (1.0 - smoothstep(10.0, 24.0, cr));
          if (archMask > 0.005) {
            float ld, lc; vec3 le;
            evalVolume(cp, cr, totalT, tAnim, ro, ld, le, lc);
            float la = clamp(ld * archMask, 0.0, 1.0) * (1.0 - lensedAlpha);
            lensedArc += le * la * 1.35;
            lensedAlpha = clamp(lensedAlpha + la, 0.0, 1.0);
          }
        }
      }
      p = nextP; d = nextD; prevY = nextY; totalT += dt;
    }
    skyRay = normalize(mix(worldRay, basis * normalize(d), facing));
    float gap = abs(b - crit);
    float ringSharp = exp(-gap / (0.048 * uRs)) * 3.15 + exp(-gap / (0.20 * uRs)) * 0.58;
    float outerCorona = exp(-max(0.0, b - crit) / (2.8 * uRs)) * (hitBH ? 0.0 : 0.68);
    photonRing = (ringSharp * (hitBH ? 0.22 : 1.0) + outerCorona) * lensBlend;
  } else if (facing > 0.0) {
    float defl = -2.0 * uRs * facing / max(b, 0.1);
    vec3 perp = normalize(cross(L, rd));
    skyRay = basis * normalize(rd + perp * defl);
  }

  float tCore = max(0.0, dot(-ro, rd));
  float maxRayT = hitBH ? tBH : 720.0;

  vec2 torusBounds = hitSlab(ro.y, rd.y, TORUS_MAX_H * 1.15);
  vec2 tSph = hitSphere(ro, rd, TORUS_OUT + 10.0);
  if (torusBounds.y > 0.0 && tSph.y > 0.0) {
    torusBounds = vec2(max(torusBounds.x, tSph.x), min(torusBounds.y, tSph.y));
    if (torusBounds.y <= torusBounds.x) torusBounds = vec2(-1.0);
  } else {
    torusBounds = vec2(-1.0);
  }

  float nearSign = ro.y >= 0.0 ? 1.0 : -1.0;
  float farSign = -nearSign;

  float coreGlare = facing * exp(-b * 0.028);
  vec3 bg = sampleSky(skyRay, mix(0.95, 0.16, coreGlare));
  float band = exp(-abs(rd.y) * 8.0);
  bg += vec3(0.012, 0.011, 0.016) * band * 0.30;

  vec3 col = vec3(0.0);
  float trans = 1.0;

  // 1. FOREGROUND 3D Volumetric Dust Torus (starts at 0.0 when inside the torus!)
  float tSplit = min(tCore, maxRayT);
  if (torusBounds.y > 0.0 && torusBounds.x < tSplit) {
    float tf1 = min(torusBounds.y, tSplit);
    marchTorus3D(ro, rd, torusBounds.x, tf1, tAnim, qTorN, col, trans);
  }


  // 2. Near relativistic jet (occluded cleanly by any dense foreground torus cloud!)
  marchJetCone(ro, rd, nearSign, maxRayT, tAnim, qJet, col, trans);

  // The shadow cannot erase light emitted between the camera and the core.
  vec3 foreground=col;

  // 3. Blazing 3D accretion ocean & vertical branching plumes.
  marchDisc3D(ro, rd, maxRayT, tAnim, qDisc, col, trans);

  // 4. Photon ring, black hole shadow & lensed far-side arch.
  if (b < 19.0 * uRs) {
    vec3 ringCol = mix(vec3(0.86, 0.96, 1.35), vec3(1.10, 0.94, 0.72), clamp((b - crit) * 0.42, 0.0, 1.0));
    col += ringCol * photonRing * (hitBH ? max(trans, 0.04) : trans) * 1.12;
  }
  if (hitBH) {
    col = mix(foreground,col,0.025+0.975*smoothstep(crit*.65,crit*.98,b));
    trans = 0.0;
  } else if (lensedAlpha > 0.0) {
    col += lensedArc * trans;
    trans *= 1.0 - lensedAlpha * 0.85;
  }

  // 5. Far relativistic jet (TRUE optical occlusion — no cheating floorT!).
  if (!hitBH) {
    marchJetCone(ro, rd, farSign, maxRayT, tAnim, qJet, col, trans);
  }

  // 6. BACKGROUND 3D Volumetric Dust Torus behind the core!
  if (!hitBH && torusBounds.y > tSplit) {
    marchTorus3D(ro, rd, max(torusBounds.x, tSplit), torusBounds.y, tAnim, qTorF, col, trans);
  }

  if (!hitBH) {
    float halo = exp(-max(0.0, b - crit) * 0.072) * 0.16 + exp(-b * 0.022) * 0.036;
    vec3 haloCol = mix(vec3(1.02, 0.60, 0.22), vec3(0.28, 0.62, 1.12), smoothstep(0.08, 0.56, abs(rd.y)));
    col += haloCol * halo * facing * (0.40 + 0.60 * trans);
  }

  col += bg * trans;

  float depth = 1.0;
  if (hitBH) {
    float zView = max(uCamNear, tBH * max(0.001, dot(worldRay, camFwd)));
    float ndcZ = (uCamFar + uCamNear) / (uCamFar - uCamNear)
      - (2.0 * uCamFar * uCamNear) / ((uCamFar - uCamNear) * zView);
    depth = clamp(ndcZ * 0.5 + 0.5, 0.0, 0.99999);
  }

  fragColor = vec4(col, 1.0);
  gl_FragDepth = depth;
}
