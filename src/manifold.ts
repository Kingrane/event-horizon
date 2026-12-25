import { Vector3 as V, DirectionalLight, HemisphereLight, Scene, Color } from 'three'

// World 8 — Apollonian Kaleidoscope (monumental twisted 3D fractal cathedral).
// Identical CPU/GPU distance estimator so ship collisions, wall sliding,
// camera spring-arm clamping and hardware gl_FragDepth match 1:1.
export const MANIFOLD_SHIP_SCALE = 0.018
// Tight hull radius relative to Kepler's visible wingspan (~0.067 at scale 0.018).
export const MANIFOLD_SHIP_RADIUS = 0.068

export function canyonPath(z: number, out = new V()): V {
  return out.set(
    Math.cos(z * 0.032) * 28.0 + Math.sin(z * 0.013) * 14.0,
    Math.sin(z * 0.025) * 16.0 + Math.cos(z * 0.011) * 8.0,
    z
  )
}

// Monumental breathing radius: sweeping gorges alternating with colossal cathedral domes.
export function tunnelRadiusAt(z: number): number {
  const wave = 0.5 + 0.5 * Math.sin(z * 0.048 - 0.6)
  return 8.2 + 5.6 * Math.pow(wave, 1.6) + 2.4 * Math.sin(z * 0.019)
}

export const manifoldSpawn  = canyonPath(0.0)
export const manifoldReturn = canyonPath(-14.0)
export const manifoldNode   = canyonPath(38.0)
export const manifoldEcho   = canyonPath(88.0)

function wrap(a: number, b: number): number {
  const span = 2.0 * b
  return (((a + b) % span) + span) % span - b
}

// Matches GLSL column-major mat2(c, -s, s, c) * vec2(x, y):
//   x' = c*x + s*y,  y' = -s*x + c*y
const COS_F = Math.cos(0.46)
const SIN_F = Math.sin(0.46)

export function apollonianDECoords(x: number, y: number, z: number): number {
  const cx = Math.cos(z * 0.032) * 28.0 + Math.sin(z * 0.013) * 14.0
  const cy = Math.sin(z * 0.025) * 16.0 + Math.cos(z * 0.011) * 8.0
  let qx = x - cx
  let qy = y - cy
  const twist = z * 0.024 + Math.sin(z * 0.011) * 1.35
  const ct = Math.cos(twist), st = Math.sin(twist)
  const rx = ct * qx + st * qy
  const ry = -st * qx + ct * qy
  qx = rx
  qy = ry

  // Swap y/z and scale up vs earlier prototype for cyclopean arches.
  let px = qx / 30.0
  let py = z / 30.0
  let pz = (qy - 3.2) / 30.0
  let w = 1.0
  for (let i = 0; i < 6; i++) {
    px = wrap(px, 0.55)
    py = wrap(py, 0.98)
    pz = wrap(pz, 1.38)
    const r2 = px * px + py * py + pz * pz
    const s = 2.0 / Math.max(r2, 1e-6)
    px *= s; py *= s; pz *= s
    w *= s
    // Golden-angle twist breaks orthogonal grid repetition into sweeping spiral vaults.
    const nx = COS_F * px + SIN_F * pz
    const nz = -SIN_F * px + COS_F * pz
    px = nx
    pz = nz
  }
  // Subtract slight shell thickness so fractal lobes form solid 3D ribs & vaults.
  return (Math.hypot(px, py, pz) / w) * 11.2 - 0.08
}

export function manifoldDECoords(x: number, y: number, z: number, _time = 0): number {
  const cx = Math.cos(z * 0.032) * 28.0 + Math.sin(z * 0.013) * 14.0
  const cy = Math.sin(z * 0.025) * 16.0 + Math.cos(z * 0.011) * 8.0
  const rAxis = Math.hypot(x - cx, y - cy)
  const tr = tunnelRadiusAt(z)
  const tunnel = tr - rAxis
  const apo = apollonianDECoords(x, y, z)
  const dRet = Math.hypot(x - manifoldReturn.x, y - manifoldReturn.y, z - manifoldReturn.z) - 5.2
  return Math.max(Math.max(tunnel, apo), -dRet)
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
  if (out.lengthSq() < 1e-10) {
    // Guaranteed outward escape direction toward the open canyon centerline.
    const cx = Math.cos(p.z * 0.032) * 28.0 + Math.sin(p.z * 0.013) * 14.0
    const cy = Math.sin(p.z * 0.025) * 16.0 + Math.cos(p.z * 0.011) * 8.0
    out.set(cx - p.x, cy - p.y, 0)
    if (out.lengthSq() < 1e-10) return out.set(0, 1, 0)
  }
  return out.normalize()
}

const _n = new V()
const _dir = new V()
const _center = new V()

export function resolveManifoldContact(p: V, v: V, time = 0): void {
  for (let i = 0; i < 4; i++) {
    const d = manifoldDE(p, time)
    if (d >= MANIFOLD_SHIP_RADIUS) return
    manifoldNormal(p, _n, time, 0.02)
    const push = Math.max(0.002, MANIFOLD_SHIP_RADIUS - d)
    p.addScaledVector(_n, push)
    const vn = v.dot(_n)
    if (vn < 0) {
      v.addScaledVector(_n, -1.08 * vn)
      v.multiplyScalar(0.90)
    }
  }
  // Failsafe recovery: if ever wedged in a tight fractal crease or drifted far past side caverns,
  // smoothly slide back toward the open canyon axis.
  const finalD = manifoldDE(p, time)
  canyonPath(p.z, _center)
  _dir.subVectors(_center, p)
  const rOut = Math.hypot(_dir.x, _dir.y)
  const maxRoam = tunnelRadiusAt(p.z) + 18.0
  if (rOut > maxRoam) {
    const inv = 1 / rOut
    const nx = _dir.x * inv, ny = _dir.y * inv
    p.x += nx * (rOut - maxRoam)
    p.y += ny * (rOut - maxRoam)
    const vn = v.x * nx + v.y * ny
    if (vn < 0) { v.x -= nx * vn; v.y -= ny * vn }
  } else if (finalD < MANIFOLD_SHIP_RADIUS * 0.5 && rOut > 1e-4) {
    _dir.divideScalar(_dir.length())
    p.addScaledVector(_dir, Math.min(rOut, MANIFOLD_SHIP_RADIUS - finalD + 0.08))
    const vn = v.dot(_dir)
    if (vn < 0) v.addScaledVector(_dir, -vn)
  }
}

export function clampManifoldCamera(shipPos: V, camWorldPos: V, out: V, time = 0): V {
  _dir.subVectors(camWorldPos, shipPos)
  const maxDist = _dir.length()
  if (maxDist < 1e-5) return out.copy(camWorldPos)
  _dir.divideScalar(maxDist)
  const pad = 0.035
  let t = 0.03
  for (let i = 0; i < 18; i++) {
    const d = manifoldDECoords(shipPos.x + _dir.x * t, shipPos.y + _dir.y * t, shipPos.z + _dir.z * t, time)
    if (d < pad) {
      const safe = Math.max(0.05, t - (pad - d) * 0.65)
      return out.copy(shipPos).addScaledVector(_dir, safe)
    }
    t += Math.max(0.03, d * 0.85)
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
