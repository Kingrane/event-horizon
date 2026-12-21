import { noiseField, type Elevation } from './rime-height.ts'
import { smooth, type Region } from './surface-types.ts'

export const padHeight = 0

const sstep = (x: number, a: number, b: number) => smooth((x - a) / (b - a))

const next = (h: number) => (Math.imul(h, 1664525) + 1013904223) | 0

// Narrow flat terraced benches on an inner crater wall.
function wallT(t: number, steps: number) {
  const y = t * steps
  const i = Math.floor(y)
  return (i + smooth((y - i - 0.16) / 0.24)) / steps
}

// Major craters shared with orbital-selen.glsl: x, y, z, angular radius,
// depth, rim height, central peak. Both sides must keep the same list.
const MAJOR: readonly (readonly number[])[] = [
  [0.285, 0.9444, 0.1638, 0.096, 1.12, 0.27, 0],
  [-0.5524, 0.8333, -0.0214, 0.078, 0.84, 0.30, 0.19],
  [0.469, 0.7222, -0.5083, 0.067, 1.15, 0.29, 0.18],
  [-0.0662, 0.6111, 0.7888, 0.078, 0.87, 0.28, 0],
  [-0.8038, 0.5, -0.3224, 0.081, 0.78, 0.21, 0.17],
  [0.8221, 0.3889, -0.4158, 0.113, 0.99, 0.25, 0.21],
  [-0.7159, 0.2778, 0.6405, 0.089, 0.87, 0.28, 0.20],
  [-0.3951, 0.1667, -0.9034, 0.106, 1.15, 0.28, 0],
  [0.9281, 0.0556, 0.3683, 0.098, 0.98, 0.30, 0],
  [-0.9983, -0.0556, 0.0197, 0.088, 0.95, 0.30, 0.24],
  [0.7695, -0.1667, -0.6165, 0.062, 1.13, 0.27, 0],
  [0.0799, -0.2778, 0.9573, 0.080, 1.07, 0.25, 0.22],
  [-0.7011, -0.3889, -0.5976, 0.095, 0.86, 0.27, 0.25],
  [0.8281, -0.5, 0.2536, 0.057, 0.82, 0.22, 0.25],
  [-0.5409, -0.6111, 0.5779, 0.119, 0.97, 0.32, 0],
  [-0.0773, -0.7222, -0.6873, 0.089, 0.85, 0.28, 0.20],
  [0.1935, -0.8333, 0.5178, 0.113, 1.17, 0.30, 0.17],
  [-0.2593, -0.9444, -0.202, 0.115, 1.13, 0.31, 0]
]

// Crater profile in normalised radius q: flat floor, three terraced wall
// benches, raised rim and a soft ejecta apron. Returns signed units; callers
// scale with metres per unit.
function majorHeight(p: readonly number[], q: number) {
  if (q >= 1.75) return 0
  const dep = p[4], rimH = p[5], peakH = p[6]
  const crest = Math.exp(-Math.pow((q - 1) / 0.14, 2))
  const apron = 0.24 * Math.exp(-Math.pow((q - 0.98) / 0.44, 2))
  let h = rimH * (crest + apron) * (1 - sstep(q, 1.25, 1.75))
  if (q < 1) {
    const t = Math.max(0, (q - 0.38) / 0.62)
    h -= dep * (1 - wallT(t, 3))
    if (peakH) h += peakH * Math.exp(-Math.pow(q / 0.24, 2))
  }
  return h
}

function majorFields(x: number, y: number, z: number) {
  let height = 0
  for (const p of MAJOR) {
    const dot = Math.min(1, Math.max(-1, x * p[0] + y * p[1] + z * p[2]))
    const q = Math.sqrt(Math.max(0, 2 - 2 * dot)) / p[3]
    if (q < 1.75) height += majorHeight(p, q)
  }
  return height
}

// Minor craters: flat floor, wide terraced benches, rim and apron. Wider
// riser transitions keep the 167 m edge tiles free of hard triangle facets.
function craterShape(q: number, depth: number, rim: number, steps: number, peak: number) {
  if (q >= 1.7) return 0
  const crest = Math.exp(-Math.pow((q - 1) / 0.13, 2))
  const apron = Math.exp(-Math.pow((q - 0.98) / 0.42, 2)) * 0.28
  let h = rim * (crest + apron) * (1 - smooth((q - 1.25) / 0.5))
  if (q < 1) {
    const t = Math.max(0, (q - 0.42) / 0.58)
    const y = t * steps, i = Math.floor(y)
    const wall = (i + smooth((y - i - 0.05) / 0.62)) / steps
    h -= depth * (1 - Math.min(1, wall))
    h += peak * Math.exp(-Math.pow(q / 0.22, 2))
  }
  return h
}

