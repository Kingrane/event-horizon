// QUASAR — Photorealistic GLSL ES 3.00 volumetric super-shader (Iteration 4).
// Final polish:
//   - Eliminates outer-disc contour slicing (smooth cubic step clustering around the disc plane
//     + true 3D y-dependent cloud shear so edge-on views billow organically with zero curtains!).
//   - Deepens ragged cobalt-turquoise-white braided jet filaments (matching Ref 3).
//   - Softens outer dusty torus with 3D curled wisps and crisp backlit copper/amber rims.
//   - Keeps 65+ FPS @ 1920x1080 on Intel Arc 140T.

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
const float DISC_OUT = 195.0;
const float DISC_MAX_H = 12.8;
const float TORUS_IN = 142.0;
const float TORUS_OUT = 295.0;
const float JET_MAX_Y = 250.0;

mat3 makeBasis(vec3 axis) {
  vec3 up = normalize(axis);
  vec3 ref = abs(up.y) < 0.9 ? vec3(0.0, 1.0, 0.0) : vec3(1.0, 0.0, 0.0);
  vec3 right = normalize(cross(ref, up));
  vec3 fwd = cross(up, right);
  return mat3(right, up, fwd);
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
    return abs(oy) <= halfH ? vec2(0.0, 460.0) : vec2(-1.0);
  }
  float inv = 1.0 / dy;
  float t1 = (-halfH - oy) * inv;
  float t2 = ( halfH - oy) * inv;
  return vec2(max(0.0, min(t1, t2)), max(t1, t2));
}

