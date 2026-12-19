// David Hoskins' "Fractal Explorer" (Shadertoy 4s3GW2) elevated to a real-time
// Event Horizon 3D dimension with exact CPU/GPU shared SDF, soft shadows,
// crevice ambient occlusion, orbit-trap bronze/ivory/obsidian patina, and
// true gl_FragDepth occlusion against Kepler and in-world portals.
in vec2 uv0;
out vec4 fragColor;

uniform mat3 frame;
uniform vec2 plane;
uniform vec3 eye;
uniform float time, reduced;
uniform float uWorldScale, uShipScale, uCamNear, uCamFar, uQuality;

const vec3 CSIZE = vec3(1.0, 1.0, 1.3);
const vec3 SUN_DIR = normalize(vec3(0.46, 0.58, 0.34));
const vec3 SUN_COL = vec3(1.22, 0.96, 0.72);
const vec3 SKY_FILL = vec3(0.18, 0.30, 0.52);
const vec3 FOG_COL = vec3(0.024, 0.030, 0.052);
const vec3 FOG_WARM = vec3(0.24, 0.145, 0.075);

float fractalMap(vec3 wp) {
  vec3 p = (wp / uWorldScale).xzy;
  float scale = 1.0;
  for (int i = 0; i < 12; i++) {
    p = 2.0 * clamp(p, -CSIZE, CSIZE) - p;
    float r2 = dot(p, p);
    float k = max(2.0 / max(1e-6, r2), 0.027);
    p *= k;
    scale *= k;
  }
  float l = length(p.xy);
  float rxy = l - 4.0;
  float n = l * p.z;
  rxy = max(rxy, -n * 0.25);
  return (rxy / abs(scale)) * uWorldScale;
}

vec4 fractalOrbit(vec3 wp) {
  vec3 p = (wp / uWorldScale).xzy;
  float foldSum = 0.0;
  float minR = 1e6;
  float vein = 0.0;
  for (int i = 0; i < 6; i++) {
    vec3 p1 = 2.0 * clamp(p, -CSIZE, CSIZE) - p;
    foldSum += abs(p.x - p1.z) * (i < 4 ? 1.0 : 0.45);
    p = p1;
    float r2 = dot(p, p);
    minR = min(minR, r2);
    float k = max(2.0 / max(1e-6, r2), 0.027);
    p *= k;
    if (i == 3) vein = length(p.xy);
  }
  float tex = noise3(p * 0.38);
  return vec4(foldSum, minR, vein, tex);
}

vec3 fractalNormal(vec3 p, float eps) {
  vec2 k = vec2(1.0, -1.0);
  return normalize(
    k.xyy * fractalMap(p + k.xyy * eps) +
    k.yyx * fractalMap(p + k.yyx * eps) +
    k.yxy * fractalMap(p + k.yxy * eps) +
    k.xxx * fractalMap(p + k.xxx * eps)
  );
}

float fractalAO(vec3 p, vec3 n) {
  float occ = 0.0;
  float sca = 1.0;
  for (int i = 1; i <= 5; i++) {
    float h = 0.06 * float(i) * float(i) * (uWorldScale / 6.0);
    float d = fractalMap(p + n * h);
    occ += (h - d) * sca;
    sca *= 0.62;
  }
  return clamp(1.0 - occ * 1.18, 0.08, 1.0);
}

float fractalShadow(vec3 ro, vec3 rd) {
  float res = 1.0;
  float t = 0.06;
  for (int i = 0; i < 12; i++) {
    float h = fractalMap(ro + rd * t);
    if (h < 0.002) return 0.04;
    res = min(res, 6.5 * h / t);
    t += clamp(h * 0.92, 0.05, 1.8);
    if (t > 18.0) break;
  }
  return clamp(res, 0.04, 1.0);
}

vec3 triGrain(vec3 p, vec3 n) {
  vec3 w = pow(abs(n), vec3(4.0));
  w /= max(1e-4, w.x + w.y + w.z);
  float gx = fbm(vec3(p.yz * 1.35, 0.5));
  float gy = fbm(vec3(p.zx * 1.35, 1.7));
  float gz = fbm(vec3(p.xy * 1.35, 2.9));
  float g = gx * w.x + gy * w.y + gz * w.z;
  float fine = noise3(p * 6.8 + g * 1.5);
  return vec3(g, fine, smoothstep(0.32, 0.78, g * 0.65 + fine * 0.35));
}

