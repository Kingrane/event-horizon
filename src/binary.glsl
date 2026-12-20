// BINARY (09.3) — Joint Two-Body Supermassive Black Hole Geodesic Raymarcher (GLSL ES 3.00).
// NOT two overlapping shaders: every single light ray integrates the COMBINED gravitational
// acceleration of BOTH black holes simultaneously via unnormalized RK2:
//   acc = -1.5 * rs1 * |p1 x d|^2 * p1 / |p1|^5  -  1.5 * rs2 * |p2 x d|^2 * p2 / |p2|^5
// Produces authentic mutual lensing, warped secondary shadows, tilted individual mini-discs,
// a glowing tidal mass-transfer bridge, and a sweeping circumbinary outer disc in a refined
// pearl-white / silver / champagne / gold / copper palette!

in vec2 uv0;
out vec4 fragColor;

uniform sampler2D uNoise;
uniform sampler2D sky;
uniform mat3 frame;
uniform vec2 plane;
uniform vec3 eye;
uniform vec3 uAxis, uBhA, uBhB;
uniform float uRs1, uRs2, time, reduced, uQuality, uCamNear, uCamFar;

const float OUTER_IN = 12.6;
const float OUTER_OUT = 52.0;

mat3 makeBasis(vec3 axis) {
  vec3 up = normalize(axis);
  vec3 ref = abs(up.y) < 0.9 ? vec3(0.0, 1.0, 0.0) : vec3(1.0, 0.0, 0.0);
  vec3 right = normalize(cross(ref, up));
  vec3 fwd = cross(up, right);
  return mat3(right, up, fwd);
}

// Fast 3-octave noise matching src/space.glsl detail().
float bDetail(vec3 p) {
  float n = 0.54 * noise3(p);
  p = p.yzx * 2.08 + vec3(3.1, -1.7, 5.3);
  n += 0.265 * noise3(p);
  p = p.yzx * 2.08 + vec3(3.1, -1.7, 5.3);
  return n + 0.13 * noise3(p) + 0.056;
}

// Refined BINARY palette: smoked bronze -> muted copper -> champagne gold -> silver -> pearl white!
vec3 binaryPalette(float t, float silverMix) {
  t = clamp(t, 0.0, 1.0);
  vec3 c = mix(vec3(0.018, 0.014, 0.012), vec3(0.095, 0.060, 0.036), smoothstep(0.0, 0.16, t));
  c = mix(c, vec3(0.26, 0.16, 0.095), smoothstep(0.14, 0.34, t));
  c = mix(c, vec3(0.56, 0.38, 0.22),  smoothstep(0.32, 0.54, t));
  c = mix(c, vec3(0.84, 0.68, 0.48),  smoothstep(0.52, 0.74, t));
  c = mix(c, vec3(0.95, 0.90, 0.82),  smoothstep(0.72, 0.90, t));
  c = mix(c, vec3(0.98, 0.98, 1.02),  smoothstep(0.88, 1.00, t));
  // Cool platinum-silver sheen distinguishes the binary system from the primary BH.
  vec3 silver = mix(vec3(0.06, 0.065, 0.08), vec3(0.95, 0.96, 1.04), t);
  return mix(c, silver, silverMix * 0.42);
}

vec3 sampleSky(vec3 worldDir) {
  float u = atan(worldDir.z, worldDir.x) / TAU + 0.5;
  float v = asin(clamp(worldDir.y, -1.0, 1.0)) / PI + 0.5;
  return texture(sky, vec2(u, v)).rgb * 0.92;
}

// Joint two-body relativistic geodesic acceleration (unnormalized direction d).
vec3 twoBodyAccel(vec3 p, vec3 d) {
  vec3 p1 = p - uBhA;
  float r1 = length(p1);
  vec3 L1 = cross(p1, d);
  float h1 = dot(L1, L1);
  float inv1 = 1.0 / max(1e-5, r1 * r1 * r1 * r1 * r1);

  vec3 p2 = p - uBhB;
  float r2 = length(p2);
  vec3 L2 = cross(p2, d);
  float h2 = dot(L2, L2);
  float inv2 = 1.0 / max(1e-5, r2 * r2 * r2 * r2 * r2);

  return -1.5 * uRs1 * h1 * p1 * inv1 - 1.5 * uRs2 * h2 * p2 * inv2;
}

