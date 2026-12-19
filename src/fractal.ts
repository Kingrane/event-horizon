import { Vector3 as V } from 'three'

// David Hoskins' "Fractal Explorer" (Shadertoy 4s3GW2) distance estimator,
// mirrored identically on CPU and GPU (src/fractal.glsl) so ship collisions
// and camera spring-arm clamping match the raymarched architecture exactly.
export const FRACTAL_WORLD_SCALE = 6.0
export const FRACTAL_SHIP_SCALE = 0.015
// Tightly wraps Kepler's visible wingspan (~0.075 in fractal world units)
// so pilots can slip through smaller fractal arches without affecting other worlds.
export const FRACTAL_SHIP_RADIUS = 0.085

export const fractalSpawn = new V(1, -1.3, 1).multiplyScalar(FRACTAL_WORLD_SCALE)
export const fractalReturn = new V(-1, -1.3, -3).multiplyScalar(FRACTAL_WORLD_SCALE)
export const fractalCore = new V(1, -1.3, -3).multiplyScalar(FRACTAL_WORLD_SCALE)
export const fractalEcho = new V(-1, -1.3, -5).multiplyScalar(FRACTAL_WORLD_SCALE)

export function fractalDECoords(x: number, y: number, z: number): number {
  const s = 1 / FRACTAL_WORLD_SCALE
  // p = p.xzy (matches code.md)
  let px = x * s, py = z * s, pz = y * s
  let scale = 1
  for (let i = 0; i < 12; i++) {
    px = 2 * (px < -1 ? -1 : px > 1 ? 1 : px) - px
    py = 2 * (py < -1 ? -1 : py > 1 ? 1 : py) - py
    pz = 2 * (pz < -1.3 ? -1.3 : pz > 1.3 ? 1.3 : pz) - pz
    const r2 = px * px + py * py + pz * pz
    const k = Math.max(2 / Math.max(1e-8, r2), 0.027)
    px *= k; py *= k; pz *= k
    scale *= k
  }
  const l = Math.hypot(px, py)
  let rxy = l - 4.0
  const n = l * pz
  rxy = Math.max(rxy, -n * 0.25)
  return (rxy / Math.abs(scale)) * FRACTAL_WORLD_SCALE
}

export function fractalDE(p: V): number {
  return fractalDECoords(p.x, p.y, p.z)
}

export function fractalNormal(p: V, out: V, eps = 0.012): V {
  const d1 = fractalDECoords(p.x + eps, p.y - eps, p.z - eps)
  const d2 = fractalDECoords(p.x - eps, p.y - eps, p.z + eps)
  const d3 = fractalDECoords(p.x - eps, p.y + eps, p.z - eps)
  const d4 = fractalDECoords(p.x + eps, p.y + eps, p.z + eps)
  out.set(d1 - d2 - d3 + d4, -d1 - d2 + d3 + d4, -d1 + d2 - d3 + d4)
  if (out.lengthSq() < 1e-10) return out.set(0, 1, 0)
  return out.normalize()
}

const _n = new V()
const _dir = new V()

export function resolveFractalContact(p: V, v: V): void {
  for (let iter = 0; iter < 4; iter++) {
    const d = fractalDE(p)
    if (d >= FRACTAL_SHIP_RADIUS) return
    fractalNormal(p, _n, 0.009)
    const push = Math.max(0.001, FRACTAL_SHIP_RADIUS - d)
    p.addScaledVector(_n, push)
    const vn = v.dot(_n)
    if (vn < 0) {
      // Gentle elastic bounce + smooth tangential wall sliding
      v.addScaledVector(_n, -1.2 * vn)
      v.multiplyScalar(0.86)
    }
  }
}

export function clampFractalCamera(shipPos: V, camWorldPos: V, out: V): V {
  _dir.subVectors(camWorldPos, shipPos)
  const maxDist = _dir.length()
  if (maxDist < 1e-5) return out.copy(camWorldPos)
  _dir.divideScalar(maxDist)
  const pad = 0.065
  let t = 0.06
  for (let i = 0; i < 16; i++) {
    const d = fractalDECoords(shipPos.x + _dir.x * t, shipPos.y + _dir.y * t, shipPos.z + _dir.z * t)
    if (d < pad) {
      const safe = Math.max(0.08, t - (pad - d) * 0.65)
      return out.copy(shipPos).addScaledVector(_dir, safe)
    }
    t += Math.max(0.04, d * 0.85)
    if (t >= maxDist) break
  }
  return out.copy(camWorldPos)
}
