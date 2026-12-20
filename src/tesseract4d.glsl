// =============================================================
// TESSERACT 4D — ORDERED TEMPORAL MATTER (GLSL ES 3.00)
// Adapted from shadertoy_code/tesseract/code.md (Experiment 03)
// into Event Horizon's real-time WebGL2 HDR pipeline:
//   - Interlocking parity-grid DDA traversal (9 laminated physical sheets/beam)
//   - Event Horizon palette: obsidian/carbon, smoked bronze, aged brass,
//     brushed titanium-steel, champagne speculars & slate-cyan reflectors
//   - 4D W-coordinate breathing (Z/X) gently shifting sheet depths & glow
//   - Carved open cathedral bay around spawn & 4 real 3D portal alcoves
//   - True gl_FragDepth output so Kepler and portals occlude behind beams
//   - Linear HDR output (ACES/bloom/dither handled by src/post.glsl)
// =============================================================

in vec2 uv0;
out vec4 fragColor;

uniform sampler2D sky;
uniform mat3 frame;
uniform vec2 plane;
uniform vec3 eye;
uniform float uScale, uW, time, reduced, uQuality, uCamNear, uCamFar, uPixels;
uniform vec3 uPortals[4];

#define MAX_STEPS 30
#define LAYERS 9

const float PI = 3.14159265359;
const float TAU = 6.28318530718;

const float THICKNESS    = 0.215;
const float LAYER_GAP    = 0.022;
const float DEPTH_AMOUNT = 0.038;

const float SHADOW_POWER = 0.80;
const float REFLECTION   = 0.48;
const float GLASS_AMOUNT = 0.36;
const float LIGHT_POWER  = 0.82;
const float FOG_DENSITY  = 0.046;
const float MICRO_DETAIL = 1.15;

float hash11(float p) {
  p = fract(p * 0.1031);
  p *= p + 33.33;
  p *= p + p;
  return fract(p);
}

float hash21(vec2 p) {
  vec3 p3 = fract(p.xyx * vec3(0.1031, 0.1030, 0.0973));
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}

float hash31(vec3 p) {
  p = fract(p * 0.1031);
  p += dot(p, p.zyx + 31.32);
  return fract((p.x + p.y) * p.z);
}

float noise1(float x) {
  float i = floor(x);
  float f = fract(x);
  f = f * f * (3.0 - 2.0 * f);
  return mix(hash11(i), hash11(i + 1.0), f);
}

float filteredNoise(float x, float footprint) {
  float n = hash11(floor(x));
  return mix(n, 0.5, smoothstep(0.15, 1.1, footprint));
}

// Reference-matched Interstellar desaturated palette with rich dark shadows:
// deep charcoal -> smoked walnut -> muted umber -> dusty taupe -> warm parchment -> luminous cream.
vec3 materialPalette(float x) {
  vec3 a = vec3(0.010, 0.010, 0.010);
  vec3 b = vec3(0.026, 0.022, 0.018);
  vec3 c = vec3(0.068, 0.052, 0.038);
  vec3 d = vec3(0.138, 0.110, 0.082);
  vec3 e = vec3(0.240, 0.200, 0.155);
  vec3 f = vec3(0.365, 0.322, 0.258);
  vec3 g = vec3(0.545, 0.495, 0.415);

  x = clamp(x, 0.0, 0.9999) * 6.0;
  if (x < 1.0) return mix(a, b, fract(x));
  if (x < 2.0) return mix(b, c, fract(x));
  if (x < 3.0) return mix(c, d, fract(x));
  if (x < 4.0) return mix(d, e, fract(x));
  if (x < 5.0) return mix(e, f, fract(x));
  return mix(f, g, fract(x));
}

struct Hit {
  float t;
  float exitT;
  float id;
  float group;
  float axis;
  float layer;
  vec3 p;
  vec3 n;
  vec3 worldN;
  vec3 size;
  vec3 rd;
};

vec3 worldNormal(vec3 n, float axis) {
  if (axis == 1.0) return n.zxy;
  if (axis == 2.0) return n.yzx;
  return n;
}

