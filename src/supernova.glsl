// SUPERNOVA — Volumetric Expanding Remnant (Cassiopeia A / Crab / Veil / SN 1987A).
// True 3D raymarched chemical shells powered by the shared seamless 64^3 uVol3D texture:
//   - Blazing compact stellar remnant & electric cyan pulsar wind cavity (O-III)
//   - Tangled filamentary ejecta shell: H-alpha crimson-rose, S-II gold-amber, violet
//   - Tilted SN 1987A-inspired beaded equatorial shock ring with glowing knots
//   - Translucent outer Veil blast wave peeling outward into deep space
//   - Dark dusty globules & fully explorable interior (fly straight through the remnant!)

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

// Fast 3D filamentary ejecta + multi-element emission chemistry.
void evalRemnant(vec3 p, float r, float tAnim, float camDist, out float dens, out vec3 emit) {
  dens = 0.0; emit = vec3(0.0);
  if (r < 2.2 || r > NEBULA_R) return;

  vec3 dir = p / r;
  // Gentle continuous outward expansion drift (wrapped cleanly mod 1.0!).
  float expPhase = mod(tAnim * 0.022, 1.0);
  float breath = 1.0 + 0.04 * sin(tAnim * 0.45);
  vec3 adv = dir * (-expPhase * 0.35);

  vec4 vA = sampleVol(p * 0.0115 + adv);
  vec3 warp = (vA.rgb - 0.5) * 0.22;
  vec4 vB = sampleVol(p * 0.028 + adv * 1.6 + warp);

  // Deform spherical shells into organic billowing lobes (like Cassiopeia A!).
  float rDef = r + (vA.r - 0.5) * 18.0 + (vB.b - 0.5) * 8.0;

  // 1. Inner O-III turquoise/cyan pulsar wind cavity (glows softly around the core).
  float cavX = max(0.0, rDef - 22.0 * breath) / 14.0;
  float cavEnv = exp(-cavX * cavX);
  float cavWeb = vB.g * vB.g * 0.85 + vA.b * 0.35;
  float cavDens = cavEnv * smoothstep(0.18, 0.82, vA.r * 0.55 + vB.b * 0.45) * 0.26;

  // 2. Main tangled filamentary ejecta shell (r ~ 34..76): H-alpha rose/crimson,
  //    S-II gold-amber knots, O-III cyan veins & deep dusty clumps!
  float shlX = (rDef - 50.0 * breath) / 18.5;
  float shellEnv = exp(-shlX * shlX);
  float filA = vA.g * vA.g;
  float filB = vB.g * vB.g;
  float closeFade = 1.0 - smoothstep(26.0, 125.0, camDist);
  float filC = mix(vB.a, vB.a * vB.a * 1.4, closeFade) * 0.45;
  float fil = smoothstep(0.16, 0.88, filA * 0.55 + filB * 0.72 + filC);
  float shellDens = shellEnv * (0.08 * vA.r + 0.58 * fil);

  // Dark dusty globules carved inside the ejecta shell for cinematic depth!
  float dustMask = shellEnv * smoothstep(0.62, 0.92, vA.r) * (1.0 - fil) * 0.42;

  // 3. Outer Veil blast wave (ultra-thin translucent cyan/silver shock arc!).
  float shockR = 82.0 * breath + (vA.r - 0.5) * 14.0 + (vB.r - 0.5) * 5.0;
  float shkX = (r - shockR) / 4.2;
  float shockBand = exp(-shkX * shkX);
  float shockArc = smoothstep(0.28, 0.86, vB.g * 0.75 + vA.g * 0.45);
  float shockDens = shockBand * shockArc * 0.38;

  // 4. Tilted SN 1987A-inspired beaded equatorial shock ring!
  float ringPlane = abs(p.y);
  float ringRad = length(p.xz);
  float rOff = ringRad - 52.0 * breath + (vA.b - 0.5) * 4.5;
  float ringMask = exp(-(rOff * rOff) / 22.0 - (ringPlane * ringPlane) / 10.5);
  float beadPhase = sin(atan(p.z, p.x) * 18.0 + tAnim * 0.14 + vA.r * 2.5);
  float beads = 0.38 + 0.82 * smoothstep(0.18, 0.94, 0.5 + 0.5 * beadPhase);
  float ringDens = ringMask * beads * (0.45 + 0.65 * vB.g) * 0.68;

  dens = cavDens + shellDens + dustMask + shockDens + ringDens;
  if (dens < 0.004) return;

  // Chemical composition color palette (Hubble Cassiopeia A + Crab + Veil!):
  vec3 cOIII    = vec3(0.12, 0.78, 0.96);   // electric cyan-turquoise
  vec3 cHalpha  = vec3(1.05, 0.22, 0.34);   // ionized crimson-rose
  vec3 cSII     = vec3(1.12, 0.68, 0.22);   // warm sulfur gold-amber
  vec3 cViolet  = vec3(0.38, 0.24, 0.88);   // deep ionized indigo-violet
  vec3 cShock   = vec3(0.56, 0.88, 1.24);   // translucent ice-blue Veil wave
  vec3 cBead    = vec3(1.22, 0.64, 0.58);   // pearl-rose SN 1987A beads

  float chemMix = clamp(vA.b * 1.15 - 0.12, 0.0, 1.0);
  vec3 shellCol = mix(cHalpha, cOIII, smoothstep(0.34, 0.72, chemMix));
  shellCol = mix(shellCol, cSII, smoothstep(0.55, 0.95, vB.a) * 0.58);
  shellCol = mix(shellCol, cViolet, smoothstep(0.52, 0.88, 1.0 - vA.r) * 0.42);

  float pulse = 0.88 + 0.16 * sin(tAnim * 1.4 - r * 0.08);
  vec3 rad = vec3(0.0);
  rad += cOIII * cavDens * (0.9 + cavWeb * 1.65) * pulse * 1.25;
  rad += shellCol * shellDens * (0.75 + fil * 2.15) * 1.38;
  rad += vec3(0.015, 0.010, 0.016) * dustMask;
  rad += cShock * shockDens * (1.2 + vB.g * 1.8) * 1.45;
  rad += mix(cBead, vec3(1.25, 0.94, 0.72), smoothstep(0.65, 1.0, beads)) * ringDens * 1.75;

  emit = rad / max(0.004, dens);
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

  float tAnim = time * (reduced > 0.5 ? 0.16 : 0.85);
  int steps = uQuality > 4.5 ? 36 : uQuality > 3.2 ? 28 : 22;

  vec3 bg = sampleSky(worldRay, 0.88);
  vec3 col = vec3(0.0);
  float trans = 1.0;

  // Compact blazing stellar remnant (young neutron star / magnetar core at origin).
  float bCore = length(cross(ro, rd));
  float tCore = dot(-ro, rd);
  float coreHit = 0.0;
  float coreDepth = 1e6;
  if (tCore > 0.0) {
    float starR = 1.35;
    float halo = exp(-bCore * 0.42) * 1.45 + exp(-bCore * 0.14) * 0.32 + exp(-bCore * 0.045) * 0.08;
    float coreDisk = smoothstep(starR * 1.3, starR * 0.45, bCore);
    float flare = 0.92 + 0.12 * sin(tAnim * 4.2);
    // Subtle diffraction cross rays echoing HST/JWST imagery of compact remnants!
    vec2 sp = cross(ro, rd).xy;
    float spike = (exp(-abs(sp.x) * 4.5) + exp(-abs(sp.y) * 4.5)) * exp(-bCore * 0.22) * 0.28;
    vec3 coreCol = vec3(0.86, 0.95, 1.35) * halo * flare
                 + vec3(1.55, 1.58, 1.72) * coreDisk * 1.65
                 + vec3(0.72, 0.88, 1.25) * spike;
    // Slight equatorial pulsar wind torus glow around the remnant.
    float pwnPlane = abs(ro.y + rd.y * tCore);
    float pwn = exp(-pwnPlane * pwnPlane * 0.45) * exp(-bCore * 0.16) * 0.55;
    coreCol += vec3(0.28, 0.82, 1.12) * pwn;
    coreHit = coreDisk;
    coreDepth = tCore;
    col += coreCol;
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
    for (int i = 0; i < 36; i++) {
      if (i >= steps || nebTrans < 0.04) break;
      // Blend blazing core cleanly at its true depth inside the cavern!
      if (!coreBlended && tCore > t0 && t >= tCore) {
        nebAcc += col * nebTrans;
        coreBlended = true;
      }
      vec3 p = ro + rd * t;
      float r = length(p);
      float dens; vec3 emit;
      evalRemnant(p, r, tAnim, t, dens, emit);
      if (dens > 0.004) {
        float camFade = smoothstep(2.0, 14.0, t);
        float a = (1.0 - exp(-dens * dt * 0.058)) * camFade;
        nebAcc += emit * (nebTrans * a);
        nebTrans *= 1.0 - a * 0.62;
      }
      t += dt;
    }
    if (!coreBlended && tCore > 0.0) nebAcc += col * nebTrans;
    col = nebAcc;
    trans = nebTrans;
  }

  col += bg * trans;

  // Soft depth write for the blazing central remnant star so Kepler never clips weirdly.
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