function craters(east: number, south: number, cell: number, seed: number, density: number,
  depth: number, rim: number, steps: number, peak: number) {
  const px = east / cell, py = south / cell
  const cx0 = Math.floor(px), cy0 = Math.floor(py)
  let h = 0
  for (let j = -1; j <= 1; j++) {
    for (let i = -1; i <= 1; i++) {
      const ix = cx0 + i, iy = cy0 + j
      let s = (Math.imul(ix, 374761393) + Math.imul(iy, 668265263) + Math.imul(seed, 1442695041)) | 0
      s = Math.imul(s ^ (s >>> 13), 1274126177)
      s ^= s >>> 16
      if ((s >>> 0) / 4294967296 > density) continue
      s = next(s); const cx = ix + 0.5 + ((s >>> 0) / 4294967296 - 0.5) * 0.5
      s = next(s); const cy = iy + 0.5 + ((s >>> 0) / 4294967296 - 0.5) * 0.5
      s = next(s); const radius = 0.16 + 0.2 * ((s >>> 0) / 4294967296)
      const dx = (px - cx) / radius, dy = (py - cy) / radius
      const q2 = dx * dx + dy * dy
      if (q2 > 2.89) continue
      s = next(s); const d = depth * (0.55 + 0.75 * ((s >>> 0) / 4294967296))
      s = next(s); const r = rim * (0.55 + 0.75 * ((s >>> 0) / 4294967296))
      h += craterShape(Math.sqrt(q2), d, r, steps, peak ? d * peak : 0)
    }
  }
  return h
}

export function makeSelenElevation(pixels: Uint8Array): Elevation {
  const { fbm } = noiseField(pixels)
  // Selen (Nereid moon): pale regolith highlands with terraced crater walls,
  // layered scarps and generations of near-field impact craters.
  const seed = 12 * 73 + 19
  return (east: number, south: number) => {
    const d = Math.hypot(east, south)
    const mask = smooth((d - 55) / 680)
    const x = east * 0.00155, y = south * 0.00155
    const base = fbm(x, y, seed, 5)
    const warp = base - 0.45
    const ridge = 1 - Math.abs(2 * fbm(x * 0.92 + warp * 0.25, y * 0.92, seed + 29, 5) - 1)
    const shelf = fbm(x * 1.85 + warp * 0.4, y * 1.85, seed + 61, 5) * 3 + 0.4
    const terr = (Math.floor(shelf) + smooth((shelf - Math.floor(shelf)) / 0.55)) / 3
    const highland = smooth((base - 0.34) / 0.4)
    const broad = ridge * ridge * 142 + (base - 0.46) * 96 + (terr - 0.5) * 44 * highland
    const impact = craters(east, south, 1250, seed + 7, 0.50, 36, 14, 3, 0.18)
      + craters(east, south, 430, seed + 17, 0.55, 14, 5.5, 2, 0.12)
      + craters(east, south, 150, seed + 37, 0.45, 4.5, 2, 1, 0)
    return Math.fround((broad + impact) * mask)
  }
}

export function makeSelenRegion(pixels: Uint8Array): Region {
  const { fbm, noise } = noiseField(pixels)
  // Same fields, thresholds and major crater list as orbital-selen.glsl.
  // p is the unit planet vector after the landing datum rotation.
  const ridges = (x: number, y: number, z: number) => {
    let n = 0, amp = 0.54
    for (let i = 0; i < 5; i++) {
      n += amp * (1 - Math.abs(noise(x, y, z) * 2 - 1))
      const prev = x
      x = y * 2.15 + 1.6
      y = z * 2.15 + 1.6
      z = prev * 2.15 + 1.6
      amp *= 0.49
    }
    return n
  }
  return (x: number, y: number, z: number, h: number) => {
    const f = fbm(x * 4, y * 4, z * 4)
    const maria = sstep(fbm(x * 1.85 + 2.4, y * 1.85 - 1.2, z * 1.85 + 0.8), 0.48, 0.70)
    const r1 = ridges(x * 4.6 + f * 0.75, y * 4.6 + f * 0.75, z * 4.6 + f * 0.75)
    const r2 = ridges(x * 3.1 + f * 0.55, y * 3.1 + f * 0.55, z * 3.1 + f * 0.55)
    const high = sstep(r1, 0.50, 0.80)
    const terr = wallT(Math.min(1, Math.max(0, (r2 - 0.45) / 0.5)), 3)
    // Major craters cut terraced bowls into the regional highlands. One shared
    // height profile keeps the orbital albedo, rim masks and terrain aligned.
    const major = majorFields(x, y, z)
    return Math.fround(h * (0.62 + 0.30 * high) + (r1 - 0.72) * 150 + (terr - 0.5) * 88
      + high * 24 - maria * 42 + major * 56)
  }
}