bool boxIntersection(vec3 o, vec3 invD, vec3 size, out float tn, out float tf, out vec3 normal) {
  vec3 t0 = (-size - o) * invD;
  vec3 t1 = ( size - o) * invD;
  vec3 ta = min(t0, t1);
  vec3 tb = max(t0, t1);
  tn = max(max(ta.x, ta.y), ta.z);
  tf = min(min(tb.x, tb.y), tb.z);
  normal = -sign(invD) * step(ta.yzx, ta.xyz) * step(ta.zxy, ta.xyz);
  return tn < tf && tf > 0.0001;
}

// Keep central cathedral hall, axial sightline corridors & all 4 portal alcoves completely open!
bool isCarvedCell(vec3 worldCell) {
  vec3 c = worldCell + 0.5;
  // Open grand cathedral hall around spawn (0.5, 0.5, 0.5) & Chase camera behind it!
  vec3 dS = abs(c - vec3(0.5, 0.5, 0.8));
  if (dS.x < 1.25 && dS.y < 1.25 && dS.z < 1.65) return true;
  // Open central receding axial nave leading straight toward Return Portal (z = 2.5)
  if (abs(c.x - 0.5) < 0.75 && abs(c.y - 0.5) < 0.85 && c.z > -0.6 && c.z < 3.6) return true;
  // Open cross-corridors from the cathedral toward Quasar (right), White Hole (left) & Vesper (up)
  if (abs(c.y - 0.5) < 0.75 && abs(c.z - 1.5) < 0.75 && c.x > -1.5 && c.x < 2.6) return true;
  if (abs(c.x - 0.5) < 0.75 && abs(c.z - 1.5) < 0.75 && c.y > 0.0 && c.y < 2.1) return true;
  // Clear a crisp alcove around each portal so rotating rings never clip beams.
  for (int i = 0; i < 4; i++) {
    vec3 dp = abs(c - uPortals[i]);
    if (max(max(dp.x, dp.y), dp.z) < 0.78) return true;
  }
  return false;
}

void intersectMatter(vec3 ro, vec3 rd, vec3 cell, vec3 worldCell, float axis, float startT, float endT, float wWave, inout Hit hit) {
  vec2 parity = mod(cell.xy, 2.0);
  if (abs(parity.x - parity.y) < 0.5) return;
  if (isCarvedCell(worldCell)) return;

  float group = hash21(cell.xy + axis * 37.17);
  float width = THICKNESS + (group - 0.5) * 0.048;
  float height = THICKNESS + (hash11(group * 71.0) - 0.5) * 0.042;
  vec3 center = cell + 0.5;
  vec3 invD = (2.0 * step(vec3(0.0), rd) - 1.0) / max(abs(rd), vec3(0.000001));

  float bt, be; vec3 bn;
  vec3 bounds = vec3(width, height + DEPTH_AMOUNT * 1.45, 0.5);
  if (!boxIntersection(ro - center, invD, bounds, bt, be, bn)) return;
  if (bt > hit.t || be < startT) return;

  // Gentle 4D W-coordinate breathing shifts laminated sheets coherently!
  float wCell = sin(uW * 3.14159 + group * TAU + wWave) * 0.45;
  float count = float(LAYERS);

  for (int j = 0; j < LAYERS; j++) {
    float index = float(j);
    float seed = group * 137.0 + index * 19.71;
    float id = hash11(seed);

    float boundaryA = index / count;
    float boundaryB = (index + 1.0) / count;
    if (j > 0) boundaryA += (hash11(group * 89.0 + index) - 0.5) * 0.38 / count;
    if (j < LAYERS - 1) boundaryB += (hash11(group * 89.0 + index + 1.0) - 0.5) * 0.38 / count;

    float x0 = mix(-width, width, boundaryA);
    float x1 = mix(-width, width, boundaryB);
    float localDepth = (hash11(seed * 2.17) - 0.5) * DEPTH_AMOUNT
                     + sin(index * 1.1 + wCell * 2.8) * DEPTH_AMOUNT * 0.38;
    float ySize = height + localDepth;
    float endCut = smoothstep(0.76, 0.96, id) * 0.042;

    vec3 size = vec3(0.5 * (x1 - x0) * (1.0 - LAYER_GAP), ySize, 0.5 - endCut);
    vec3 c = center + vec3((x0 + x1) * 0.5, localDepth * 0.32, 0.0);
    vec3 o = ro - c;

    float tn, tf; vec3 normal;
    if (!boxIntersection(o, invD, size, tn, tf, normal)) continue;
    if (tn < 0.0001) continue;
    if (tn < startT - 0.0002 || tn > endT + 0.0002) continue;
    if (tn >= hit.t) continue;
    if (abs(normal.z) > 0.5 && endCut < 0.00001) continue;

    hit.t = tn;
    hit.exitT = tf;
    hit.id = id;
    hit.group = group;
    hit.axis = axis;
    hit.layer = index;
    hit.p = o + rd * tn;
    hit.n = normal;
    hit.worldN = worldNormal(normal, axis);
    hit.size = size;
    hit.rd = rd;
  }
}

