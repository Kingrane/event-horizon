// QUASAR — Monumental 3D Volumetric GLSL ES 3.00 Super-Shader.
// Combines the beloved muted astronomical filigree palette of src/space.glsl
// (obsidian-bronze, copper, champagne, ivory, pearl blue-white core) WITH:
//   - True flared 3D volumetric billowing disc (NO flat vinyl plane!).
//   - Branching vertical plasma tendrils & magnetized smoke plumes curling softly
//     BOTH UP (+Y) and DOWN (-Y) off the spiral arms for unmistakable mass & depth.
//   - Inward core-relative 3D self-shadowing (lit crests vs velvety dark bronze slopes).
//   - Silky M87*-style slate-teal/ice-white relativistic jets with soft shock puffs.
//   - Deep dark outer dusty torus backlit softly along its tattered inner rim.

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
const float DISC_OUT = 205.0;
const float DISC_MAX_H = 15.5;
const float TORUS_IN = 136.0;
const float TORUS_OUT = 305.0;
const float JET_MAX_Y = 255.0;

mat3 makeBasis(vec3 axis) {
  vec3 up = normalize(axis);
  vec3 ref = abs(up.y) < 0.9 ? vec3(0.0, 1.0, 0.0) : vec3(1.0, 0.0, 0.0);
  vec3 right = normalize(cross(ref, up));
  vec3 fwd = cross(up, right);
  return mat3(right, up, fwd);
}