// Evaluates a razor-sharp Keplerian mini-disc around either black hole.
vec4 evalMiniDisc(vec3 cp, vec3 bhPos, float rs, float maxR, float silverMix, vec3 nrm, vec3 rd, float tAnim, float spinDir) {
  vec3 rel = cp - bhPos;
  float r = length(rel);
  float rMin = rs * 1.48;
  if (r < rMin || r > maxR) return vec4(0.0);

  vec3 t1 = normalize(abs(nrm.x) < 0.8 ? cross(nrm, vec3(1.0, 0.0, 0.0)) : cross(nrm, vec3(0.0, 0.0, 1.0)));
  vec3 t2 = cross(nrm, t1);
  float x = dot(rel, t1), z = dot(rel, t2);
  float phi = atan(z, x);
  float rn = r / rs;
  float omega = 1.35 / pow(max(1.2, rn), 1.35);
  float a = phi - tAnim * omega * spinDir - 2.6 * log(max(1.05, rn));
  vec2 d = vec2(cos(a), sin(a));

  float eddy = bDetail(vec3(d * 2.2, rn * 1.45 - tAnim * 0.14));
  float fil = noise3(vec3(d * 4.5 + eddy, rn * 5.8 - tAnim * 0.28));
  float fine = noise3(vec3(d * 8.5 + fil, rn * 14.0));
  float fibers = pow(1.0 - abs(fil * 2.0 - 1.0), 3.0) * 0.58 + pow(1.0 - abs(fine * 2.0 - 1.0), 5.0) * 0.42;

  float edge = smoothstep(rMin, rMin + rs * 0.42, r) * (1.0 - smoothstep(maxR * 0.62, maxR, r + (eddy - 0.5) * rs * 1.1));
  // Subtle relativistic Doppler beaming across the spinning mini-disc.
  vec3 tanVel = normalize(cross(nrm, rel));
  float dop = pow(clamp(1.0 + dot(tanVel, -rd) * 0.52 / sqrt(max(1.5, rn)), 0.58, 1.52), 1.85);
  float heat = pow(2.4 / max(1.5, rn), 1.35) * dop;
  float temp = clamp(sqrt(heat) * 0.88 + 0.36 * (fibers - 0.45) + 0.16 * (eddy - 0.5), 0.0, 1.0);

  vec3 col = binaryPalette(temp, silverMix) * heat * (0.48 + 1.85 * fibers + 0.55 * eddy);
  // Bright tidal rim where the mini-disc is heated by its companion's gravity!
  float rim = smoothstep(maxR * 0.72, maxR * 0.94, r) * (1.0 - smoothstep(maxR * 0.94, maxR, r));
  col += mix(vec3(0.95, 0.80, 0.58), vec3(0.88, 0.94, 1.08), silverMix) * rim * 0.45 * eddy;
  float alpha = clamp(edge * (0.28 + 0.72 * clamp(eddy * 0.5 + fibers * 0.65, 0.0, 1.0)), 0.0, 0.94);
  return vec4(col / (1.0 + 0.18 * col.r), alpha);
}