Hit traceScene(vec3 ro, vec3 rd, int maxIterations, float wWave) {
  Hit hit;
  hit.t = 1000.0;
  hit.exitT = 1000.0;
  hit.id = 0.0;
  hit.group = 0.0;
  hit.axis = 0.0;
  hit.layer = 0.0;
  hit.p = vec3(0.0);
  hit.n = vec3(0.0);
  hit.worldN = vec3(0.0);
  hit.size = vec3(1.0);
  hit.rd = rd;

  vec3 cell = floor(ro);
  vec3 dir = 2.0 * step(vec3(0.0), rd) - 1.0;
  vec3 delta = 1.0 / max(abs(rd), vec3(0.000001));
  vec3 side = (dir * (cell - ro) + dir * 0.5 + 0.5) * delta;
  float startT = 0.0;

  for (int i = 0; i < MAX_STEPS; i++) {
    if (i >= maxIterations) break;
    float endT = min(min(side.x, side.y), side.z);

    intersectMatter(ro, rd, cell, cell, 0.0, startT, endT, wWave, hit);
    intersectMatter(ro.yzx, rd.yzx, cell.yzx, cell, 1.0, startT, endT, wWave, hit);
    intersectMatter(ro.zxy, rd.zxy, cell.zxy, cell, 2.0, startT, endT, wWave, hit);

    if (hit.t < endT + 0.0001) break;

    vec3 mask = step(side.xyz, side.yzx) * step(side.xyz, side.zxy);
    startT = endT;
    side += mask * delta;
    cell += mask * dir;
  }
  return hit;
}