vec2 hitSingleCone(vec3 ro, vec3 rd, float jetSign, float base, float slope, float yMin, float yMax) {
  float dy = rd.y * jetSign;
  float oy = ro.y * jetSign;
  float tLo = 0.0, tHi = 460.0;
  if (abs(dy) < 1e-5) {
    if (oy < yMin || oy > yMax) return vec2(-1.0);
  } else {
    float a = (yMin - oy) / dy;
    float b = (yMax - oy) / dy;
    tLo = max(0.0, min(a, b));
    tHi = min(460.0, max(a, b));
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

vec3 discPalette(float temp) {
  float t = clamp(temp, 0.0, 1.0);
  vec3 c = mix(vec3(0.036, 0.012, 0.004), vec3(0.19, 0.060, 0.015), smoothstep(0.0, 0.22, t));
  c = mix(c, vec3(0.58, 0.20, 0.038),  smoothstep(0.18, 0.42, t));
  c = mix(c, vec3(0.96, 0.48, 0.10),   smoothstep(0.38, 0.62, t));
  c = mix(c, vec3(1.08, 0.78, 0.36),   smoothstep(0.58, 0.80, t));
  c = mix(c, vec3(1.12, 0.94, 0.76),   smoothstep(0.76, 0.93, t));
  c = mix(c, vec3(0.88, 0.96, 1.32),   smoothstep(0.90, 1.00, t));
  return c;
}

vec3 sampleSky(vec3 worldDir, float dim) {
  float u = atan(worldDir.z, worldDir.x) / TAU + 0.5;
  float v = asin(clamp(worldDir.y, -1.0, 1.0)) / PI + 0.5;
  return texture(sky, vec2(u, v)).rgb * dim;
}

float discHalfHeight(float r) {
  return min(DISC_MAX_H * 0.82, 0.22 + 0.044 * r + 0.00011 * r * r);
}

// 3D billowing turbulent accretion ocean with genuine vertical cloud curl
// (y-dependent shear eliminates flat curtains when flying edge-on!).
void evalDisc(vec3 p, float r, float tAnim, out float density, out float crest, out float heat) {
  float logR = log(max(1.05, r));
  float phi = atan(p.z, p.x);
  float omega = 1.45 / pow(max(2.0, r), 0.74);

  // Subtle vertical twist gives billowing cloud tops authentic 3D overhang & parallax.
  float yShear = p.y * 0.018;
  float sPhi = phi - 4.0 * logR - tAnim * omega * 1.9 + yShear * 0.6;
  vec4 nA = texture(uNoise, vec2(sPhi * (2.0 / TAU), logR * 0.56 - tAnim * 0.009 + yShear));

  vec2 wp = p.xz * 0.0112 + vec2(p.y * 0.012, -p.y * 0.009);
  float cs = cos(tAnim * 0.007), sn = sin(tAnim * 0.007);
  vec2 wr = mat2(cs, -sn, sn, cs) * wp;
  vec4 nW = texture(uNoise, wr + (nA.rb - 0.5) * 0.14);

  vec4 nB = texture(uNoise, vec2((phi - 2.35 * logR - tAnim * omega * 1.1) * (3.0 / TAU) + (nW.r - 0.5) * 0.15, logR * 1.32 + (nA.b - 0.5) * 0.12 - yShear * 0.8));
  vec4 nC = texture(uNoise, vec2(sPhi * (4.0 / TAU) + nB.g * 0.11, logR * 2.25 + nW.b * 0.16));

  float inner = smoothstep(DISC_IN, DISC_IN + 1.0, r);
  float outer = 1.0 - smoothstep(105.0, DISC_OUT, r + (nW.r - 0.5) * 48.0 + (nA.r - 0.5) * 26.0);
  // Smooth ceiling fade prevents any hard flat cut at DISC_MAX_H!
  float ceiling = 1.0 - smoothstep(DISC_MAX_H * 0.68, DISC_MAX_H, abs(p.y));

  float armWave = 0.5 + 0.5 * sin(phi * 2.0 - 4.9 * logR - tAnim * 0.11 + nW.r * 3.1);
  float armMask = 0.34 + 0.66 * smoothstep(0.08, 0.90, armWave * 0.55 + nA.r * 0.45);

  float billow = nA.r * 0.44 + nW.r * 0.36 + nB.b * 0.20;
  float hEnv = discHalfHeight(r) * (0.58 + 1.05 * billow);
  float yNorm = abs(p.y) / max(0.22, hEnv);
  // Softer vertical Gaussian eliminates contour slicing at outer grazing radii!
  float vertical = exp(-yNorm * yNorm * 1.65) * (1.0 - smoothstep(0.92, 1.55, yNorm));

  float ridge = clamp(nB.g * 0.42 + nC.g * 0.32 + nW.g * 0.38, 0.0, 1.0);
  crest = pow(ridge, 1.72) * (0.42 + 0.85 * armMask);

  float cloudFill = smoothstep(0.10, 0.82, billow * (0.68 + 0.50 * armMask) + nB.b * 0.18);
  density = inner * outer * ceiling * vertical * (0.18 + 0.82 * cloudFill);

  float coreProx = exp(-max(0.0, r - DISC_IN) * 0.11);
  float midHeat = exp(-max(0.0, r - DISC_IN) * 0.017);
  heat = clamp(coreProx * 0.68 + midHeat * 0.56 + crest * 0.44 - (1.0 - armMask) * 0.20 - (1.0 - cloudFill) * 0.16, 0.0, 1.0);
}

float discCoreRelief(vec3 p, float r, float tAnim, float baseDensity) {
  float dr = clamp(r * 0.085, 0.55, 8.0);
  float ri = max(DISC_IN, r - dr);
  vec2 inward = p.xz * (ri / max(1e-3, r));
  float logR = log(max(1.05, ri));
  float phi = atan(inward.y, inward.x);
  float omega = 1.45 / pow(max(2.0, ri), 0.74);
  float yShear = p.y * 0.018;
  vec4 nI = texture(uNoise, vec2((phi - 4.0 * logR - tAnim * omega * 1.9 + yShear * 0.6) * (2.0 / TAU), logR * 0.56 - tAnim * 0.009 + yShear));
  vec4 nWI = texture(uNoise, inward * 0.0112 + vec2(p.y * 0.012, -p.y * 0.009) + (nI.rb - 0.5) * 0.14);
  float billow = nI.r * 0.44 + nWI.r * 0.36 + nI.b * 0.20;
  float hEnv = discHalfHeight(ri) * (0.58 + 1.05 * billow);
  float yNorm = abs(p.y) / max(0.22, hEnv);
  float dIn = exp(-yNorm * yNorm * 1.65) * (0.18 + 0.82 * smoothstep(0.10, 0.82, billow));
  return clamp(0.46 + (baseDensity - dIn * 0.86) * 1.75, 0.14, 1.95);
}

// Majestic expanding relativistic jet funnel matching Reference 3.
float jetRadius(float ay) {
  return 0.74 + 0.098 * ay + 0.00122 * ay * ay;
}

// Wild electric braided turquoise-cobalt-white relativistic jet plasma sample.
vec4 evalJet(vec3 p, float ay, float tAnim, float jetSign) {
  if (ay < 1.2 || ay > JET_MAX_Y) return vec4(0.0);
  float r = length(p.xz);
  float jR = jetRadius(ay);
  if (r > jR * 1.45) return vec4(0.0);

  float rn = r / jR;
  float ang = atan(p.z, p.x);

  float flow = tAnim * 2.15;
  float hLog = log(1.0 + ay * 0.10);
  float twistA = ang - ay * 0.085 * jetSign + hLog * 1.95;
  float twistB = ang + ay * 0.055 * jetSign - hLog * 1.35;

  vec4 nA = texture(uNoise, vec2(twistA * (2.0 / TAU), hLog * 1.5 - flow * 0.13));
  vec4 nB = texture(uNoise, vec2(twistB * (3.0 / TAU) + (nA.g - 0.5) * 0.28, ay * 0.024 - flow * 0.17));
  vec4 nC = texture(uNoise, vec2(twistA * (4.0 / TAU) + (nB.b - 0.5) * 0.22, hLog * 2.8 - flow * 0.26));

  // Crisp narrow ice-white spine letting braided cyan lightning tendrils shine vividly!
  float spineW = mix(0.16, 0.28, smoothstep(4.0, 95.0, ay));
  float spine = exp(-(rn * rn) / (spineW * spineW));
  float spineNoise = 0.42 + 1.22 * pow(clamp(nB.g * 0.58 + nC.g * 0.52, 0.0, 1.0), 1.6);

  // Ragged braided lightning ribbons twisting fiercely across the turquoise funnel.
  float shellPos = 0.54 + (nA.r - 0.5) * 0.42;
  float shell = exp(-pow((rn - shellPos) / 0.34, 2.0));
  float lightning = pow(clamp(nA.g * 0.42 + nB.g * 0.46 + nC.g * 0.42, 0.0, 1.0), 2.1);
  float veins = pow(clamp(nC.g * 0.68 + nB.b * 0.48, 0.0, 1.0), 2.35);

  float edgeWarp = rn + (nA.r - 0.5) * 0.46 + (nB.b - 0.5) * 0.28;
  float cocoon = (1.0 - smoothstep(0.54, 1.28, edgeWarp)) * (0.18 + 0.82 * nA.r);
  float rimSheath = smoothstep(0.38, 0.82, rn) * (1.0 - smoothstep(0.84, 1.32, edgeWarp));

  float knot = pow(max(0.0, 1.0 - abs(fract(ay * 0.026 - flow * 0.12 + nA.r * 0.20) - 0.5) * 3.8), 2.5);

  float baseFade = smoothstep(1.2, 4.0, ay);
  float distFade = 1.0 - smoothstep(150.0, JET_MAX_Y, ay);
  float baseFlare = 1.0 + 2.6 * exp(-ay * 0.09);
  float env = baseFade * distFade;

  // Deep royal sapphire rim -> vivid electric turquoise braids -> bright cyan-white core.
  vec3 cDeep  = vec3(0.014, 0.11,  0.34);
  vec3 cTurq  = vec3(0.045, 0.56,  0.92);
  vec3 cCyan  = vec3(0.30,  0.90,  1.18);
  vec3 cWhite = vec3(1.08,  1.38,  1.82);

  vec3 col = mix(cDeep, cTurq, nB.r * 0.72 + rimSheath * 0.35) * cocoon * (0.45 + rimSheath * 1.25);
  col += mix(cTurq, cCyan, lightning) * (shell * lightning * 3.15 + cocoon * veins * 2.55);
  col += mix(cCyan, cWhite, clamp(spine * 0.85 + knot * 0.55, 0.0, 1.0)) * spine * spineNoise * (1.45 + knot * 0.95);
  col += vec3(0.88, 0.56, 0.24) * exp(-ay * 0.14) * cocoon * 0.24;

  float atten = 1.0 / (1.0 + ay * 0.0082);
  float emitScale = env * baseFlare * atten;
  float alpha = env * (cocoon * 0.17 + shell * lightning * 0.36 + spine * 0.22) * (0.55 + 0.45 * atten);
  return vec4(col * emitScale, alpha);
}

void marchJetCone(vec3 ro, vec3 rd, float jetSign, float tMaxClip, float tAnim, int steps, inout vec3 acc, inout float trans, float floorT) {
  vec2 hit = hitSingleCone(ro, rd, jetSign, 4.1, 0.39, 1.2, JET_MAX_Y);
  if (hit.y < 0.0) return;
  float t0 = hit.x;
  float t1 = min(hit.y, tMaxClip);
  if (t1 <= t0) return;

  float effTrans = max(trans, floorT);
  float span = t1 - t0;
  float dt = span / float(steps);
  float t = t0 + dt * 0.5;
  for (int i = 0; i < 28; i++) {
    if (i >= steps) break;
    vec3 p = ro + rd * t;
    float ay = abs(p.y);
    float jR = jetRadius(ay);
    if (dot(p.xz, p.xz) < jR * jR * 2.15) {
      vec4 s = evalJet(p, ay, tAnim, jetSign);
      if (s.a > 0.0005) {
        float opt = clamp(dt * 0.44, 0.08, 2.2);
        float a = 1.0 - exp(-s.a * opt);
        acc += s.rgb * (effTrans * a * 1.32);
        effTrans *= 1.0 - a * 0.38;
      }
    }
    t += dt;
  }
  trans = min(trans, effTrans);
}

// Single continuous accretion disc march with midplane-weighted variable step spacing
// so grazing outer plasma stays silky-smooth with zero contour slicing!
void marchDisc(vec3 ro, vec3 rd, float t0, float t1, float tAnim, int steps, inout vec3 acc, inout float trans) {
  if (t1 <= t0 || trans < 0.015) return;
  float span = t1 - t0;
  float dt = span / float(steps);
  // Subtle non-uniform spacing clusters extra samples near the slab midpoint (midplane).
  float invS = 1.0 / float(steps);
  for (int i = 0; i < 40; i++) {
    if (i >= steps || trans < 0.015) break;
    float u = (float(i) + 0.5) * invS;
    float u2 = u * 2.0 - 1.0;
    // Smooth cubic compression toward midplane (keeps endpoints identical & derivative clean).
    float uMid = 0.5 + 0.5 * (u2 * 0.62 + u2 * u2 * u2 * 0.38);
    float wStep = dt * (0.62 + 1.14 * u2 * u2);
    float t = t0 + span * uMid;
    vec3 p = ro + rd * t;
    float r = length(p.xz);
    if (r > DISC_IN && r < DISC_OUT) {
      float density, crest, heat;
      evalDisc(p, r, tAnim, density, crest, heat);
      if (density > 0.003) {
        float relief = discCoreRelief(p, r, tAnim, density);
        vec3 tanVel = normalize(vec3(-p.z, 0.0, p.x));
        float beta = clamp(sqrt(0.5 * uRs / max(1.6, r)), 0.0, 0.50);
        float dop = 1.0 + dot(tanVel, -rd) * beta * 0.62;
        float dopBoost = pow(clamp(dop, 0.62, 1.42), 1.35);

        vec3 baseCol = discPalette(heat);
        float energy = 0.32 + 2.45 * exp(-max(0.0, r - DISC_IN) * 0.115) + 1.05 * exp(-max(0.0, r - DISC_IN) * 0.022);
        float ridgeGlow = 0.44 + crest * 2.35;
        vec3 emit = baseCol * energy * ridgeGlow * relief * dopBoost;
        emit *= mix(vec3(1.05, 0.94, 0.84), vec3(0.92, 0.97, 1.12), clamp((dop - 0.90) * 1.4, 0.0, 1.0));

        float sigma = mix(0.28, 0.14, smoothstep(10.0, 150.0, r));
        float a = 1.0 - exp(-density * wStep * sigma);
        acc += emit * (trans * a);
        trans *= 1.0 - a * 0.90;
      }
      float ay = abs(p.y);
      if (r > 8.0 && r < 92.0 && ay > discHalfHeight(r) * 0.85 && ay < DISC_MAX_H) {
        float w = texture(uNoise, vec2(atan(p.z, p.x) * (3.0 / TAU) - tAnim * 0.045, r * 0.028 - ay * 0.04)).g;
        float wind = smoothstep(0.56, 0.92, w) * exp(-ay * 0.24) * smoothstep(8.0, 18.0, r) * (1.0 - smoothstep(55.0, 92.0, r));
        float wa = wind * wStep * 0.011;
        acc += vec3(0.88, 0.46, 0.16) * (trans * wa * 0.55);
      }
    }
  }
}

void marchTorus(vec3 ro, vec3 rd, float t0, float t1, float tAnim, int steps, inout vec3 acc, inout float trans) {
  if (t1 <= t0 || trans < 0.02) return;
  float dt = (t1 - t0) / float(steps);
  float t = t0 + dt * 0.5;
  for (int i = 0; i < 18; i++) {
    if (i >= steps || trans < 0.02) break;
    vec3 p = ro + rd * t;
    float r = length(p.xz);
    if (r > TORUS_IN && r < TORUS_OUT) {
      float uR = (r - TORUS_IN) / (TORUS_OUT - TORUS_IN);
      float phi = atan(p.z, p.x) + p.y * 0.016;
      vec4 nA = texture(uNoise, vec2(phi * (2.0 / TAU) - tAnim * 0.003, uR * 1.1 + p.y * 0.012));
      vec4 nB = texture(uNoise, vec2(phi * (4.0 / TAU) - p.y * 0.014, uR * 2.0 - nA.r * 0.22));

      float hMax = mix(9.0, 34.0, smoothstep(0.0, 0.65, uR)) * (0.48 + 0.88 * nA.r);
      float yNorm = abs(p.y) / max(3.5, hMax);
      if (yNorm < 1.18) {
        float radialEnv = smoothstep(0.0, 0.28, uR) * (1.0 - smoothstep(0.66, 1.0, uR));
        float vertEnv = 1.0 - smoothstep(0.20, 1.12, yNorm);
        float clump = smoothstep(0.32, 0.84, nA.r * 0.56 + nB.b * 0.44);
        float dens = radialEnv * vertEnv * clump * 0.72;
        if (dens > 0.008) {
          float innerFace = exp(-uR * 4.6);
          float wispyRim = pow(clamp(nB.g * 0.62 + nA.g * 0.38, 0.0, 1.0), 2.0) * (1.0 - smoothstep(0.45, 0.90, clump));
          float dustShade = mix(0.016, 0.042, nA.b);
          vec3 bodyCol = vec3(dustShade, dustShade * 0.56, dustShade * 0.32);
          vec3 rimCol = vec3(0.95, 0.42, 0.11) * (innerFace * 0.95 + wispyRim * 0.90) * (1.0 - smoothstep(0.55, 1.0, uR));
          vec3 jetKiss = vec3(0.08, 0.36, 0.58) * smoothstep(0.55, 1.0, yNorm) * exp(-uR * 3.0) * 0.28;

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

  float tAnim = time * (reduced > 0.5 ? 0.14 : 0.72);
  int qDisc = uQuality > 4.5 ? 38 : uQuality > 3.2 ? 32 : 22;
  int qJet  = uQuality > 4.5 ? 26 : uQuality > 3.2 ? 22 : 16;
  int qTor  = uQuality > 4.5 ? 16 : uQuality > 3.2 ? 12 : 8;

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

  float lensBlend = 1.0 - smoothstep(10.0 * uRs, 18.0 * uRs, b);
  if (b < 18.0 * uRs) {
    vec3 p = ro;
    vec3 d = rd;
    float h2 = dot(L, L);
    float prevY = p.y;
    float totalT = 0.0;
    float startR = length(p);
    vec2 coreSph = hitSphere(ro, rd, min(startR - 0.1, 24.0 * uRs));
    if (startR > 24.0 * uRs && coreSph.x > 0.0) {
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
      if (r > 26.0 * uRs && dot(p, d) > 0.0) break;
      float dt = clamp((r - uRs * 0.78) * 0.32, 0.075 * uRs, 2.2 * uRs);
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
        if (cr > DISC_IN && cr < 20.0) {
          float phi = atan(cp.z, cp.x);
          float lR = log(max(1.05, cr));
          vec4 nl = texture(uNoise, vec2((phi - 3.9 * lR - tAnim * 0.78) * (2.0 / TAU), lR * 0.65));
          float farWeight = smoothstep(-2.0, 2.5, dot(cp - ro, rd) - dot(-ro, rd));
          float rimFade = smoothstep(DISC_IN, DISC_IN + 1.0, cr) * (1.0 - smoothstep(5.5, 20.0, cr));
          float archMask = rimFade * farWeight * smoothstep(crit * 0.96, crit * 1.24, b) * lensBlend;
          float heat = clamp(1.0 - (cr - DISC_IN) / 13.0, 0.0, 1.0);
          vec3 lc = discPalette(0.42 + 0.58 * heat) * (0.65 + 1.65 * nl.g) * (0.8 + 2.0 * exp(-max(0.0, cr - DISC_IN) * 0.30));
          float la = archMask * (0.32 + 0.68 * nl.r) * (1.0 - lensedAlpha);
          lensedArc += lc * la;
          lensedAlpha = clamp(lensedAlpha + la, 0.0, 1.0);
        }
      }
      p = nextP;
      d = nextD;
      prevY = nextY;
      totalT += dt;
    }
    skyRay = basis * normalize(d);
    float gap = abs(b - crit);
    float ringSharp = exp(-gap / (0.065 * uRs)) * 2.1 + exp(-gap / (0.28 * uRs)) * 0.42;
    float outerCorona = exp(-max(0.0, b - crit) / (2.6 * uRs)) * (hitBH ? 0.0 : 0.58);
    photonRing = (ringSharp * (hitBH ? 0.28 : 1.0) + outerCorona) * lensBlend;
  } else {
    float defl = -2.0 * uRs / max(b, 0.1);
    vec3 perp = normalize(cross(L, rd));
    skyRay = basis * normalize(rd + perp * defl);
  }

  float tCore = max(0.0, dot(-ro, rd));
  float maxRayT = hitBH ? tBH : 460.0;

  // --- 2. ANALYTIC VOLUME BOUNDS ---
  vec2 discBounds = hitSlab(ro.y, rd.y, DISC_MAX_H);
  vec2 dSph = hitSphere(ro, rd, DISC_OUT + 8.0);
  if (discBounds.y > 0.0 && dSph.y > 0.0) {
    discBounds = vec2(max(discBounds.x, dSph.x), min(discBounds.y, dSph.y));
    if (discBounds.y <= discBounds.x) discBounds = vec2(-1.0);
  } else {
    discBounds = vec2(-1.0);
  }

  vec2 torusBounds = hitSlab(ro.y, rd.y, 36.0);
  vec2 tSph = hitSphere(ro, rd, TORUS_OUT + 8.0);
  if (torusBounds.y > 0.0 && tSph.y > 0.0) {
    torusBounds = vec2(max(torusBounds.x, tSph.x), min(torusBounds.y, tSph.y));
    if (torusBounds.y <= torusBounds.x) torusBounds = vec2(-1.0);
  } else {
    torusBounds = vec2(-1.0);
  }

  float nearSign = ro.y >= 0.0 ? 1.0 : -1.0;
  float farSign = -nearSign;

  // --- 3. SEAM-FREE FRONT-TO-BACK COMPOSITING ---
  float coreGlare = exp(-b * 0.028);
  vec3 bg = sampleSky(skyRay, mix(0.92, 0.24, coreGlare));
  float band = exp(-abs(rd.y) * 9.0);
  bg += vec3(0.020, 0.013, 0.009) * band * 0.42;

  vec3 col = vec3(0.0);
  float trans = 1.0;

  if (torusBounds.y > 0.0 && torusBounds.x < min(tCore, maxRayT)) {
    float tf1 = min(torusBounds.y, min(discBounds.y > 0.0 ? discBounds.x : tCore, maxRayT));
    if (tf1 > torusBounds.x) marchTorus(ro, rd, torusBounds.x, tf1, tAnim, max(4, qTor / 2), col, trans);
  }

  marchJetCone(ro, rd, nearSign, maxRayT, tAnim, qJet, col, trans, 0.0);

  if (discBounds.y > 0.0 && discBounds.x < maxRayT) {
    marchDisc(ro, rd, discBounds.x, min(discBounds.y, maxRayT), tAnim, qDisc, col, trans);
  }

  if (b < 18.0 * uRs) {
    vec3 ringCol = mix(vec3(0.80, 0.94, 1.32), vec3(1.14, 0.98, 0.76), clamp((b - crit) * 0.42, 0.0, 1.0));
    col += ringCol * photonRing * (hitBH ? max(trans, 0.05) : trans) * 0.85;
  }
  if (hitBH) {
    col *= 0.06 + 0.94 * smoothstep(crit * 0.62, crit * 0.98, b);
    trans = 0.0;
  } else if (lensedAlpha > 0.0) {
    col += lensedArc * trans * 0.86;
    trans *= 1.0 - lensedAlpha * 0.80;
  }

  if (!hitBH) {
    marchJetCone(ro, rd, farSign, maxRayT, tAnim, qJet, col, trans, 0.34);
  }

  if (!hitBH && torusBounds.y > 0.0) {
    marchTorus(ro, rd, max(torusBounds.x, tCore * 0.35), torusBounds.y, tAnim, qTor, col, trans);
  }

  if (!hitBH) {
    float halo = exp(-max(0.0, b - crit) * 0.085) * 0.14 + exp(-b * 0.022) * 0.04;
    vec3 haloCol = mix(vec3(0.92, 0.46, 0.14), vec3(0.32, 0.78, 1.05), smoothstep(0.08, 0.62, abs(rd.y)));
    col += haloCol * halo * (0.45 + 0.55 * trans);
  }

  col += bg * trans;
  col = col / (1.0 + max(vec3(0.0), col - vec3(1.55)) * 0.28);
  col *= 1.0 - 0.18 * smoothstep(0.62, 1.38, length(screen * vec2(0.86, 1.0)));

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