// Evaluates the vast circumbinary outer disc with an evacuated tidal cavity,
// m = 2 spiral density waves locked to the orbiting pair, and crisp filigree!
vec4 evalOuterDisc(vec3 cp, float tAnim, float pairAngle, vec3 ro, vec3 rd) {
  float r = length(cp.xz);
  if (r < OUTER_IN || r > OUTER_OUT) return vec4(0.0);

  float phi = atan(cp.z, cp.x);
  float logR = log(max(1.1, r));
  // Rotating m=2 spiral arms driven directly by the orbiting binary's torque!
  float relPhi = phi - pairAngle;
  float m2 = 0.5 + 0.5 * cos(relPhi * 2.0 - 5.2 * logR);
  float a = phi - tAnim * 0.085 - 2.9 * logR;
  vec2 d = vec2(cos(a), sin(a));

  float macro = texture(uNoise, vec2(a * (2.0 / TAU), logR * 0.65 - tAnim * 0.015)).r;
  float arms = 0.30 + 0.70 * smoothstep(0.14, 0.92, m2 * 0.58 + macro * 0.42);
  float eddy = bDetail(vec3(d * 1.9, logR * 4.4 + tAnim * 0.025));
  float fil = noise3(vec3(d * 3.1 + eddy * 0.9, logR * 18.0 - tAnim * 0.05));
  float fine = noise3(vec3(d * 5.8 + fil * 0.8, logR * 42.0 + tAnim * 0.08));
  float fibers = pow(1.0 - abs(fil * 2.0 - 1.0), 4.0) * 0.56 + pow(1.0 - abs(fine * 2.0 - 1.0), 7.0) * 0.44;

  // Inner tidal cavity wall blazes hottest where the orbiting BHs shock the rim!
  float innerWall = exp(-max(0.0, r - OUTER_IN) * 0.34) * (0.65 + 0.85 * m2);
  float inner = smoothstep(OUTER_IN, OUTER_IN + 2.4, r + (macro - 0.5) * 2.8);
  float outer = 1.0 - smoothstep(29.0, OUTER_OUT, r + (macro - 0.5) * 14.0);
  float edge = inner * outer;

  vec3 tanVel = normalize(vec3(-cp.z, 0.0, cp.x));
  float dop = pow(clamp(1.0 + dot(tanVel, -rd) * 0.38 / sqrt(max(2.0, r * 0.3)), 0.70, 1.38), 1.65);

  float clump = smoothstep(0.36, 0.68, eddy + 0.16 * (macro - 0.5) - 0.16 * arms);
  float heat = (0.14 + 0.78 * exp(-max(0.0, r - OUTER_IN) * 0.068) + innerWall * 0.92) * dop;
  float temp = clamp(0.22 + heat * 0.58 + 0.32 * (fibers - 0.45) - 0.32 * clump, 0.0, 1.0);

  vec3 col = binaryPalette(temp, 0.18 + 0.32 * innerWall) * heat * (0.38 + 1.95 * fibers) * (0.35 + 0.65 * arms);
  col = mix(col, col * 0.14 + vec3(0.012, 0.009, 0.007), clump * 0.72);
  // Subtle chromatic smoke absorption.
  col *= exp(-vec3(1.0, 1.18, 1.35) * clump * 0.38);

  float alpha = clamp(edge * (0.16 + 0.55 * clamp(fibers * 0.7 + arms * 0.35, 0.0, 1.0) + 0.35 * clump), 0.0, 0.88);
  return vec4(col / (1.0 + 0.18 * col.r), alpha);
}

