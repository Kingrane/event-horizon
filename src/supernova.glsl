// SUPERNOVA — Volumetric Expanding Remnant (Cassiopeia A / Crab / Veil / SN 1987A).
// High-contrast emission-line raymarching powered by the shared seamless 64^3 uVol3D:
//   - Deep pitch-black star-filled cosmos between crisp ionized filaments (NO whitewash!)
//   - Compact blazing blue-white neutron star & electric cyan pulsar wind nebula (O-III)
//   - Tangled H-alpha crimson-rose, S-II gold-amber, and deep violet ejecta tendrils
//   - Tilted SN 1987A-inspired beaded equatorial shock ring with glowing plasma knots
//   - Razor-thin translucent outer Veil blast wave arcs

in vec2 uv0;
out vec4 fragColor;

uniform sampler3D uVol3D;
uniform sampler2D sky;
uniform mat3 frame;
uniform vec2 plane;
uniform vec3 eye;
uniform vec3 uAxis;
uniform float time, reduced, uQuality, uCamNear, uCamFar;

const float NEBULA_R = 112.0;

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

vec3 sampleSky(vec3 worldDir, float dim) {
  float u = atan(worldDir.z, worldDir.x) / TAU + 0.5;
  float v = asin(clamp(worldDir.y, -1.0, 1.0)) / PI + 0.5;
  return texture(sky, vec2(u, v)).rgb * dim;
}

vec4 sampleVol(vec3 p) {
  return texture(uVol3D, p);
}