vec3 surfaceMatter(Hit h, out float metallic, out float roughness) {
  vec3 p = h.p;
  vec3 n = h.n;
  float seed = h.group * 137.0 + h.layer * 19.71;
  float u = (abs(n.x) > 0.5 ? p.y : p.x) * MICRO_DETAIL;

  float footprint = max(0.00001, h.t / max(320.0, uPixels));
  footprint /= max(0.12, abs(dot(n, h.rd)));

  float broad = noise1(u * 13.0 + seed);
  float secondary = noise1(u * 48.0 + seed * 7.0);
  float a = filteredNoise(u * 155.0 + seed * 3.0, footprint * 155.0);
  float b = filteredNoise(u * 480.0 + seed * 8.0, footprint * 480.0);
  float c = filteredNoise(u * 1280.0 + seed * 2.0, footprint * 1280.0);

  float value = broad * 0.18 + secondary * 0.16 + a * 0.24 + b * 0.18 + c * 0.10 + h.id * 0.14;
  value = smoothstep(0.16, 0.92, value);

  vec3 col = materialPalette(value);

  float family = hash11(seed * 3.117);
  float silver = smoothstep(0.62, 0.86, family);
  float graphite = 1.0 - smoothstep(0.12, 0.38, family);

  // Dusty slate-steel and deep charcoal spines matching the IMAX reference.
  vec3 steel = vec3(0.125, 0.145, 0.162) * (0.28 + value * 1.25);
  vec3 carbon = vec3(0.022, 0.022, 0.022) * (0.35 + value * 1.15);

  col = mix(col, steel, silver * 0.78);
  col = mix(col, carbon, graphite * 0.72);
  col *= 0.86 + 0.20 * noise1(p.z * 2.2 + h.group * 31.0);

  // Dense multi-scale longitudinal temporal spines / filaments (anti-aliased).
  float spineA = abs(fract(u * 110.0 + seed) - 0.5);
  float spineB = abs(fract(u * 290.0 + seed * 3.7) - 0.5);
  float filA = (1.0 - smoothstep(0.03, 0.14, spineA)) * (1.0 - smoothstep(0.12, 0.85, footprint * 110.0));
  float filB = (1.0 - smoothstep(0.05, 0.18, spineB)) * (1.0 - smoothstep(0.10, 0.75, footprint * 290.0));
  float groove = mix(0.66, 1.0, smoothstep(0.0, 0.09, spineA));
  col *= groove;
  vec3 filTint = mix(vec3(0.105, 0.094, 0.074), vec3(0.072, 0.092, 0.108), smoothstep(0.0, 1.0, max(0.0, uW)));
  col += filTint * (filA * 0.65 + filB * 0.45);

  metallic = clamp(0.16 + silver * 0.36 + graphite * 0.18, 0.0, 0.68);
  roughness = mix(0.42, 0.82, hash11(seed * 6.75));

  if (abs(n.z) > 0.5) {
    vec2 uv = p.xy / max(vec2(0.0001), h.size.xy);
    vec2 grid = uv * vec2(2.0, 7.0);
    vec2 cell = floor(grid);
    vec2 edge = abs(fract(grid) - 0.5);
    float f = hash21(cell + seed);
    float aa = smoothstep(0.08, 0.55, footprint * 42.0);
    float plate = mix(0.26, 0.54, mix(f, 0.42, aa));
    float border = 1.0 - smoothstep(0.41, 0.50, max(edge.x, edge.y));
    float brush = 0.90 + 0.10 * noise1(uv.y * 28.0 + seed);
    vec3 plateCol = mix(materialPalette(plate), steel * 0.72, silver * 0.55);
    col = plateCol * brush * (0.62 + 0.38 * border);
    metallic = clamp(metallic * 0.78 + 0.12, 0.0, 0.92);
    roughness = mix(0.26, 0.48, f);
  }
  return col;
}

vec3 reflectionEnvironment(vec3 r) {
  float azimuth = atan(r.z, r.x);
  float a = noise1(azimuth * 5.0 + 11.0);
  float b = noise1(azimuth * 19.0 + 8.0);
  vec3 col = mix(vec3(0.042, 0.041, 0.039), vec3(0.155, 0.142, 0.118), a * b);

  float cool = pow(max(0.0, dot(r, normalize(vec3(-0.83, 0.24, 0.64)))), 8.0);
  float warm = pow(max(0.0, dot(r, normalize(vec3(0.44, 0.78, -0.28)))), 10.0);
  col += cool * vec3(0.34, 0.40, 0.46);
  col += warm * vec3(0.56, 0.49, 0.36);

  float strip = exp(-abs(r.y - 0.19) * 20.0);
  col += vec3(0.26, 0.25, 0.22) * strip * (0.25 + 0.75 * a);
  return col;
}

// Luminous frosted cream-ivory window light pooling tightly around Tesseract intersections.
vec3 junctionLight(vec3 p, vec3 n) {
  vec3 cell = floor(p);
  vec3 center = cell + 0.5;
  float id = hash31(cell + 17.0);
  vec3 offset = vec3(hash11(id * 71.0), hash11(id * 13.0), hash11(id * 37.0)) - 0.5;
  vec3 lightPos = center + offset * 0.26;
  vec3 delta = lightPos - p;
  float dist = length(delta);
  vec3 l = delta / max(dist, 0.0001);
  float diffuse = max(dot(n, l), 0.0) * 0.85 + 0.15;
  float atten = 1.0 / (1.0 + dist * dist * 6.5);
  float intensity = 0.08 + smoothstep(0.40, 0.94, id) * 1.85;
  vec3 color = mix(vec3(1.52, 1.34, 0.98), vec3(0.76, 0.86, 0.96), smoothstep(0.76, 0.96, id));
  float fade = 1.0 - smoothstep(0.32, 0.72, dist);
  return color * diffuse * atten * intensity * fade * 3.8;
}