// Luminous S-curved tidal mass-transfer bridge streaming between BH-A, BH-B and the outer rim!
vec4 evalBridge(vec3 p, float tAnim) {
  vec3 ab = uBhB - uBhA;
  float abLen = max(0.1, length(ab));
  vec3 abDir = ab / abLen;
  vec3 perp = normalize(vec3(-abDir.z, 0.0, abDir.x));
  float u = dot(p - uBhA, abDir) / abLen;
  if (u < 0.08 || u > 0.92) return vec4(0.0);

  // Luminous S-curved tidal stream plus slightly wider wispy plasma envelope.
  float curve = sin((u - 0.5) * PI * 2.0) * 1.35;
  vec3 center = mix(uBhA, uBhB, u) + perp * curve;
  vec3 delta = p - center;
  float yDist = abs(delta.y);
  float xzDist = length(delta.xz);
  float w = 0.72 + 1.05 * sin(u * PI);
  if (xzDist > w * 2.1 || yDist > 1.75) return vec4(0.0);

  float streamN = texture(uNoise, vec2(u * 2.8 - tAnim * 0.36, (dot(delta, perp) / max(0.2, w)) * 0.45 + 0.5)).g;
  float streamB = texture(uNoise, vec2(u * 5.2 - tAnim * 0.52, (dot(delta, perp) / max(0.2, w)) * 0.9 + 0.2)).r;
  float env = exp(-(xzDist * xzDist) / (w * w * 0.62)) * exp(-yDist * yDist * 2.1);
  float fil = pow(clamp(streamN * 0.65 + streamB * 0.45, 0.0, 1.0), 1.4);
  float endFade = smoothstep(0.05, 0.22, u) * (1.0 - smoothstep(0.78, 0.95, u));
  // Brightest heated shock at the L1 waist where the two tidal streams collide!
  float l1Hot = 0.85 + 1.45 * exp(-pow((u - 0.56) / 0.16, 2.0));
  float dens = env * endFade * (0.36 + 0.92 * fil);
  vec3 col = mix(vec3(0.74, 0.52, 0.32), vec3(1.00, 0.96, 0.90), clamp(fil * 0.78 + (l1Hot - 0.85) * 0.45, 0.0, 1.0)) * l1Hot * 1.42;
  return vec4(col * dens, clamp(dens * 0.68, 0.0, 0.78));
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
  vec3 bhA = invBasis * uBhA;
  vec3 bhB = invBasis * uBhB;

  // Individual slight tilts for BH-A and BH-B mini-discs (dramatic 3D parallax!).
  vec3 nA = normalize(vec3(0.14, 1.0, -0.09));
  vec3 nB = normalize(vec3(-0.18, 1.0, 0.11));

  float tAnim = time * (reduced > 0.5 ? 0.18 : 0.85);
  float pairAngle = atan(bhA.z, bhA.x);

  // Quick bounding-sphere test for fast early sky exit outside the binary cavity.
  float bOrigin = length(cross(ro, rd));
  if (bOrigin > 64.0) {
    vec3 bg = sampleSky(worldRay);
    fragColor = vec4(bg, 1.0);
    gl_FragDepth = 1.0;
    return;
  }

  // Transform helper into local frame using shared bhA/bhB directly in world space for RK2:
  // Use local coords everywhere by keeping uBhA/uBhB in world space OR evaluating accel with bhA/bhB!
  vec3 p = eye;
  vec3 d = worldRay;
  vec3 prevLocal = ro;
  vec3 pA = uBhA;
  vec3 pB = uBhB;

  vec3 nAw = basis * nA;
  vec3 nBw = basis * nB;
  float prevY = prevLocal.y;
  float prevHA = dot(p - pA, nAw);
  float prevHB = dot(p - pB, nBw);

  float minR1 = 1e6;
  float minR2 = 1e6;
  bool hit = false;
  float hitT = 1e6;
  float totalT = 0.0;
  vec3 col = vec3(0.0);
  float trans = 1.0;

  // Jump cleanly into the active interaction sphere (r = 58) when starting farther out.
  float startDist = length(p);
  if (startDist > 58.0) {
    float proj = dot(-p, d);
    float b2 = dot(p, p) - proj * proj;
    if (b2 < 58.0 * 58.0 && proj > 0.0) {
      float entry = max(0.0, proj - sqrt(58.0 * 58.0 - b2));
      p += d * entry;
      totalT += entry;
      prevLocal = invBasis * p;
      prevY = prevLocal.y;
      prevHA = dot(p - pA, nAw);
      prevHB = dot(p - pB, nBw);
    }
  }

  int maxSteps = uQuality > 4.5 ? 58 : uQuality > 3.2 ? 44 : 34;
  for (int i = 0; i < 58; i++) {
    if (i >= maxSteps || trans < 0.025) break;

    float r1 = length(p - pA);
    float r2 = length(p - pB);
    minR1 = min(minR1, r1);
    minR2 = min(minR2, r2);

    if (r1 <= uRs1 * 1.03 || r2 <= uRs2 * 1.03) {
      hit = true;
      hitT = totalT;
      break;
    }
    if (length(p) > 62.0 && dot(p, d) > 0.0) break;

    // Adaptive RK2 step shrinks smoothly near EITHER event horizon!
    float nearest = min(r1 - uRs1 * 0.72, r2 - uRs2 * 0.72);
    float dt = clamp(nearest * 0.24, 0.08, 3.4);

    vec3 acc1 = twoBodyAccel(p, d);
    vec3 pMid = p + d * (dt * 0.5);
    vec3 dMid = d + acc1 * (dt * 0.5);
    vec3 acc2 = twoBodyAccel(pMid, dMid);
    vec3 nextP = p + dMid * dt;
    vec3 nextD = d + acc2 * dt;

    vec3 nextLocal = invBasis * nextP;
    float nextY = nextLocal.y;
    float nextHA = dot(nextP - pA, nAw);
    float nextHB = dot(nextP - pB, nBw);

    // 1) Individual mini-disc around Primary BH-A (warm pearl-gold).
    if (prevHA * nextHA <= 0.0) {
      float k = abs(prevHA) / max(1e-5, abs(prevHA - nextHA));
      vec3 cp = mix(p, nextP, k);
      vec4 s = evalMiniDisc(cp, pA, uRs1, uRs1 * 4.2, 0.14, nAw, normalize(d), tAnim, 1.0);
      if (s.a > 0.001) { col += s.rgb * (trans * s.a); trans *= 1.0 - s.a; }
    }
    // 2) Individual mini-disc around Secondary BH-B (cool platinum-silver tint!).
    if (prevHB * nextHB <= 0.0) {
      float k = abs(prevHB) / max(1e-5, abs(prevHB - nextHB));
      vec3 cp = mix(p, nextP, k);
      vec4 s = evalMiniDisc(cp, pB, uRs2, uRs2 * 4.3, 0.78, nBw, normalize(d), tAnim, -1.0);
      if (s.a > 0.001) { col += s.rgb * (trans * s.a); trans *= 1.0 - s.a; }
    }
    // 3) Circumbinary outer accretion disc in the common orbital plane.
    if (prevY * nextY <= 0.0) {
      float k = abs(prevY) / max(1e-5, abs(prevY - nextY));
      vec3 cp = mix(prevLocal, nextLocal, k);
      vec4 s = evalOuterDisc(cp, tAnim, pairAngle, ro, normalize(invBasis * d));
      if (s.a > 0.001) { col += s.rgb * (trans * s.a); trans *= 1.0 - s.a; }
    }
    // 4) Volumetric tidal mass-transfer bridge streaming between BH-A and BH-B!
    if (abs(nextLocal.y) < 1.75 && length(nextLocal.xz) < 13.0) {
      vec4 bs = evalBridge(mix(p, nextP, 0.5), tAnim);
      if (bs.a > 0.001) {
        float ba = bs.a * clamp(dt * 0.36, 0.08, 0.62);
        col += bs.rgb * (trans * ba);
        trans *= 1.0 - ba * 0.48;
      }
    }

    p = nextP;
    d = nextD;
    prevLocal = nextLocal;
    prevY = nextY;
    prevHA = nextHA;
    prevHB = nextHB;
    totalT += dt;
  }

  // Subtle razor-sharp mutual photon rings hugging BOTH event horizons!
  if (!hit) {
    float g1 = max(0.0, minR1 - uRs1 * 1.48);
    float g2 = max(0.0, minR2 - uRs2 * 1.48);
    float pr1 = exp(-g1 / 0.085) * 1.45 + exp(-g1 / 0.48) * 0.16;
    float pr2 = exp(-g2 / 0.072) * 1.35 + exp(-g2 / 0.40) * 0.14;
    col += vec3(1.00, 0.93, 0.80) * pr1 * trans;
    col += vec3(0.88, 0.94, 1.06) * pr2 * trans;
    col += sampleSky(normalize(d)) * trans;
  }

  // Gentle vignette keeping cosmic blacks crisp.
  col *= 1.0 - 0.16 * smoothstep(0.64, 1.38, length(screen * vec2(0.86, 1.0)));

  // Real depth write when a ray terminates on either black hole shadow.
  float depth = 1.0;
  if (hit) {
    float zView = max(uCamNear, hitT * max(0.001, dot(worldRay, camFwd)));
    float ndcZ = (uCamFar + uCamNear) / (uCamFar - uCamNear)
      - (2.0 * uCamFar * uCamNear) / ((uCamFar - uCamNear) * zView);
    depth = clamp(ndcZ * 0.5 + 0.5, 0.0, 0.99999);
  }

  fragColor = vec4(col, 1.0);
  gl_FragDepth = depth;
}