// Authentic Event Horizon palette from src/space.glsl: obsidian -> smoked bronze
// -> muted copper -> champagne -> ivory -> subtle blue-white core furnace.
vec3 qPlasmaPalette(float t, float coreBlue) {
  t = clamp(t, 0.0, 1.0);
  vec3 c = mix(vec3(0.020, 0.013, 0.009), vec3(0.086, 0.046, 0.029), smoothstep(0.0, 0.14, t));
  c = mix(c, vec3(0.215, 0.118, 0.070), smoothstep(0.11, 0.32, t));
  c = mix(c, vec3(0.42,  0.255, 0.150), smoothstep(0.30, 0.52, t));
  c = mix(c, vec3(0.70,  0.44,  0.27),  smoothstep(0.50, 0.70, t));
  c = mix(c, vec3(0.88,  0.66,  0.44),  smoothstep(0.68, 0.86, t));
  c = mix(c, vec3(0.97,  0.81,  0.61),  smoothstep(0.84, 0.96, t));
  c = mix(c, vec3(1.00,  0.94,  0.86),  smoothstep(0.95, 1.00, t));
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

// Heavy, monumental flared height envelope: thickens dramatically with billowing ridges!
float discBaseH(float r) {
  return min(DISC_MAX_H * 0.72, 0.34 + 0.058 * r + 0.00014 * r * r);
}

// Evaluates ONE 3D volumetric sample of the massive quasar accretion ocean:
//   - Dense billowing spiral main body with crisp space.glsl filigree threads
//   - Delicate branching vertical plumes peeling gently UP (+Y) and DOWN (-Y)
//     off the turbulent spiral ridges so the quasar feels MASSIVE & 3-dimensional!
// Fast GPU path: uses pre-baked 512x512 RGBA uNoise (cloud/ridge/curl/grit)
// plus 1-2 isotropic noise3() filament passes instead of 11+ 3D fetches per step.
void evalVolume(vec3 pos, float r, float foot, float tAnim, vec3 ro, out float dens, out vec3 emit, out float clumpOut, out float phiOut) {
  dens = 0.0; emit = vec3(0.0); clumpOut = 0.0; phiOut = 0.0;
  if (r < DISC_IN || r > DISC_OUT) return;
  float ay = abs(pos.y);
  float baseH = discBaseH(r);
  if (ay > baseH * 2.15 && (r < 5.5 || r > 148.0)) return;

  float logR = log(max(1.05, r));
  float phi = atan(pos.z, pos.x);
  phiOut = phi;
  float spin = tAnim * 0.015 + sin(tAnim * 0.045) * (0.38 / (1.0 + 0.08 * r));
  // Genuine 3D vertical shear curls rising & dipping plasma branches organically!
  float ySide = pos.y >= 0.0 ? 1.0 : -1.0;
  float yTwist = pos.y * 0.042;
  float a = phi - spin - 2.35 * logR + yTwist * 0.45;
  vec2 d = vec2(cos(a), sin(a));

  // Macro swirling billowing clouds & spiral arms (gives massive planetary-scale clouds).
  vec4 nM = texture(uNoise, vec2(a * (2.0 / TAU), logR * 0.50 - tAnim * 0.004 + yTwist * 0.25));
  float armWave = 0.5 + 0.5 * sin(phi * 2.0 - 4.7 * logR - tAnim * 0.05 + nM.r * 2.8);
  float arms = 0.34 + 0.66 * smoothstep(0.08, 0.90, armWave * 0.54 + nM.r * 0.46);

  // Subtle vertical height undulation: billows swell UP and dip DOWN across the disc!
  float waveH = (nM.r - 0.42) * baseH * 0.55 + sin(phi * 3.0 + logR * 2.2) * baseH * 0.14;
  float hEnv = baseH * (0.64 + 1.05 * nM.r + 0.38 * nM.b);
  float yRel = pos.y - waveH * 0.45;
  float yNorm = abs(yRel) / max(0.32, hEnv);
  float ceiling = 1.0 - smoothstep(DISC_MAX_H * 0.64, DISC_MAX_H, ay);

  // Branching vertical wind/corona plumes peeling softly UP and DOWN off spiral ridges!
  float plumeFadeIn = smoothstep(hEnv * 0.38, hEnv * 0.96, ay);
  float plumeEnv = smoothstep(5.5, 16.0, r) * (1.0 - smoothstep(82.0, 148.0, r)) * ceiling * plumeFadeIn;
  float plumeBody = 0.0;
  if (plumeEnv > 0.008) {
    // Plumes curve outward & gently spiral away from the midplane on BOTH faces!
    float rBend = logR - ay * 0.032;
    float pPhi = phi - spin - 2.35 * rBend + ay * 0.065 * ySide;
    vec4 nP = texture(uNoise, vec2(pPhi * (3.0 / TAU), rBend * 0.85 - ay * 0.055 * tAnim * 0.02));
    float tuft = smoothstep(0.38, 0.84, nP.r * 0.55 + nP.g * 0.45);
    float riseFade = exp(-max(0.0, ay - hEnv * 0.48) / max(2.4, 0.105 * r));
    plumeBody = plumeEnv * tuft * riseFade * (0.45 + 0.55 * arms) * 0.54;
  }

  float mainVert = exp(-yNorm * yNorm * 1.85) * (1.0 - smoothstep(0.95, 1.65, yNorm));
  if (mainVert < 0.008 && plumeBody < 0.008) return;

  // Fast multi-scale turbulence from pre-baked RGBA uNoise (cloud/ridge/curl/grit).
  float lr = logR * 5.0;
  vec4 nF = texture(uNoise, vec2(a * (3.0 / TAU) + (nM.r - 0.5) * 0.24, logR * 1.18 + pos.y * 0.036 + tAnim * 0.008));
  float eddy = 0.45 * nF.r + 0.35 * nM.b + 0.20 * nF.b;
  float cloud = 0.46 * nM.r + 0.34 * nF.r + 0.20 * nF.b;
  float warpA = nF.g;
  float warpB = nF.a;

  float ragged = smoothstep(4.5, 48.0, r);
  float fil = lr + (0.24 + 0.40 * ragged) * (eddy - 0.5) + 0.20 * (warpA - 0.5) + 0.10 * (warpB - 0.5);

  // 1 isotropic noise3() filigree pass + gated fine silk pass (zero atan seams!).
  float n0 = noise3(vec3(d * 1.85, fil * 5.0 + tAnim * 0.012));
  float s0 = max(0.0, 1.0 - abs(n0 * 2.0 - 1.0));
  float s02 = s0 * s0;
  float f0 = s02 * s02;
  float f1b = clamp(nF.g * 0.62 + nM.g * 0.38, 0.0, 1.0);
  float f1 = f1b * f1b;
  float f2 = 0.0;
  if (mainVert > 0.16 && foot < r * 0.045) {
    float aaFade = 1.0 - smoothstep(0.10, 0.52, foot / max(1.0, r * 0.085));
    float n2 = noise3(vec3(d * 3.4 + (nF.g - 0.5) * 0.65, fil * 13.5 - tAnim * 0.020));
    float s2 = max(0.0, 1.0 - abs(n2 * 2.0 - 1.0));
    float s22 = s2 * s2;
    f2 = s22 * s22 * s22 * aaFade;
  }

  float fibers = f0 * 0.46 + f1 * 0.44 + f2 * 0.38;
  float strands = 0.22 + fibers * 0.42 + 0.22 * (eddy * 0.6 + warpA * 0.4 - 0.5);

  // Deep smoky bronze dust clumps carving dramatic physical valleys & mass!
  float cval = cloud + 0.20 * (eddy - 0.5) + 0.14 * (nM.r - 0.5) - 0.14 * arms;
  float clump = clamp(smoothstep(0.38, 0.68, cval) * smoothstep(4.0, 20.0, r) * (0.55 + 0.45 * smoothstep(-0.2, 0.8, yRel)), 0.0, 0.88);

  float inner = smoothstep(DISC_IN, DISC_IN + 1.0, r);
  float outer = 1.0 - smoothstep(82.0, DISC_OUT, r + (nM.r - 0.5) * 44.0 + (cloud - 0.5) * 24.0);
  float env = inner * outer * ceiling;

  float mainDens = env * mainVert * (0.22 + 0.78 * smoothstep(0.08, 0.84, nM.r * 0.52 + cloud * 0.48));
  dens = mainDens + env * plumeBody * 0.74;
  clumpOut = clump;

  // Relativistic Doppler beaming (fast quadratic replacing pow).
  vec3 tanVel = normalize(vec3(-pos.z, 0.0, pos.x));
  float vel = dot(tanVel, normalize(ro - pos + vec3(1e-6)));
  float dBase = clamp(1.0 + vel * 0.40 * inversesqrt(max(2.0, r * 0.6)), 0.66, 1.42);
  float dop = dBase * dBase;

  float rRatio = 3.8 / max(2.4, r);
  float rNorm = sqrt(clamp(rRatio, 0.0, 1.0));
  float coreBlue = 1.0 - smoothstep(3.0, 22.0, r);
  float heat = (0.18 + 2.45 * rRatio * sqrt(rRatio) + 0.46 * exp(-r * 0.015)) * dop;
  float temp = clamp(rNorm * 1.10 + 0.34 * (strands - 0.48) + 0.14 * (eddy - 0.5) - 0.40 * clump + 0.12 * (f0 - 0.25) - 0.16 * (1.0 - arms), 0.0, 1.0);

  float emission = exp2((strands - 0.46) * 5.6 + (eddy - 0.5) * 2.4 + ragged * (warpB - 0.5) * 2.0) * (1.0 - 0.70 * clump);
  float corona = exp(-max(0.0, r - DISC_IN) * 0.18) * (0.6 + 0.4 * eddy);

  vec3 paint = qPlasmaPalette(temp, coreBlue);
  vec3 rad = paint * heat * min(emission, 4.4) * 1.14 + mix(vec3(1.0, 0.90, 0.74), vec3(0.86, 0.94, 1.15), coreBlue) * corona * 0.88;

  // Chromatic dust extinction gives towering clouds authentic heavy mass without crushing to pitch black.
  rad = mix(rad, paint * 0.18 * heat + vec3(0.018, 0.012, 0.008), clump * 0.74);
  rad *= exp(-vec3(1.05, 1.27, 1.43) * (clump * 0.40 * ragged));

  // Branching vertical plumes catch delicate muted champagne/copper backlighting from the core!
  vec3 plumeCol = mix(vec3(0.32, 0.19, 0.12), vec3(0.86, 0.68, 0.48), clamp(eddy * 0.8 + 0.25, 0.0, 1.0)) * (0.38 + 1.25 * exp(-r * 0.025));
  rad = mix(rad, plumeCol, clamp(plumeBody * 1.35 / max(0.08, dens), 0.0, 0.65));

  float rDiff = (cval - 0.44) * 15.38;
  float rim = exp(-rDiff * rDiff);
  rad += vec3(0.92, 0.48, 0.22) * rim * env * (0.35 + 0.65 * smoothstep(0.3, 0.7, eddy)) * 0.26 * arms;

  emit = rad / (1.0 + 0.18 * rad.r);
}

// Single inward density tap toward the blinding core lights the inner-facing slopes
// of billowing 3D clouds & rising tendrils -> massive, heavy sculptural volume!
float coreLight(vec3 p, float r, float phi, float tAnim, float baseD) {
  float dr = clamp(r * 0.085, 0.55, 8.0);
  float ri = max(DISC_IN, r - dr);
  float logR = log(max(1.05, ri));
  float a = phi - tAnim * 0.015 - 2.35 * logR + p.y * 0.019;
  vec4 nI = texture(uNoise, vec2(a * (2.0 / TAU), logR * 0.50 - tAnim * 0.004 + p.y * 0.01));
  float hEnv = discBaseH(ri) * (0.64 + 1.05 * nI.r);
  float yN = abs(p.y) / max(0.32, hEnv);
  float dIn = exp(-yN * yN * 1.85) * (0.22 + 0.78 * nI.r);
  return clamp(0.42 + (baseD - dIn * 0.85) * 1.95, 0.16, 2.05);
}

float jetRadius(float ay, float tAnim, float jetSign) {
  float base = 0.72 + 0.088 * ay + 0.00086 * ay * ay;
  float pinch = 1.0 + 0.10 * sin(ay * 0.072 - tAnim * 0.55 + jetSign * 1.1)
                    + 0.05 * sin(ay * 0.16 - tAnim * 0.95);
  return base * pinch;
}

vec2 jetCenter(float ay, float tAnim, float jetSign) {
  float sway = smoothstep(8.0, 110.0, ay) * 1.85;
  return vec2(
    sin(ay * 0.042 - tAnim * 0.32 + jetSign) * sway,
    cos(ay * 0.036 - tAnim * 0.28 + jetSign * 1.7) * sway * 0.85
  );
}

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

  float edgeNoise = (nA.r - 0.5) * 0.62 + (nB.b - 0.5) * 0.42 + (nC.g - 0.5) * 0.24;
  float rWarped = max(0.0, rn + edgeNoise * (0.48 + 0.35 * smoothstep(10.0, 90.0, ay)));

  float spineW = mix(0.14, 0.28, smoothstep(6.0, 110.0, ay));
  float spine = exp(-(rn * rn) / (spineW * spineW)) * (0.48 + 0.92 * pow(clamp(nB.g * 0.55 + nC.g * 0.50, 0.0, 1.0), 1.5));
  float fil = pow(clamp(nA.g * 0.44 + nB.g * 0.46 + nC.g * 0.38, 0.0, 1.0), 2.1);
  float hollow = 0.28 + 0.72 * smoothstep(0.22, 0.78, nA.r * 0.6 + nB.b * 0.4);
  float body = exp(-rWarped * rWarped * 2.15) * hollow;
  float mist = exp(-rWarped * rWarped * 0.92) * (0.15 + 0.55 * nA.b) * (1.0 - smoothstep(0.7, 1.72, rn));
  float kPhase = fract(ay * 0.022 - flow * 0.085 + nA.r * 0.24);
  float knot = pow(max(0.0, 1.0 - abs(kPhase - 0.5) * 3.0), 1.8) * exp(-rn * rn * 2.4) * (0.45 + 0.55 * nB.r);

  float baseFade = smoothstep(1.3, 4.4, ay);
  float distFade = 1.0 - smoothstep(125.0, JET_MAX_Y, ay);
  float basePower = 1.0 + 2.4 * exp(-ay * 0.095);
  float env = baseFade * distFade;

  vec3 cMist  = vec3(0.018, 0.052, 0.095);
  vec3 cTeal  = vec3(0.068, 0.255, 0.375);
  vec3 cIce   = vec3(0.36,  0.62,  0.80);
  vec3 cCore  = vec3(0.98,  1.04,  1.22);

  vec3 col = cMist * mist * 1.15;
  col += mix(cTeal, cIce, fil) * body * (0.55 + fil * 1.95);
  col += mix(cIce, cCore, clamp(spine * 0.8 + knot * 0.6, 0.0, 1.0)) * (spine * 1.35 + knot * 1.15);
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

// True 3D volumetric march through the flared disc + branching vertical plumes
// using cubic midplane step clustering (zero contour slices, unmistakable mass & parallax!).
void marchDisc3D(vec3 ro, vec3 rd, float maxRayT, float footScale, float tAnim, int steps, inout vec3 acc, inout float trans) {
  vec2 slab = hitSlab(ro.y, rd.y, DISC_MAX_H);
  vec2 dSph = hitSphere(ro, rd, DISC_OUT + 8.0);
  if (slab.y <= 0.0 || dSph.y <= 0.0) return;
  float t0 = max(slab.x, dSph.x);
  float t1 = min(min(slab.y, dSph.y), maxRayT);
  if (t1 <= t0) return;

  float span = t1 - t0;
  float dtBase = span / float(steps);
  float invS = 1.0 / float(steps);
  for (int i = 0; i < 34; i++) {
    if (i >= steps || trans < 0.025) break;
    float u = (float(i) + 0.5) * invS;
    float u2 = u * 2.0 - 1.0;
    float uMid = 0.5 + 0.5 * (u2 * 0.62 + u2 * u2 * u2 * 0.38);
    float wStep = dtBase * (0.62 + 1.14 * u2 * u2);
    float t = t0 + span * uMid;
    vec3 p = ro + rd * t;
    float r = length(p.xz);
    if (r > DISC_IN && r < DISC_OUT) {
      float dens, clump, phi; vec3 emit;
      evalVolume(p, r, t * footScale, tAnim, ro, dens, emit, clump, phi);
      if (dens > 0.008) {
        float light = coreLight(p, r, phi, tAnim, dens);
        float sigma = mix(0.34, 0.16, smoothstep(10.0, 160.0, r));
        float a = 1.0 - exp(-dens * wStep * sigma);
        acc += emit * light * (trans * a);
        trans *= 1.0 - a * 0.90;
      }
    }
  }
}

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
      float hMax = mix(9.0, 38.0, smoothstep(0.0, 0.65, uR)) * (0.48 + 0.92 * nA.r);
      float yNorm = abs(p.y) / max(3.5, hMax);
      if (yNorm < 1.15) {
        float radialEnv = smoothstep(0.0, 0.25, uR) * (1.0 - smoothstep(0.68, 1.0, uR));
        float vertEnv = 1.0 - smoothstep(0.22, 1.10, yNorm);
        float clump = smoothstep(0.36, 0.85, nA.r * 0.58 + nB.b * 0.42);
        float dens = radialEnv * vertEnv * clump * 0.80;
        if (dens > 0.008) {
          float innerFace = exp(-uR * 5.0);
          float rimEdge = pow(clamp(nB.g * 0.62 + nA.g * 0.38, 0.0, 1.0), 2.1) * (1.0 - smoothstep(0.45, 0.90, clump));
          float shade = mix(0.010, 0.030, nA.b);
          vec3 bodyCol = vec3(shade, shade * 0.66, shade * 0.45);
          vec3 rimCol = vec3(0.62, 0.34, 0.16) * (innerFace * 0.72 + rimEdge * 0.62) * (1.0 - smoothstep(0.55, 1.0, uR));
          vec3 jetKiss = vec3(0.06, 0.16, 0.26) * smoothstep(0.55, 1.0, yNorm) * exp(-uR * 3.0) * 0.26;
          float a = 1.0 - exp(-dens * dt * 0.025);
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

  float tAnim = time * (reduced > 0.5 ? 0.14 : 0.72);
  float footScale = 2.0 * plane.x / 1920.0;
  int qDisc = uQuality > 4.5 ? 20 : uQuality > 3.2 ? 16 : 12;
  int qJet  = uQuality > 4.5 ? 16 : uQuality > 3.2 ? 12 : 10;
  int qTor  = uQuality > 4.5 ? 8 : uQuality > 3.2 ? 6 : 5;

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
    int gSteps = uQuality > 4.5 ? 28 : 22;
    for (int i = 0; i < 28; i++) {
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
        if (cr > DISC_IN && cr < 22.0) {
          float farWeight = smoothstep(-2.0, 2.5, dot(cp - ro, rd) - dot(-ro, rd));
          float archMask = farWeight * smoothstep(crit * 0.96, crit * 1.24, b) * lensBlend * (1.0 - smoothstep(9.0, 22.0, cr));
          if (archMask > 0.005) {
            float ld, lc, lphi; vec3 le;
            evalVolume(cp, cr, totalT * footScale, tAnim, ro, ld, le, lc, lphi);
            float la = clamp(ld * archMask, 0.0, 1.0) * (1.0 - lensedAlpha);
            lensedArc += le * la * 1.1;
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

  vec2 torusBounds = hitSlab(ro.y, rd.y, 40.0);
  vec2 tSph = hitSphere(ro, rd, TORUS_OUT + 8.0);
  if (torusBounds.y > 0.0 && tSph.y > 0.0) {
    torusBounds = vec2(max(torusBounds.x, tSph.x), min(torusBounds.y, tSph.y));
    if (torusBounds.y <= torusBounds.x) torusBounds = vec2(-1.0);
  } else {
    torusBounds = vec2(-1.0);
  }

  float nearSign = ro.y >= 0.0 ? 1.0 : -1.0;
  float farSign = -nearSign;

  float coreGlare = exp(-b * 0.032);
  vec3 bg = sampleSky(skyRay, mix(0.95, 0.24, coreGlare));
  float band = exp(-abs(rd.y) * 9.0);
  bg += vec3(0.016, 0.012, 0.009) * band * 0.35;

  vec3 col = vec3(0.0);
  float trans = 1.0;

  if (torusBounds.y > 0.0 && torusBounds.x < min(tCore, maxRayT)) {
    float tf1 = min(torusBounds.y, max(0.0, tCore - 40.0));
    if (tf1 > torusBounds.x) marchTorus(ro, rd, torusBounds.x, tf1, tAnim, max(4, qTor / 2), col, trans);
  }

  marchJetCone(ro, rd, nearSign, maxRayT, tAnim, qJet, col, trans, 0.0);
  marchDisc3D(ro, rd, maxRayT, footScale, tAnim, qDisc, col, trans);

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

  if (!hitBH) {
    marchJetCone(ro, rd, farSign, maxRayT, tAnim, qJet, col, trans, 0.30);
  }

  if (!hitBH && torusBounds.y > 0.0) {
    marchTorus(ro, rd, max(torusBounds.x, tCore * 0.38), torusBounds.y, tAnim, qTor, col, trans);
  }

  if (!hitBH) {
    float halo = exp(-max(0.0, b - crit) * 0.09) * 0.11 + exp(-b * 0.025) * 0.028;
    vec3 haloCol = mix(vec3(0.76, 0.50, 0.28), vec3(0.42, 0.64, 0.82), smoothstep(0.08, 0.62, abs(rd.y)));
    col += haloCol * halo * (0.45 + 0.55 * trans);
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