// Smooth, grain-free 6-sample atmospheric light glow radiating tightly from active junctions.
vec3 latticeHaze(vec3 ro, vec3 rd, float maxT, float wWave) {
  vec3 acc = vec3(0.0);
  float capT = min(maxT, 9.5);
  for (int i = 0; i < 6; i++) {
    float f = (float(i) + 0.5) / 6.0;
    float t = capT * f;
    vec3 p = ro + rd * t;
    vec3 cell = floor(p);
    vec3 center = cell + 0.5;
    float id = hash31(cell + 17.0);
    float glowOn = smoothstep(0.48, 0.94, id);
    if (glowOn < 0.01) continue;
    float d2 = dot(p - center, p - center);
    float pool = exp(-d2 * 7.2) * glowOn;
    float pulse = 0.90 + 0.10 * sin(wWave * 1.4 + id * TAU);
    vec3 tint = mix(vec3(1.22, 1.08, 0.80), vec3(0.72, 0.82, 0.92), smoothstep(0.76, 0.96, id));
    acc += tint * pool * pulse;
  }
  return acc * smoothstep(0.35, 2.8, capT) * 0.11;
}

// Soft ambient glow spilled into the metallic canyon by the 4 dimensional portals!
vec3 portalGlow(vec3 p, vec3 n) {
  vec3 acc = vec3(0.0);
  vec3 pCol[4];
  pCol[0] = vec3(1.05, 0.72, 0.32); // Black Hole return (gold)
  pCol[1] = vec3(0.95, 0.62, 0.24); // Quasar (amber-gold)
  pCol[2] = vec3(0.68, 0.88, 1.18); // White Hole (pearl-blue)
  pCol[3] = vec3(0.32, 0.82, 1.15); // Vesper (cyan-blue)
  for (int i = 0; i < 4; i++) {
    vec3 d = uPortals[i] - p;
    float d2 = dot(d, d);
    if (d2 < 6.25) {
      float invL = inversesqrt(max(0.01, d2));
      float ndl = max(0.0, dot(n, d * invL));
      acc += pCol[i] * (ndl * 0.85 + 0.15) / (1.0 + d2 * 2.2) * 1.15;
    }
  }
  return acc;
}

vec3 shade(Hit h, vec3 worldP, vec3 worldRD, bool useShadow, float wWave) {
  float metallic, roughness;
  vec3 albedo = surfaceMatter(h, metallic, roughness);
  vec3 n = h.worldN;
  vec3 view = -worldRD;
  vec3 lightDir = normalize(vec3(-0.53, 0.83, -0.37));
  float ndl = max(dot(n, lightDir), 0.0);

  float shadow = 1.0;
  if (useShadow && ndl > 0.001) {
    Hit blocker = traceScene(worldP + n * 0.0007, lightDir, 4, wWave);
    float occlusion = 1.0 - smoothstep(0.02, 1.85, blocker.t);
    shadow = 1.0 - occlusion * SHADOW_POWER;
  }

  vec3 ambient = mix(vec3(0.068, 0.060, 0.050), vec3(0.095, 0.102, 0.112), n.y * 0.5 + 0.5);
  float zone = noise1(dot(worldP, vec3(0.72, 0.61, 0.43)));
  ambient *= 0.62 + 0.68 * zone;

  vec3 direct = vec3(0.96, 0.88, 0.74) * ndl * shadow * LIGHT_POWER;
  vec3 local = junctionLight(worldP, n) + portalGlow(worldP, n);
  vec3 col = albedo * (ambient + direct + local);

  vec3 halfVector = normalize(lightDir + view);
  float nh = max(dot(n, halfVector), 0.0);
  float spec = pow(nh, mix(68.0, 10.0, roughness));
  vec3 specColor = mix(vec3(0.60, 0.64, 0.68), vec3(0.94, 0.86, 0.70), 0.48);
  col += specColor * spec * shadow * (0.06 + metallic * 0.32);

  float fres = 1.0 - clamp(dot(n, view), 0.0, 1.0);
  float fres4 = fres * fres * fres * fres;
  vec3 r = reflect(worldRD, n);
  col += reflectionEnvironment(r) * REFLECTION * (0.05 + 0.22 * metallic + 0.22 * fres4) * (1.0 - roughness * 0.62);

  vec3 q = abs(h.p / max(vec3(0.0001), h.size));
  vec3 edge = 1.0 - q;
  float nearestEdge = abs(h.n.x) > 0.5 ? min(edge.y, edge.z) : (abs(h.n.y) > 0.5 ? min(edge.x, edge.z) : min(edge.x, edge.y));
  float contact = smoothstep(0.0, 0.14, nearestEdge);
  col *= 0.66 + 0.34 * contact;

  float rim = 1.0 - smoothstep(0.002, 0.036, nearestEdge);
  col += vec3(0.145, 0.132, 0.106) * rim * (0.28 + 0.72 * ndl) * shadow;

  if (abs(h.n.z) > 0.5) {
    float emissive = smoothstep(0.80, 0.97, hash11(h.id * 37.0));
    col += mix(vec3(1.12, 0.98, 0.74), vec3(0.68, 0.80, 0.92), max(0.0, uW) * 0.45) * emissive * 0.42;
  }
  return col;
}

