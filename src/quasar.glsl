// QUASAR — Photorealistic GLSL ES 3.00 Super-Shader (Overhaul inspired by src/space.glsl).
// Uses the proven visual physics of the primary Black Hole:
//   - Muted astronomical palette: obsidian, smoked bronze, copper, champagne, ivory,
//     shifting to blazing pearl blue-white inside the Eddington inner furnace.
//   - Anisotropic Keplerian filigree(): razor-thin concentric-spiral plasma threads
//     stretched along differential orbital shear, with screen-space footprint AA.
//   - Chromatic dust absorption exp(-vec3(1.05, 1.27, 1.43) * clump) for real optical depth.
//   - Stratified multi-layer analytic-geodesic disc sampling (eliminates blob/paint look
//     AND contour slicing simultaneously!) with edge-on volumetric thickening.
//   - Magnetohydrodynamic jets with recollimation pinches, synchrotron knots, dusty
//     slate-teal/ice-white palette, internal filamentary voids, and soft feathered rims.

in vec2 uv0;
out vec4 fragColor;

uniform sampler2D uNoise;
uniform sampler2D sky;
uniform mat3 frame;
uniform vec2 plane;
uniform vec3 eye;
uniform vec3 uAxis;
uniform float uRs, time, reduced, uQuality, uCamNear, uCamFar;

const float DISC_IN = 2.05;
const float DISC_OUT = 215.0;
const float TORUS_IN = 132.0;
const float TORUS_OUT = 305.0;
const float JET_MAX_Y = 255.0;

mat3 makeBasis(vec3 axis) {
  vec3 up = normalize(axis);
  vec3 ref = abs(up.y) < 0.9 ? vec3(0.0, 1.0, 0.0) : vec3(1.0, 0.0, 0.0);
  vec3 right = normalize(cross(ref, up));
  vec3 fwd = cross(up, right);
  return mat3(right, up, fwd);
}

// Fast 3-octave noise matching src/space.glsl detail() (uses grain texture).
float qDetail(vec3 p) {
  float n = 0.54 * noise3(p);
  p = p.yzx * 2.08 + vec3(3.1, -1.7, 5.3);
  n += 0.265 * noise3(p);
  p = p.yzx * 2.08 + vec3(3.1, -1.7, 5.3);
  return n + 0.13 * noise3(p) + 0.056;
}

// Authentic Event Horizon palette from src/space.glsl: smoky bronze -> copper
// -> champagne -> ivory -> warm white, with subtle blue-white core heating.
vec3 qPlasmaPalette(float t, float coreBlue) {
  t = clamp(t, 0.0, 1.0);
  vec3 c = mix(vec3(0.020, 0.013, 0.009), vec3(0.086, 0.046, 0.029), smoothstep(0.0, 0.14, t));
  c = mix(c, vec3(0.215, 0.118, 0.070), smoothstep(0.11, 0.32, t));
  c = mix(c, vec3(0.42,  0.255, 0.150), smoothstep(0.30, 0.52, t));
  c = mix(c, vec3(0.70,  0.44,  0.27),  smoothstep(0.50, 0.70, t));
  c = mix(c, vec3(0.88,  0.66,  0.44),  smoothstep(0.68, 0.86, t));
  c = mix(c, vec3(0.97,  0.81,  0.61),  smoothstep(0.84, 0.96, t));
  c = mix(c, vec3(1.00,  0.94,  0.86),  smoothstep(0.95, 1.00, t));
  // Subtle Planck blue-white tint ONLY in the ultra-hot innermost Eddington furnace.
  return mix(c, vec3(0.88, 0.95, 1.12), coreBlue * smoothstep(0.72, 1.0, t));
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
    return abs(oy) <= halfH ? vec2(0.0, 480.0) : vec2(-1.0);
  }
  float inv = 1.0 / dy;
  float t1 = (-halfH - oy) * inv;
  float t2 = ( halfH - oy) * inv;
  return vec2(max(0.0, min(t1, t2)), max(t1, t2));
}