void main() {
  vec2 screen = 2.0 * uv0 - 1.0;
  vec2 uv = screen * plane;
  vec3 ray = normalize(frame * vec3(uv, -1.0));
  vec3 camFwd = normalize(frame * vec3(0.0, 0.0, -1.0));

  float maxDist = 115.0;
  int maxSteps = uQuality > 4.5 ? 104 : 78;
  float t = 0.02;
  bool hit = false;
  vec3 pos = eye;
  float de = 0.0;

  for (int i = 0; i < 104; i++) {
    if (i >= maxSteps) break;
    pos = eye + ray * t;
    de = fractalMap(pos);
    float eps = max(0.0045, 0.0014 * t);
    if (de < eps) {
      hit = true;
      break;
    }
    t += de * 0.92;
    if (t > maxDist) break;
  }

  // Horizon scatter glow toward the cathedral light source
  float sunAmt = max(dot(ray, SUN_DIR), 0.0);
  vec3 sky = mix(FOG_COL, FOG_WARM * 0.55, pow(sunAmt, 4.5));
  sky += SUN_COL * pow(sunAmt, 24.0) * 0.25;

  vec3 col = sky;
  float depth = 1.0;

  if (hit) {
    float nEps = max(0.0038, 0.0012 * t);
    vec3 n = fractalNormal(pos, nEps);
    vec3 grain = triGrain(pos * 0.85, n);
    vec4 orb = fractalOrbit(pos);

    // Rich Event Horizon palette: dark obsidian-slate, smoked bronze, warm ivory accents
    float patina = clamp(orb.x * 0.095 + grain.x * 0.36 - 0.18, 0.0, 1.0);
    vec3 basalt = vec3(0.036, 0.040, 0.056);
    vec3 bronze = vec3(0.32, 0.185, 0.105);
    vec3 ivory = vec3(0.68, 0.56, 0.42);
    vec3 teal = vec3(0.08, 0.24, 0.36);

    vec3 albedo = mix(basalt, bronze, smoothstep(0.14, 0.58, patina));
    albedo = mix(albedo, ivory, smoothstep(0.58, 0.94, patina) * 0.68);
    // Subtle verdigris mineral hint in shielded recessed planes
    float recess = smoothstep(0.45, 0.95, 1.0 - orb.y * 0.18) * (1.0 - grain.z);
    albedo = mix(albedo, teal, recess * 0.30);
    albedo *= 0.56 + 0.66 * grain.z;

    float ao = fractalAO(pos, n);
    float sh = fractalShadow(pos + n * (nEps * 2.5), SUN_DIR);
    float diff = max(dot(n, SUN_DIR), 0.0);
    vec3 halfV = normalize(SUN_DIR - ray);
    float rough = mix(0.22, 0.66, grain.x);
    float specPow = mix(46.0, 10.0, rough);
    float spec = pow(max(dot(n, halfV), 0.0), specPow) * mix(0.72, 0.16, rough);
    float fres = pow(1.0 - max(dot(n, -ray), 0.0), 3.8);

    // Subtle cool cavity bounce from below/sky and warm opposing bounce
    float upFill = 0.5 + 0.5 * n.y;
    vec3 lit = albedo * SUN_COL * diff * sh * 1.12;
    lit += SUN_COL * spec * sh * 0.95;
    lit += albedo * mix(vec3(0.11, 0.08, 0.07), SKY_FILL, upFill) * ao * 0.44;
    lit += mix(SKY_FILL, SUN_COL, 0.42) * fres * ao * 0.30;

    // Delicate glowing geometric energy seams deep inside specific fold contours
    float pulseT = time * (reduced > 0.5 ? 0.18 : 0.72);
    float seamMask = exp(-pow((orb.z - 4.0) / 0.38, 2.0)) * smoothstep(0.24, 0.74, orb.w);
    float wave = 0.58 + 0.42 * sin(pos.z * 0.35 - pulseT + pos.x * 0.22);
    vec3 seamCol = mix(vec3(0.26, 0.78, 1.0), vec3(1.0, 0.70, 0.34), smoothstep(0.35, 0.75, orb.x * 0.08));
    lit += seamCol * seamMask * wave * (0.42 + 0.85 * (1.0 - ao));

    // Distance fog with warm golden scattering down sunlit shafts
    float fogAmt = 1.0 - exp(-t * t * 0.00068);
    vec3 fogTint = mix(FOG_COL * 0.82, FOG_WARM * 0.85, pow(sunAmt, 3.0) * 0.65);
    col = mix(lit, fogTint, clamp(fogAmt, 0.0, 1.0));

    // Convert ray hit distance to rig.camera depth buffer [0, 1]
    float zView = max(uCamNear, (t * max(0.001, dot(ray, camFwd))) / uShipScale);
    float ndcZ = (uCamFar + uCamNear) / (uCamFar - uCamNear)
      - (2.0 * uCamFar * uCamNear) / ((uCamFar - uCamNear) * zView);
    depth = clamp(ndcZ * 0.5 + 0.5, 0.0, 0.99999);
  }

  // Subtle volumetric amber dust glow along corridors (adds monumental scale)
  float scatter = 0.0;
  float sd = min(t, 42.0);
  float glowStep = sd * 0.25;
  for (int k = 1; k <= 3; k++) {
    vec3 sp = eye + ray * (glowStep * float(k));
    float dOpen = max(0.0, fractalMap(sp));
    float dust = noise3(sp * 0.42 + vec3(0.0, -time * 0.08, time * 0.05));
    scatter += smoothstep(0.2, 2.2, dOpen) * dust * (0.015 + 0.024 * pow(sunAmt, 2.4));
  }
  col += mix(vec3(0.18, 0.30, 0.48), vec3(1.0, 0.72, 0.40), pow(sunAmt, 1.6)) * scatter * 0.8;
  // Subtle edge vignette keeps HUD corners legible over sunlit arches
  col *= 1.0 - 0.34 * smoothstep(0.45, 1.25, length(screen * vec2(0.85, 1.0)));

  fragColor = vec4(col, 1.0);
  gl_FragDepth = depth;
}
