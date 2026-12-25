precision highp float;
in vec2 uv0;
out vec4 fragColor;

uniform mat3 frame;
uniform vec2 plane;
uniform vec3 eye;
uniform float time, reduced, uCamNear, uCamFar, uQuality;

// Adapted from shadertoy_code/fractal_какойто.md:
// Winding Apollonian sphere-inversion fractal canyon with true 3D surface shading,
// jade / mint / plum / crimson / molten-gold palette, volumetric corridor glow,
// and exact gl_FragDepth matching Kepler and the return black hole.
const float SHIP_SCALE = 0.055;
const float TUNNEL_R = 3.2;
const vec3 RETURN_P = vec3(13.845, 0.0, -7.5); // cos(-7.5 * 0.07) * 16.0

vec3 canyonPath(float z) {
  return vec3(cos(z * 0.07) * 16.0, 0.0, z);
}

// Returns vec3(distance, orbitMin, foldEnergy) for rich lacy coloring.
vec3 apollonian(vec3 p) {
  vec3 b = vec3(0.5, 1.0, 1.5);
  p.y -= 2.0;
  p.yz = p.zy;
  p /= 16.0;
  float w = 1.0;
  float trap = 1e5;
  float energy = 0.0;
  for (int i = 0; i < 6; i++) {
    p = mod(p + b, 2.0 * b) - b;
    float r2 = max(dot(p, p), 1e-6);
    float s = 2.0 / r2;
    p *= s;
    w *= s;
    trap = min(trap, r2);
    energy += float(i + 1) * exp(-r2 * 0.45);
  }
  return vec3(length(p) / w * 6.0, trap, energy);
}

vec3 mapFull(vec3 p) {
  float tunnel = TUNNEL_R - length((p - canyonPath(p.z)).xy);
  vec3 apo = apollonian(p);
  float dRet = length(p - RETURN_P) - 2.9;
  return vec3(max(max(tunnel, apo.x), -dRet), apo.y, apo.z);
}

float mapDist(vec3 p) {
  return mapFull(p).x;
}

vec3 calcNormal(vec3 p, float eps) {
  vec2 e = vec2(eps, -eps);
  return normalize(
    e.xyy * mapDist(p + e.xyy) +
    e.yyx * mapDist(p + e.yyx) +
    e.yxy * mapDist(p + e.yxy) +
    e.xxx * mapDist(p + e.xxx)
  );
}

// Palette faithfully echoing the user's reference frame:
// mint/jade coral, deep plum/violet, velvet crimson, warm amber-gold & pale opal.
// Strictly world-space & static so colors never shift with camera motion or time.
vec3 kaleidoPalette(float trap, float energy, float pz) {
  float phase = energy * 0.14 + pz * 0.045;
  vec3 jade   = vec3(0.42, 0.78, 0.68);
  vec3 mint   = vec3(0.76, 0.90, 0.74);
  vec3 plum   = vec3(0.40, 0.24, 0.46);
  vec3 berry  = vec3(0.68, 0.20, 0.36);
  vec3 amber  = vec3(0.84, 0.60, 0.24);
  vec3 gold   = vec3(1.12, 0.88, 0.34);

  float u = fract(phase);
  vec3 col = mix(jade, plum, smoothstep(0.05, 0.30, u));
  col = mix(col, berry, smoothstep(0.28, 0.50, u));
  col = mix(col, amber, smoothstep(0.48, 0.72, u));
  col = mix(col, mint, smoothstep(0.70, 0.92, u));
  col = mix(col, jade, smoothstep(0.90, 1.00, u));

  // Highlight lace tips in pale opal / warm gold, deepen recessed cavities into moss/plum.
  float rim = smoothstep(0.18, 0.85, clamp(trap * 2.2, 0.0, 1.0));
  col = mix(col * vec3(0.55, 0.48, 0.58), mix(col, gold, 0.35), rim);
  return col;
}

void main() {
  vec2 uv = (2.0 * uv0 - 1.0) * plane;
  vec3 rd = frame * normalize(vec3(uv, -1.0));
  vec3 ro = eye;

  int maxSteps = uQuality >= 5.5 ? 116 : (uQuality >= 3.5 ? 92 : 70);
  float maxDist = 160.0;
  float dist = 0.03;
  bool hit = false;
  vec3 last = vec3(1.0, 0.5, 0.0);
  float iterFrac = 0.0;

  for (int i = 0; i < 116; i++) {
    if (i >= maxSteps) break;
    vec3 p = ro + rd * dist;
    last = mapFull(p);
    float s = last.x;
    float eps = 0.0028 + dist * 0.0014;
    if (s < eps) {
      hit = true;
      iterFrac = float(i) / float(maxSteps);
      break;
    }
    dist += max(0.012, s * 0.86);
    if (dist > maxDist) {
      iterFrac = 1.0;
      break;
    }
  }

  // Calm deep jade-slate abyss (fixed color — never shifts hue with camera angle or time).
  vec3 farCol = vec3(0.025, 0.055, 0.068);

  vec3 col = farCol;
  float depthOut = 1.0;

  if (hit) {
    vec3 p = ro + rd * dist;
    float nEps = max(0.004, dist * 0.0018);
    vec3 n = calcNormal(p, nEps);
    vec3 v = -rd;
    float ndv = clamp(dot(n, v), 0.0, 1.0);
    float fres = pow(1.0 - ndv, 3.2);

    vec3 l1 = normalize(vec3(0.55, 0.75, 0.35));
    vec3 l2 = normalize(vec3(-0.62, -0.35, -0.68));
    float d1 = max(0.0, dot(n, l1));
    float d2 = max(0.0, dot(n, l2));
    float spec = pow(max(0.0, dot(n, normalize(l1 + v))), 28.0);

    // Rich 2-tap lace ambient occlusion (stable world-space cavity shading).
    float ao = clamp(1.0 - iterFrac * 0.42, 0.35, 1.0);
    float aoFine = clamp(mapDist(p + n * 0.18) / 0.18, 0.0, 1.0);
    ao *= 0.38 + 0.62 * aoFine;

    vec3 albedo = kaleidoPalette(last.y, last.z, p.z);
    vec3 lit = albedo * (0.30 + 0.70 * d1) * vec3(1.04, 1.02, 0.96);
    lit += albedo * d2 * vec3(0.72, 0.68, 0.78) * 0.36;
    lit += mix(albedo, vec3(0.95, 0.98, 0.90), 0.35) * fres * 0.24;
    lit += vec3(1.0, 0.94, 0.80) * spec * 0.32;
    lit *= ao;

    // Distant atmospheric perspective only — keeps foreground and midground razor sharp.
    float fog = 1.0 - exp(-max(0.0, dist - 38.0) * 0.0055);
    col = mix(lit, farCol, clamp(fog, 0.0, 0.62));

    // Exact hardware depth matching Three.js PerspectiveCamera (1 / SHIP_SCALE).
    vec3 camFwd = normalize(frame * vec3(0.0, 0.0, -1.0));
    float zView = max(uCamNear, (dist * max(0.001, dot(rd, camFwd))) / SHIP_SCALE);
    float ndcZ = (uCamFar + uCamNear) / (uCamFar - uCamNear)
      - (2.0 * uCamFar * uCamNear) / ((uCamFar - uCamNear) * zView);
    depthOut = clamp(ndcZ * 0.5 + 0.5, 0.0, 0.99999);
  }

  col = (col / (1.0 + col * 0.34)) * 1.12;

  gl_FragDepth = depthOut;
  fragColor = vec4(max(col, vec3(0.0)), 1.0);
}
