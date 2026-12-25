import { Vector3 as V, DirectionalLight, HemisphereLight, Scene, Color } from 'three'

// World 8 — Apollonian Kaleidoscope (adapted from shadertoy_code/fractal_какойто.md).
// Identical CPU/GPU distance estimator so ship collisions, wall sliding,
// camera spring-arm clamping and hardware gl_FragDepth match 1:1.
export const MANIFOLD_SHIP_SCALE = 0.055
// Tight hull radius so Kepler can fly right up to fractal lace walls before contacting.
export const MANIFOLD_SHIP_RADIUS = 0.085
export const TUNNEL_RADIUS = 3.2

export function canyonPath(z: number, out = new V()): V {
  return out.set(Math.cos(z * 0.07) * 16.0, 0.0, z)
}

export const manifoldSpawn  = canyonPath(0.0)
export const manifoldReturn = canyonPath(-7.5)
export const manifoldNode   = canyonPath(16.0)
export const manifoldEcho   = canyonPath(38.0)

function wrap(a: number, b: number): number {
  const span = 2.0 * b
  return (((a + b) % span) + span) % span - b
}

export function apollonianDECoords(x: number, y: number, z: number): number {
  // Mirrors apollonian(p) in src/manifold.glsl identically.
  let px = x / 16.0
  let py = z / 16.0
  let pz = (y - 2.0) / 16.0
  let w = 1.0
  for (let i = 0; i < 6; i++) {
    px = wrap(px, 0.5)
    py = wrap(py, 1.0)
    pz = wrap(pz, 1.5)
    const r2 = px * px + py * py + pz * pz
    const s = 2.0 / Math.max(r2, 1e-6)
    px *= s; py *= s; pz *= s
    w *= s
  }
  return (Math.hypot(px, py, pz) / w) * 6.0
}

export function manifoldDECoords(x: number, y: number, z: number, _time = 0): number {
  const pathX = Math.cos(z * 0.07) * 16.0
  const dx = x - pathX
  const tunnel = TUNNEL_RADIUS - Math.hypot(dx, y)
  const apo = apollonianDECoords(x, y, z)
  // Smooth open chambers around spawn and return black hole so nothing clips the ship.
  const dRet = Math.hypot(x - manifoldReturn.x, y - manifoldReturn.y, z - manifoldReturn.z) - 2.9
  const dBase = Math.max(tunnel, apo)
  return Math.max(dBase, -dRet)
}

export function manifoldDE(p: V, time = 0): number {
  return manifoldDECoords(p.x, p.y, p.z, time)
}

export function manifoldNormal(p: V, out: V, time = 0, eps = 0.024): V {
  const d1 = manifoldDECoords(p.x + eps, p.y - eps, p.z - eps, time)
  const d2 = manifoldDECoords(p.x - eps, p.y - eps, p.z + eps, time)
  const d3 = manifoldDECoords(p.x - eps, p.y + eps, p.z - eps, time)
  const d4 = manifoldDECoords(p.x + eps, p.y + eps, p.z + eps, time)
  out.set(d1 - d2 - d3 + d4, -d1 - d2 + d3 + d4, -d1 + d2 - d3 + d4)
  if (out.lengthSq() < 1e-10) return out.set(0, 1, 0)
  return out.normalize()
}

const _n = new V()
const _dir = new V()

export function resolveManifoldContact(p: V, v: V, time = 0): void {
  for (let i = 0; i < 4; i++) {
    const d = manifoldDE(p, time)
    if (d >= MANIFOLD_SHIP_RADIUS) return
    manifoldNormal(p, _n, time, 0.022)
    const push = Math.max(0.002, MANIFOLD_SHIP_RADIUS - d)
    p.addScaledVector(_n, push)
    const vn = v.dot(_n)
    if (vn < 0) {
      v.addScaledVector(_n, -1.08 * vn)
      v.multiplyScalar(0.90)
    }
  }
}

export function clampManifoldCamera(shipPos: V, camWorldPos: V, out: V, time = 0): V {
  _dir.subVectors(camWorldPos, shipPos)
  const maxDist = _dir.length()
  if (maxDist < 1e-5) return out.copy(camWorldPos)
  _dir.divideScalar(maxDist)
  const pad = 0.055
  let t = 0.05
  for (let i = 0; i < 18; i++) {
    const d = manifoldDECoords(shipPos.x + _dir.x * t, shipPos.y + _dir.y * t, shipPos.z + _dir.z * t, time)
    if (d < pad) {
      const safe = Math.max(0.08, t - (pad - d) * 0.65)
      return out.copy(shipPos).addScaledVector(_dir, safe)
    }
    t += Math.max(0.04, d * 0.85)
    if (t >= maxDist) break
  }
  return out.copy(camWorldPos)
}

const _key = new Color(0xaef2dc)
const _rim = new Color(0xe08fb8)
const _ambTop = new Color(0x7ac8b8)
const _ambBot = new Color(0x4a2944)

export function applyManifoldLighting(
  time: number,
  reduced: boolean,
  sun: DirectionalLight,
  rim: DirectionalLight,
  bounce: DirectionalLight,
  ambient: HemisphereLight,
  scene: Scene
): void {
  const pulse = reduced ? 0 : Math.sin(time * 0.55) * 0.14
  sun.color.copy(_key)
  sun.position.set(14, 16, 12)
  sun.intensity = 2.7 + pulse
  rim.color.copy(_rim)
  rim.position.set(-14, -10, -14)
  rim.intensity = 1.9 - pulse * 0.5
  bounce.color.setHex(0xffd278)
  bounce.position.set(4, 12, -10)
  bounce.intensity = 1.05
  ambient.color.copy(_ambTop)
  ambient.groundColor.copy(_ambBot)
  ambient.intensity = 0.78
  scene.environmentIntensity = 0.65
}