// Physically inspired optically thin + dusty emission-line accumulation:
// returns direct radiant emission (pre-multiplied by density) and extinction sigma!
void evalRemnant(vec3 p, float r, float tAnim, float camDist, out float dens, out vec3 emit) {
  dens = 0.0; emit = vec3(0.0);
  if (r < 2.2 || r > NEBULA_R) return;

  vec3 dir = p / r;
  float expPhase = mod(tAnim * 0.018, 1.0);
  float breath = 1.0 + 0.03 * sin(tAnim * 0.40);
  vec3 adv = dir * (-expPhase * 0.25);

  vec4 vA = sampleVol(p * 0.0105 + adv);
  vec3 warp = (vA.rgb - 0.5) * 0.22;
  vec4 vB = sampleVol(p * 0.027 + adv * 1.4 + warp);
  // Broad chemical composition zones (grand Hubble lobes instead of confetti noise!).
  float chemZone = sampleVol(p * 0.0052).b;

  // Deform shells organically into Cassiopeia A billowing lobes.
  float rDef = r + (vA.r - 0.5) * 20.0 + (vB.b - 0.5) * 9.0;

  // 1. Inner O-III turquoise/cyan pulsar wind cavity (airy wisps, never opaque!).
  float cavX = (rDef - 20.0 * breath) / 11.5;
  float cavEnv = exp(-cavX * cavX) * smoothstep(5.0, 13.0, r);
  float cavWeb = smoothstep(0.62, 0.95, vB.g * 0.72 + vA.g * 0.42);
  float cavDens = cavEnv * (0.010 * vA.r + 0.16 * cavWeb);

  // 2. Main tangled filamentary ejecta shell (r ~ 34..72): grand crisp tendrils
  //    separated by spacious transparent black voids so stars shine vividly!
  float shlX = (rDef - 50.0 * breath) / 15.0;
  float shellEnv = exp(-shlX * shlX);
  float closeFade = 1.0 - smoothstep(28.0, 130.0, camDist);
  float ridge = vA.g * 0.42 + vB.g * 0.72 + vB.a * 0.22 * closeFade;
  float fil = smoothstep(0.66, 0.95, ridge);
  float wisps = smoothstep(0.66, 0.94, vA.r * 0.72 + vB.b * 0.38) * 0.045;
  float shellDens = shellEnv * (wisps + fil * 0.74);

  // Dark dusty globules silhouetted gently inside the shell.
  float dustMask = shellEnv * smoothstep(0.62, 0.94, vA.r) * (1.0 - fil) * 0.62;

  // 3. Razor-thin outer Veil blast wave arcs (cyan & silver-white).
  float shockR = 82.0 * breath + (vA.r - 0.5) * 14.0 + (vB.r - 0.5) * 5.0;
  float shkX = (r - shockR) / 2.2;
  float shockBand = exp(-shkX * shkX);
  float shockArc = smoothstep(0.66, 0.95, vB.g * 0.75 + vA.g * 0.45);
  float shockDens = shockBand * shockArc * 0.56;

  // 4. Crisp tilted SN 1987A-inspired beaded equatorial shock ring!
  float ringPlane = abs(p.y);
  float ringRad = length(p.xz);
  float rOff = ringRad - 52.0 * breath + (vA.b - 0.5) * 3.2;
  float ringMask = exp(-(rOff * rOff) / 6.5 - (ringPlane * ringPlane) / 2.4);
  float beadPhase = sin(atan(p.z, p.x) * 20.0 + tAnim * 0.20 + vA.r * 2.0);
  float beads = 0.22 + 1.05 * smoothstep(0.42, 0.95, 0.5 + 0.5 * beadPhase);
  float ringDens = ringMask * beads * (0.48 + 0.62 * vB.g) * 0.92;

  dens = cavDens * 0.42 + shellDens * 0.72 + dustMask + shockDens * 0.45 + ringDens * 0.65;
  if (dens < 0.004) return;

  // Vivid narrowband Hubble emission palette (Cassiopeia A + Crab + Veil + SN 1987A):
  vec3 cOIII    = vec3(0.06, 0.72, 0.96);   // electric cyan-turquoise
  vec3 cHalpha  = vec3(1.05, 0.16, 0.28);   // deep ionized crimson-rose
  vec3 cSII     = vec3(1.08, 0.58, 0.14);   // sulfur gold-amber knots
  vec3 cViolet  = vec3(0.32, 0.16, 0.85);   // deep indigo-violet gas
  vec3 cShock   = vec3(0.38, 0.80, 1.18);   // translucent Veil arc
  vec3 cBead    = vec3(1.18, 0.48, 0.42);   // rose-amber SN 1987A knots

  float chemMix = clamp(chemZone * 1.25 - 0.12, 0.0, 1.0);
  vec3 shellCol = mix(cHalpha, cOIII, smoothstep(0.38, 0.68, chemMix));
  shellCol = mix(shellCol, cSII, smoothstep(0.58, 0.92, vA.r) * 0.58);
  shellCol = mix(shellCol, cViolet, smoothstep(0.58, 0.92, 1.0 - chemZone) * 0.48);

  float pulse = 0.88 + 0.14 * sin(tAnim * 1.3 - r * 0.08);
  // Direct emission scaled carefully so colors stay saturated & crisp (NEVER whitewash!).
  vec3 rad = vec3(0.0);
  rad += cOIII * cavDens * (0.35 + cavWeb * 0.85) * pulse;
  rad += shellCol * shellDens * (0.28 + fil * 0.95);
  rad += vec3(0.012, 0.008, 0.016) * dustMask;
  rad += cShock * shockDens * (0.45 + shockArc * 0.95);
  rad += mix(cBead, vec3(1.22, 0.88, 0.56), smoothstep(0.62, 1.0, beads)) * ringDens * 2.15;

  emit = rad * 0.019;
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

  float tAnim = time * (reduced > 0.5 ? 0.16 : 0.82);
  int steps = uQuality > 4.5 ? 40 : uQuality > 3.2 ? 32 : 24;

  vec3 bg = sampleSky(worldRay, 0.92);
  vec3 col = vec3(0.0);
  float trans = 1.0;

  // Compact blazing stellar remnant (young neutron star / magnetar core at origin).
  float bCore = length(cross(ro, rd));
  float tCore = dot(-ro, rd);
  float coreHit = 0.0;
  float coreDepth = 1e6;
  vec3 coreCol = vec3(0.0);
  if (tCore > 0.0) {
    float starR = 1.15;
    float halo = exp(-bCore * 0.52) * 1.1 + exp(-bCore * 0.18) * 0.18 + exp(-bCore * 0.06) * 0.028;
    float coreDisk = smoothstep(starR * 1.35, starR * 0.45, bCore);
    float flare = 0.92 + 0.10 * sin(tAnim * 4.2);
    vec2 sp = cross(ro, rd).xy;
    float spike = (exp(-abs(sp.x) * 5.5) + exp(-abs(sp.y) * 5.5)) * exp(-bCore * 0.25) * 0.22;
    coreCol = vec3(0.68, 0.86, 1.28) * halo * flare
            + vec3(1.55, 1.60, 1.80) * coreDisk * 1.75
            + vec3(0.62, 0.84, 1.28) * spike;
    // Delicate equatorial pulsar wind nebula ring right around the neutron star.
    float pwnPlane = abs(ro.y + rd.y * tCore);
    float pwn = exp(-pwnPlane * pwnPlane * 0.55) * exp(-bCore * 0.18) * 0.45;
    coreCol += vec3(0.18, 0.78, 1.12) * pwn;
    coreHit = coreDisk;
    coreDepth = tCore;
  }

  vec2 bounds = hitSphere(ro, rd, NEBULA_R);
  if (bounds.y > 0.0) {
    float t0 = max(0.0, bounds.x);
    float t1 = bounds.y;
    float dt = (t1 - t0) / float(steps);
    float t = t0 + dt * 0.5;
    vec3 nebAcc = vec3(0.0);
    float nebTrans = 1.0;
    bool coreBlended = false;
    for (int i = 0; i < 40; i++) {
      if (i >= steps || nebTrans < 0.05) break;
      if (!coreBlended && tCore > t0 && t >= tCore) {
        nebAcc += coreCol * nebTrans;
        coreBlended = true;
      }
      vec3 p = ro + rd * t;
      float r = length(p);
      float dens; vec3 emit;
      evalRemnant(p, r, tAnim, t, dens, emit);
      if (dens > 0.004) {
        float camFade = smoothstep(2.0, 16.0, t);
        // Optically thin additive emission + subtle dust extinction!
        nebAcc += emit * (dt * camFade * nebTrans);
        float absorb = 1.0 - exp(-dens * dt * 0.036 * camFade);
        nebTrans *= 1.0 - absorb * 0.78;
      }
      t += dt;
    }
    if (!coreBlended && tCore > 0.0) nebAcc += coreCol * nebTrans;
    col = nebAcc;
    trans = nebTrans;
  }

  col += bg * trans;

  float depth = 1.0;
  if (coreHit > 0.5 && coreDepth > 0.0) {
    float zView = max(uCamNear, coreDepth * max(0.001, dot(worldRay, camFwd)));
    float ndcZ = (uCamFar + uCamNear) / (uCamFar - uCamNear)
      - (2.0 * uCamFar * uCamNear) / ((uCamFar - uCamNear) * zView);
    depth = clamp(ndcZ * 0.5 + 0.5, 0.0, 0.99999);
  }

  fragColor = vec4(col, 1.0);
  gl_FragDepth = depth;
}