vec3 sampleSky(vec3 worldDir, float dim) {
  float u = atan(worldDir.z, worldDir.x) / TAU + 0.5;
  float v = asin(clamp(worldDir.y, -1.0, 1.0)) / PI + 0.5;
  return texture(sky, vec2(u, v)).rgb * dim;
}

void main() {
  vec2 screen = 2.0 * uv0 - 1.0;
  vec2 uv = screen * plane;
  vec3 worldRay = normalize(frame * vec3(uv, -1.0));
  vec3 camFwd = normalize(frame * vec3(0.0, 0.0, -1.0));

  vec3 ro = eye * uScale;
  vec3 rd = worldRay;

  float tAnim = time * (reduced > 0.5 ? 0.12 : 0.45);
  float wWave = tAnim * 0.42;

  int maxSteps = uQuality > 4.5 ? 28 : uQuality > 3.2 ? 22 : 16;
  bool useShadow = uQuality > 3.2;
  bool useGlass = uQuality > 3.2;

  Hit hit = traceScene(ro, rd, maxSteps, wWave);

  vec3 background = sampleSky(worldRay, 0.025) + vec3(0.014, 0.014, 0.014);
  vec3 col = background;
  float depth = 1.0;

  if (hit.t < 999.0) {
    vec3 p = ro + rd * hit.t;
    col = shade(hit, p, rd, useShadow, wWave);

    if (useGlass) {
      float glass = smoothstep(0.79, 0.965, hash11(hit.id * 113.0)) * GLASS_AMOUNT;
      if (glass > 0.01) {
        vec3 nextOrigin = ro + rd * (hit.exitT + 0.00035);
        Hit behind = traceScene(nextOrigin, rd, 12, wWave);
        vec3 inner = background;
        if (behind.t < 999.0) {
          vec3 backP = nextOrigin + rd * behind.t;
          behind.t += hit.exitT;
          inner = shade(behind, backP, rd, false, wWave);
        }
        vec3 tint = vec3(0.79, 0.84, 0.86);
        col = mix(col, inner * tint + col * 0.28, glass);
      }
    }

    float fog = 1.0 - exp(-hit.t * FOG_DENSITY);
    vec3 fogColor = mix(vec3(0.018, 0.017, 0.016), vec3(0.015, 0.016, 0.018), max(0.0, worldRay.y * 0.5 + 0.5));
    fogColor = mix(fogColor, vec3(0.022, 0.018, 0.014), max(0.0, -uW) * 0.35);
    col = mix(col, fogColor, fog);

    // Exact linear world-unit depth so portals & Kepler occlude properly behind beams!
    float tWorld = hit.t / max(1e-4, uScale);
    float zView = max(uCamNear, tWorld * max(0.001, dot(worldRay, camFwd)));
    float ndcZ = (uCamFar + uCamNear) / (uCamFar - uCamNear)
      - (2.0 * uCamFar * uCamNear) / ((uCamFar - uCamNear) * zView);
    depth = clamp(ndcZ * 0.5 + 0.5, 0.0, 0.99999);
  }

  // Soft volumetric dust haze radiating from glowing lattice intersections.
  col += latticeHaze(ro, rd, hit.t < 999.0 ? hit.t : 12.0, wWave);

  // Output linear HDR (src/post.glsl applies ACES rolloff, bloom, micro-diffraction & dithering).
  fragColor = vec4(max(col, vec3(0.0)), 1.0);
  gl_FragDepth = depth;
}