vec2 hitSingleCone(vec3 ro, vec3 rd, float jetSign, float base, float slope, float yMin, float yMax) {
  float dy = rd.y * jetSign;
  float oy = ro.y * jetSign;
  float tLo = 0.0, tHi = 480.0;
  if (abs(dy) < 1e-5) {
    if (oy < yMin || oy > yMax) return vec2(-1.0);
  } else {
    float a = (yMin - oy) / dy;
    float b = (yMax - oy) / dy;
    tLo = max(0.0, min(a, b));
    tHi = min(480.0, max(a, b));
  }
  if (tHi <= tLo) return vec2(-1.0);

  float k = slope;
  float c0 = base + k * oy;
  float dk = k * dy;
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

// Flared disc half-thickness: razor thin near the core, swelling gently outward.
float discHalfH(float r) {
  return 0.14 + 0.022 * r + 0.000045 * r * r;
}

// Evaluate ONE stratified filamentary layer of the colossal quasar accretion disc.
// Directly mirrors the optical DNA of src/space.glsl (plasma + filigree + chromatic extinction)
// scaled gracefully from 2 Rs out to 215 Rs with footprint anti-aliasing!
vec4 evalDiscLayer(vec3 pos, float r, float alt, float foot, float tAnim, vec3 ro) {
  if (r < DISC_IN || r > DISC_OUT) return vec4(0.0);

  // Compress radial coordinate smoothly with log-scale near the core while preserving
  // rich crisp filaments all the way across the vast outer disc!
  float logR = log(max(1.05, r));
  float phi = atan(pos.z, pos.x);
  // Differential Keplerian shear (periodic drift prevents infinite line stretching).
  float omega = 0.065 * pow(14.0 / max(r, 2.5), 1.32);
  float spin = tAnim * 0.018 + sin(tAnim * 0.055) * (omega / 0.055 - 0.18);
  // Strong Keplerian logarithmic spiral shear wraps every filament & dust cloud
  // tangentially around the supermassive black hole (ZERO radial starburst spokes!).
  float a = phi - spin - 2.35 * logR;
  vec2 d = vec2(cos(a), sin(a));

  // Large-scale warped eddy and spiral density-wave field.
  float macro = texture(uNoise, vec2(a * (2.0 / TAU), logR * 0.48 - tAnim * 0.005)).r;
  float armWave = 0.5 + 0.5 * sin(phi * 2.0 - 4.8 * logR - tAnim * 0.06 + macro * 2.6);
  float arms = 0.36 + 0.64 * smoothstep(0.08, 0.90, armWave * 0.56 + macro * 0.44);

  // Anisotropic ridge filigree matching space.glsl: LOW azimuthal frequency,
  // HIGH radial frequency along spiral coordinate `lr` -> silky sweeping lanes!
  float lr = logR * 5.2;
  float eddy = qDetail(vec3(d * 1.9, lr * 0.95 + alt * 0.14 + tAnim * 0.025));
  float cloud = qDetail(vec3(d * 1.35 + vec2(0.0, eddy * 0.38), lr * 0.78 + tAnim * 0.012));
  float warpA = noise3(vec3(d * 2.1, lr * 1.65 + tAnim * 0.020));
  float warpB = noise3(vec3(d * 3.8 + vec2(eddy, warpA) * 1.15, lr * 3.4 - tAnim * 0.030));

  float ragged = smoothstep(4.5, 48.0, r);
  float fil = lr + (0.24 + 0.42 * ragged) * (eddy - 0.5) + 0.22 * (warpA - 0.5) + 0.11 * (warpB - 0.5);

  // Four stacked tangential fiber octaves stretched smoothly along orbital flow!
  float n0 = noise3(vec3(d * 1.6, fil * 5.0 + tAnim * 0.014));
  float n1 = noise3(vec3(d * 2.6, fil * 11.5 + tAnim * 0.020));
  float n2 = noise3(vec3(d * 4.2 + vec2(eddy, warpA) * 0.9, fil * 23.0 - tAnim * 0.030));
  float n3 = noise3(vec3(d * 6.8 + vec2(warpB, eddy) * 1.2, fil * 44.0 + tAnim * 0.042));
  float f0 = pow(max(0.0, 1.0 - abs(n0 * 2.0 - 1.0)), 4.0);
  float f1 = pow(max(0.0, 1.0 - abs(n1 * 2.0 - 1.0)), 8.0);
  float f2 = pow(max(0.0, 1.0 - abs(n2 * 2.0 - 1.0)), 12.0);
  float f3 = pow(max(0.0, 1.0 - abs(n3 * 2.0 - 1.0)), 16.0);

  // Screen-space AA fades sub-pixel high-freq threads cleanly (zero shimmer!).
  float aaFade = 1.0 - smoothstep(0.08, 0.55, foot / max(1.0, r * 0.08));
  float fibers = f0 * 0.44 + (f1 * 0.50 + f2 * 0.34 + f3 * 0.22 * aaFade);
  float strands = 0.22 + fibers * 0.42 + 0.22 * (eddy * 0.6 + warpA * 0.4 - 0.5);

  // Fine extra silk layer when close to the plasma ocean!
  if (foot < 0.45) {
    float silk = noise3(vec3(d * 9.5 + vec2(warpA, eddy), fil * 82.0 + tAnim * 0.05));
    strands += (silk - 0.5) * 0.20 * (1.0 - smoothstep(0.06, 0.45, foot));
  }

  // Dark smoky absorbing bronze dust clumps separating bright luminous lanes!
  float cval = cloud + 0.18 * (eddy - 0.5) + 0.12 * (macro - 0.5) - 0.14 * arms;
  float clump = smoothstep(0.36, 0.65, cval) * smoothstep(4.2, 22.0, r) * (0.58 + 0.42 * smoothstep(-0.3, 0.6, alt));
  clump = clamp(clump, 0.0, 0.94);

  // Radial edges: tight plunging lip -> vast continuous sea -> organic dusty fade.
  float inner = smoothstep(DISC_IN, DISC_IN + 1.05, r);
  float outer = 1.0 - smoothstep(88.0, DISC_OUT, r + (macro - 0.5) * 52.0 + (cloud - 0.5) * 28.0);
  float edge = inner * outer;
  float thick = 1.0 - alt * alt * 0.72;

  // Relativistic Doppler beaming (subtle, natural).
  vec3 tanVel = normalize(vec3(-pos.z, 0.0, pos.x));
  vec3 toEye = normalize(ro - pos + vec3(1e-6));
  float vel = dot(tanVel, toEye);
  float doppler = pow(clamp(1.0 + vel * 0.42 / sqrt(max(2.0, r * 0.6)), 0.65, 1.45), 1.95);

  // Physical radial temperature gradient: blazing blue-white core -> ivory -> champagne -> copper -> dark bronze.
  float rNorm = pow(clamp(3.6 / max(2.2, r), 0.0, 1.0), 0.48);
  float coreBlue = 1.0 - smoothstep(3.0, 22.0, r);
  float heat = (0.14 + 2.55 * pow(3.8 / max(2.4, r), 1.32) + 0.42 * exp(-r * 0.015)) * doppler;
  float temp = clamp(rNorm * 1.12 + 0.36 * (strands - 0.48) + 0.14 * (eddy - 0.5) - 0.44 * clump + 0.14 * (f0 - 0.25) - 0.18 * (1.0 - arms), 0.0, 1.0);

  float emission = exp2((strands - 0.46) * 5.8 + (eddy - 0.5) * 2.4 + ragged * (warpB - 0.5) * 2.2) * (1.0 - 0.80 * clump);
  // Subtle broad inner Eddington corona halo hugging the core.
  float corona = exp(-max(0.0, r - DISC_IN) * 0.19) * (0.6 + 0.4 * eddy);

  vec3 paint = qPlasmaPalette(temp, coreBlue);
  vec3 rad = paint * heat * min(emission, 4.8) * 1.18 + mix(vec3(1.0, 0.90, 0.74), vec3(0.86, 0.94, 1.15), coreBlue) * corona * 0.95;

  // Chromatic dust extinction inside smoky bronze lanes (exact space.glsl trick!).
  rad = mix(rad, paint * 0.11 * heat + vec3(0.010, 0.007, 0.005), clump * 0.84);
  rad *= exp(-vec3(1.05, 1.27, 1.43) * (clump * 0.46 * ragged));

  // Delicate warm copper rim where dark smoke meets blazing shear lanes (kept restrained!).
  float rim = exp(-pow(abs(cval - 0.44) / 0.065, 2.0));
  rad += vec3(0.92, 0.46, 0.19) * rim * edge * (0.35 + 0.65 * smoothstep(0.3, 0.7, eddy)) * 0.28 * arms;

  // Sparse glowing hot veins between dark outer clumps.
  float nv = noise3(vec3(d * 3.8, fil * 11.0 + tAnim * 0.03));
  float vein = pow(max(0.0, 1.0 - abs(nv - 0.5) * 9.0), 6.0) * smoothstep(0.44, 0.74, eddy) * ragged;
  rad += vec3(0.96, 0.44, 0.14) * vein * edge * (0.25 + 0.55 * clump) * 0.52;

  // Gentle soft compression matches space.glsl's filmic plasma look (no paint clipping!).
  rad /= 1.0 + 0.18 * rad.r;
  // Slightly translucent outer smoke lets the far counter-jet glow softly behind it.
  float alpha = clamp(edge * thick * (0.14 + 0.38 * min(emission, 1.6) + 0.26 * fibers + 0.48 * clump) * (0.72 + 0.28 * arms), 0.0, 0.92);
  return vec4(rad, alpha);
}

// Organic, irregular relativistic jet radius (NO sterile straight geometric cone!).
// Incorporates magnetic recollimation pinches, gentle flaring, and helical sway.
float jetRadius(float ay, float tAnim, float jetSign) {
  float base = 0.72 + 0.088 * ay + 0.00086 * ay * ay;
  // Soft organic recollimation swellings (no harsh bowtie pinch points).
  float pinch = 1.0 + 0.10 * sin(ay * 0.072 - tAnim * 0.55 + jetSign * 1.1)
                    + 0.05 * sin(ay * 0.16 - tAnim * 0.95);
  return base * pinch;
}

// Subtle lateral magnetohydrodynamic kink instability so the jet feels alive & natural.
vec2 jetCenter(float ay, float tAnim, float jetSign) {
  float sway = smoothstep(8.0, 110.0, ay) * 1.85;
  return vec2(
    sin(ay * 0.042 - tAnim * 0.32 + jetSign) * sway,
    cos(ay * 0.036 - tAnim * 0.28 + jetSign * 1.7) * sway * 0.85
  );
}

// Photorealistic astrophysical relativistic jet (inspired by M87*, Centaurus A & Ref 3):
//   - Desaturated deep slate-indigo -> dusty steel-teal -> pale ice-blue -> white-blue spine.
//   - Irregular scalloped turbulent boundaries (NO crisp cone wall!).
//   - Dark entrained dust/magnetic absorption streaks carved through the plume.
//   - Bright traveling synchrotron shock knots.
vec4 evalJet(vec3 p, float ay, float tAnim, float jetSign) {
  if (ay < 1.3 || ay > JET_MAX_Y) return vec4(0.0);
  vec2 off = p.xz - jetCenter(ay, tAnim, jetSign);
  float r = length(off);
  float jR = jetRadius(ay, tAnim, jetSign);
  if (r > jR * 1.75) return vec4(0.0);

  float rn = r / jR;
  float ang = atan(off.y, off.x);
  float flow = tAnim * 1.55;
  float hLog = log(1.0 + ay * 0.095);

  float twA = ang - ay * 0.072 * jetSign + hLog * 1.9;
  float twB = ang + ay * 0.048 * jetSign - hLog * 1.3;
  vec4 nA = texture(uNoise, vec2(twA * (2.0 / TAU), hLog * 1.55 - flow * 0.14));
  vec4 nB = texture(uNoise, vec2(twB * (3.0 / TAU) + (nA.g - 0.5) * 0.26, ay * 0.022 - flow * 0.18));
  vec4 nC = texture(uNoise, vec2(twA * (5.0 / TAU) + (nB.b - 0.5) * 0.22, hLog * 2.9 - flow * 0.28));

  // Heavy irregular boundary breakup prevents any sterile geometric cone edge!
  float edgeNoise = (nA.r - 0.5) * 0.62 + (nB.b - 0.5) * 0.42 + (nC.g - 0.5) * 0.24;
  float rWarped = max(0.0, rn + edgeNoise * (0.48 + 0.35 * smoothstep(10.0, 90.0, ay)));

  // 1) Tight incandescent synchrotron spine (muted ice-white, fierce near base).
  float spineW = mix(0.14, 0.28, smoothstep(6.0, 110.0, ay));
  float spine = exp(-(rn * rn) / (spineW * spineW)) * (0.48 + 0.92 * pow(clamp(nB.g * 0.55 + nC.g * 0.50, 0.0, 1.0), 1.5));

  // 2) Internal helical plasma filaments (interleaving bright tendrils & dark gaps!).
  float fil = pow(clamp(nA.g * 0.44 + nB.g * 0.46 + nC.g * 0.38, 0.0, 1.0), 2.1);
  float hollow = 0.28 + 0.72 * smoothstep(0.22, 0.78, nA.r * 0.6 + nB.b * 0.4);
  float body = exp(-rWarped * rWarped * 2.15) * hollow;

  // 3) Outer diffuse wispy synchrotron halo dissolving gently into starry darkness!
  float mist = exp(-rWarped * rWarped * 0.92) * (0.15 + 0.55 * nA.b) * (1.0 - smoothstep(0.7, 1.72, rn));

  // 4) Soft traveling synchrotron shock puffs (like M87* knots A/B/C).
  float kPhase = fract(ay * 0.022 - flow * 0.085 + nA.r * 0.24);
  float knot = pow(max(0.0, 1.0 - abs(kPhase - 0.5) * 3.0), 1.8) * exp(-rn * rn * 2.4) * (0.45 + 0.55 * nB.r);

  float baseFade = smoothstep(1.3, 4.4, ay);
  float distFade = 1.0 - smoothstep(125.0, JET_MAX_Y, ay);
  float basePower = 1.0 + 2.4 * exp(-ay * 0.095);
  float env = baseFade * distFade;

  // Restrained, photographic astrophysical palette (NO neon cyan paint!).
  vec3 cMist  = vec3(0.018, 0.052, 0.095);
  vec3 cTeal  = vec3(0.068, 0.255, 0.375);
  vec3 cIce   = vec3(0.36,  0.62,  0.80);
  vec3 cCore  = vec3(0.98,  1.04,  1.22);

  vec3 col = cMist * mist * 1.15;
  col += mix(cTeal, cIce, fil) * body * (0.55 + fil * 1.95);
  col += mix(cIce, cCore, clamp(spine * 0.8 + knot * 0.6, 0.0, 1.0)) * (spine * 1.35 + knot * 1.15);
  // Subtle warm dust-scattered base light where the jet punches out of the blazing core.
  col += vec3(0.84, 0.64, 0.42) * exp(-ay * 0.14) * (body * 0.45 + mist * 0.35);

  float atten = 1.0 / (1.0 + ay * 0.010);
  float alpha = env * (mist * 0.12 + body * (0.14 + 0.22 * fil) + spine * 0.20) * (0.55 + 0.45 * atten);
  return vec4(col * (env * basePower * atten), alpha);
}

void marchJetCone(vec3 ro, vec3 rd, float jetSign, float tMaxClip, float tAnim, int steps, inout vec3 acc, inout float trans, float floorT) {
  vec2 hit = hitSingleCone(ro, rd, jetSign, 5.2, 0.36, 1.3, JET_MAX_Y);
  if (hit.y < 0.0) return;
  float t0 = hit.x;
  float t1 = min(hit.y, tMaxClip);
  if (t1 <= t0) return;

  float effTrans = max(trans, floorT);
  float dt = (t1 - t0) / float(steps);
  float t = t0 + dt * 0.5;
  for (int i = 0; i < 28; i++) {
    if (i >= steps) break;
    vec3 p = ro + rd * t;
    float ay = abs(p.y);
    float jR = jetRadius(ay, tAnim, jetSign);
    vec2 off = p.xz - jetCenter(ay, tAnim, jetSign);
    if (dot(off, off) < jR * jR * 3.1) {
      vec4 s = evalJet(p, ay, tAnim, jetSign);
      if (s.a > 0.0004) {
        float opt = clamp(dt * 0.42, 0.08, 2.0);
        float a = 1.0 - exp(-s.a * opt);
        acc += s.rgb * (effTrans * a * 1.15);
        effTrans *= 1.0 - a * 0.34;
      }
    }
    t += dt;
  }
  trans = min(trans, effTrans);
}

// Stratified thin-to-flared accretion disc integrator:
//   - High/mid elevation: intersects the exact midplane and evaluates 5-7 smooth stratified
//     height layers (razor-sharp space.glsl filigree, zero contour slicing, super fast!).
//   - Grazing edge-on (|rd.y| < 0.16): smoothly blends into a compact 18-step horizontal slab
//     march so flying inside the disc plane retains rich 3D billowing thickness!
void marchDisc(vec3 ro, vec3 rd, float maxRayT, float footScale, float tAnim, int layers, inout vec3 acc, inout float trans) {
  float slope = abs(rd.y);
  float tPlane = slope > 1e-4 ? (-ro.y / rd.y) : -1.0;

  if (slope > 0.11 && tPlane > 0.0 && tPlane < maxRayT) {
    vec3 center = ro + rd * tPlane;
    float rCenter = length(center.xz);
    if (rCenter > DISC_IN * 0.85 && rCenter < DISC_OUT * 1.18) {
      float halfH = discHalfH(rCenter) * 1.15;
      float halfT = min(halfH / slope, min(tPlane * 0.72, 16.0));
      float tStart = max(0.05, tPlane - halfT);
      float tEnd = min(maxRayT, tPlane + halfT);
      int count = layers;
      for (int j = 0; j < 7; j++) {
        if (j >= count || trans < 0.02) break;
        float z = 2.0 * (float(j) + 0.5) / float(count) - 1.0;
        float t = mix(tStart, tEnd, (z + 1.0) * 0.5);
        vec3 p = ro + rd * t;
        float r = length(p.xz);
        vec4 s = evalDiscLayer(p, r, z, t * footScale, tAnim, ro);
        if (s.a > 0.001) {
          float a = 1.0 - pow(max(0.0001, 1.0 - s.a), 2.15 / float(count));
          acc += s.rgb * (trans * a);
          trans *= 1.0 - a;
        }
      }
    }
    return;
  }

  // Edge-on fallback: compact horizontal slab march for lush 3D horizon thickness!
  vec2 slab = hitSlab(ro.y, rd.y, 7.5);
  vec2 dSph = hitSphere(ro, rd, DISC_OUT + 6.0);
  if (slab.y <= 0.0 || dSph.y <= 0.0) return;
  float t0 = max(slab.x, dSph.x);
  float t1 = min(min(slab.y, dSph.y), maxRayT);
  if (t1 <= t0) return;
  int steps = 18;
  float dt = (t1 - t0) / float(steps);
  float t = t0 + dt * 0.5;
  for (int i = 0; i < 18; i++) {
    if (trans < 0.02) break;
    vec3 p = ro + rd * t;
    float r = length(p.xz);
    if (r > DISC_IN && r < DISC_OUT) {
      float h = max(0.22, discHalfH(r) * 1.15);
      float alt = p.y / h;
      if (abs(alt) < 1.15) {
        vec4 s = evalDiscLayer(p, r, clamp(alt, -1.0, 1.0), t * footScale, tAnim, ro);
        float a = 1.0 - exp(-s.a * dt * 0.14);
        acc += s.rgb * (trans * a);
        trans *= 1.0 - a;
      }
    }
    t += dt;
  }
}

// Restrained photographic outer dusty torus: dark soot-charcoal/espresso clouds with
// subtle warm copper/bronze inner backlighting and cool jet scatter above.
void marchTorus(vec3 ro, vec3 rd, float t0, float t1, float tAnim, int steps, inout vec3 acc, inout float trans) {
  if (t1 <= t0 || trans < 0.02) return;
  float dt = (t1 - t0) / float(steps);
  float t = t0 + dt * 0.5;
  for (int i = 0; i < 14; i++) {
    if (i >= steps || trans < 0.02) break;
    vec3 p = ro + rd * t;
    float r = length(p.xz);
    if (r > TORUS_IN && r < TORUS_OUT) {
      float uR = (r - TORUS_IN) / (TORUS_OUT - TORUS_IN);
      float phi = atan(p.z, p.x) + p.y * 0.015;
      vec4 nA = texture(uNoise, vec2(phi * (2.0 / TAU) - tAnim * 0.0025, uR * 1.1 + p.y * 0.010));
      vec4 nB = texture(uNoise, vec2(phi * (4.0 / TAU) - p.y * 0.012, uR * 1.9 - nA.r * 0.22));
      float hMax = mix(7.0, 32.0, smoothstep(0.0, 0.65, uR)) * (0.45 + 0.90 * nA.r);
      float yNorm = abs(p.y) / max(3.5, hMax);
      if (yNorm < 1.15) {
        float radialEnv = smoothstep(0.0, 0.25, uR) * (1.0 - smoothstep(0.68, 1.0, uR));
        float vertEnv = 1.0 - smoothstep(0.22, 1.10, yNorm);
        float clump = smoothstep(0.38, 0.86, nA.r * 0.58 + nB.b * 0.42);
        float dens = radialEnv * vertEnv * clump * 0.76;
        if (dens > 0.008) {
          float innerFace = exp(-uR * 5.2);
          float rimEdge = pow(clamp(nB.g * 0.62 + nA.g * 0.38, 0.0, 1.0), 2.1) * (1.0 - smoothstep(0.45, 0.90, clump));
          float shade = mix(0.010, 0.028, nA.b);
          vec3 bodyCol = vec3(shade, shade * 0.66, shade * 0.45);
          vec3 rimCol = vec3(0.62, 0.34, 0.16) * (innerFace * 0.72 + rimEdge * 0.62) * (1.0 - smoothstep(0.55, 1.0, uR));
          vec3 jetKiss = vec3(0.06, 0.16, 0.26) * smoothstep(0.55, 1.0, yNorm) * exp(-uR * 3.0) * 0.26;
          float a = 1.0 - exp(-dens * dt * 0.024);
          acc += (bodyCol + rimCol + jetKiss) * (trans * a);
          trans *= 1.0 - a * 0.86;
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

  float tAnim = time * (reduced > 0.5 ? 0.16 : 0.78);
  float footScale = 2.0 * plane.x / 1920.0;
  int qLayers = uQuality > 4.5 ? 6 : uQuality > 3.2 ? 5 : 4;
  int qJet    = uQuality > 4.5 ? 26 : uQuality > 3.2 ? 22 : 16;
  int qTor    = uQuality > 4.5 ? 14 : uQuality > 3.2 ? 10 : 8;

  // --- 1. SUPERMASSIVE BLACK HOLE SHADOW & GRAVITATIONAL LENSING ---
  vec3 L = cross(ro, rd);
  float b = length(L);
  float crit = 2.598076 * uRs;
  bool hitBH = false;
  float tBH = 1e6;
  vec3 skyRay = worldRay;
  vec3 lensedArc = vec3(0.0);
  float lensedAlpha = 0.0;
  float photonRing = 0.0;

  float lensBlend = 1.0 - smoothstep(10.0 * uRs, 19.0 * uRs, b);
  if (b < 19.0 * uRs) {
    vec3 p = ro;
    vec3 d = rd;
    float h2 = dot(L, L);
    float prevY = p.y;
    float totalT = 0.0;
    float startR = length(p);
    vec2 coreSph = hitSphere(ro, rd, min(startR - 0.1, 25.0 * uRs));
    if (startR > 25.0 * uRs && coreSph.x > 0.0) {
      totalT = coreSph.x;
      p = ro + rd * totalT;
      prevY = p.y;
    }
    int gSteps = uQuality > 4.5 ? 30 : 24;
    for (int i = 0; i < 30; i++) {
      if (i >= gSteps) break;
      float r = length(p);
      if (r <= uRs * 1.02) {
        hitBH = true;
        tBH = totalT;
        break;
      }
      if (r > 27.0 * uRs && dot(p, d) > 0.0) break;
      float dt = clamp((r - uRs * 0.78) * 0.30, 0.07 * uRs, 2.2 * uRs);
      float invR5 = 1.0 / max(1e-5, r * r * r * r * r);
      vec3 acc = -1.5 * uRs * h2 * p * invR5;
      vec3 pMid = p + d * (dt * 0.5);
      vec3 dMid = d + acc * (dt * 0.5);
      float rM = length(pMid);
      vec3 accM = -1.5 * uRs * h2 * pMid / max(1e-5, rM * rM * rM * rM * rM);
      vec3 nextP = p + dMid * dt;
      vec3 nextD = d + accM * dt;
      float nextY = nextP.y;
      if (prevY * nextY <= 0.0 && totalT > 2.0) {
        float k = abs(prevY) / max(1e-4, abs(prevY - nextY));
        vec3 cp = mix(p, nextP, k);
        float cr = length(cp.xz);
        if (cr > DISC_IN && cr < 24.0) {
          float farWeight = smoothstep(-2.0, 2.5, dot(cp - ro, rd) - dot(-ro, rd));
          float archMask = farWeight * smoothstep(crit * 0.96, crit * 1.24, b) * lensBlend * (1.0 - smoothstep(10.0, 24.0, cr));
          if (archMask > 0.005) {
            vec4 ls = evalDiscLayer(cp, cr, 0.0, totalT * footScale, tAnim, ro);
            float la = ls.a * archMask * (1.0 - lensedAlpha);
            lensedArc += ls.rgb * la * 1.2;
            lensedAlpha = clamp(lensedAlpha + la, 0.0, 1.0);
          }
        }
      }
      p = nextP;
      d = nextD;
      prevY = nextY;
      totalT += dt;
    }
    skyRay = basis * normalize(d);
    float gap = abs(b - crit);
    // Razor-sharp champagne/blue-white Einstein photon ring matching space.glsl!
    float ringSharp = exp(-gap / (0.048 * uRs)) * 2.45 + exp(-gap / (0.20 * uRs)) * 0.42;
    float outerCorona = exp(-max(0.0, b - crit) / (2.5 * uRs)) * (hitBH ? 0.0 : 0.48);
    photonRing = (ringSharp * (hitBH ? 0.22 : 1.0) + outerCorona) * lensBlend;
  } else {
    float defl = -2.0 * uRs / max(b, 0.1);
    vec3 perp = normalize(cross(L, rd));
    skyRay = basis * normalize(rd + perp * defl);
  }

  float tCore = max(0.0, dot(-ro, rd));
  float maxRayT = hitBH ? tBH : 480.0;

  vec2 torusBounds = hitSlab(ro.y, rd.y, 34.0);
  vec2 tSph = hitSphere(ro, rd, TORUS_OUT + 8.0);
  if (torusBounds.y > 0.0 && tSph.y > 0.0) {
    torusBounds = vec2(max(torusBounds.x, tSph.x), min(torusBounds.y, tSph.y));
    if (torusBounds.y <= torusBounds.x) torusBounds = vec2(-1.0);
  } else {
    torusBounds = vec2(-1.0);
  }

  float nearSign = ro.y >= 0.0 ? 1.0 : -1.0;
  float farSign = -nearSign;

  // Deep cold neutral cosmic sky with crisp pinpoint stars.
  float coreGlare = exp(-b * 0.032);
  vec3 bg = sampleSky(skyRay, mix(0.95, 0.24, coreGlare));
  float band = exp(-abs(rd.y) * 9.0);
  bg += vec3(0.016, 0.012, 0.009) * band * 0.35;

  vec3 col = vec3(0.0);
  float trans = 1.0;

  // (a) Foreground dust clouds when flying outside the torus.
  if (torusBounds.y > 0.0 && torusBounds.x < min(tCore, maxRayT)) {
    float tf1 = min(torusBounds.y, max(0.0, tCore - 40.0));
    if (tf1 > torusBounds.x) marchTorus(ro, rd, torusBounds.x, tf1, tAnim, max(4, qTor / 2), col, trans);
  }

  // (b) Near relativistic jet rises cleanly above the disc & core.
  marchJetCone(ro, rd, nearSign, maxRayT, tAnim, qJet, col, trans, 0.0);

  // (c) Razor-sharp stratified accretion disc (blazing ivory core -> smoky bronze sea).
  marchDisc(ro, rd, maxRayT, footScale, tAnim, qLayers, col, trans);

  // (d) Crisp photon ring & velvety pitch-black horizon shadow.
  if (b < 19.0 * uRs) {
    vec3 ringCol = mix(vec3(0.90, 0.96, 1.15), vec3(1.00, 0.91, 0.78), clamp((b - crit) * 0.45, 0.0, 1.0));
    col += ringCol * photonRing * (hitBH ? max(trans, 0.04) : trans) * 0.88;
  }
  if (hitBH) {
    col *= 0.04 + 0.96 * smoothstep(crit * 0.65, crit * 0.98, b);
    trans = 0.0;
  } else if (lensedAlpha > 0.0) {
    col += lensedArc * trans;
    trans *= 1.0 - lensedAlpha * 0.85;
  }

  // (e) Counter-jet softly penetrates smoky bronze outer lanes behind the disc.
  if (!hitBH) {
    marchJetCone(ro, rd, farSign, maxRayT, tAnim, qJet, col, trans, 0.30);
  }

  // (f) Dark backlit outer dusty torus.
  if (!hitBH && torusBounds.y > 0.0) {
    marchTorus(ro, rd, max(torusBounds.x, tCore * 0.38), torusBounds.y, tAnim, qTor, col, trans);
  }

  // Restrained core atmospheric scatter (keeps dark cosmic blacks deep and clean!).
  if (!hitBH) {
    float halo = exp(-max(0.0, b - crit) * 0.09) * 0.11 + exp(-b * 0.025) * 0.028;
    vec3 haloCol = mix(vec3(0.76, 0.50, 0.28), vec3(0.42, 0.64, 0.82), smoothstep(0.08, 0.62, abs(rd.y)));
    col += haloCol * halo * (0.45 + 0.55 * trans);
  }

  col += bg * trans;

  // Real depth write for the black hole shadow sphere.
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
