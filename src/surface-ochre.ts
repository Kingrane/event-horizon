import { noiseField, type Elevation } from './rime-height.ts'
import { smooth, type Region } from './surface-types.ts'

export const padHeight = 0

// Storm centres in chart units (10 m). The near-field deck shader
// (src/surface-ochre.glsl) draws the same four vortices in kilometres.
const storms = [
  { x: 900, y: 620, r: 330, ax: 1.35, spin: 1, lift: 26 },
  { x: -1250, y: -650, r: 220, ax: 1.1, spin: -1, lift: 17 },
  { x: -350, y: 1550, r: 180, ax: 1.2, spin: 1, lift: 13 },
  { x: 1700, y: -1200, r: 280, ax: 1.25, spin: -1, lift: 19 }
]

export function makeOchreElevation(pixels: Uint8Array): Elevation {
  const { fbm } = noiseField(pixels)
  // Ochre: a soft ammonia cloud deck with zonal bands, swirling storm
  // domes and trailing turbulent banks. No solid ground is exposed.
  return (east: number, south: number) => {
    const d = Math.hypot(east, south)
    // Twist the cloud rows around each vortex into spiral arms.
    let sx = east, sy = south
    for (const st of storms) {
      const dx = sx - st.x, dy = sy - st.y
      const rx = dx / (st.r * st.ax), ry = dy / st.r
      const r2 = rx * rx + ry * ry
      if (r2 > 9) continue
      const a = st.spin * 2.5 * Math.exp(-r2 * 1.3)
      const ca = Math.cos(a), sa = Math.sin(a)
      sx = st.x + dx * ca - dy * sa
      sy = st.y + dx * sa + dy * ca
    }
    const x = sx * 0.00085, y = sy * 0.00060
    const swell = fbm(x, y, 307, 4)
    const curl = fbm(x * 2.4 - swell * 0.75, y * 1.7 + swell * 0.5, 331, 4)
    const bands = 0.5 + 0.5 * Math.sin(sy * 0.00125 + swell * 2.8)
    const tuft = fbm(x * 7.5 + curl * 0.55, y * 5.8 - curl * 0.4, 359, 2)
    let h = swell * 27 + bands * 17 + (curl - 0.45) * 21 + (tuft - 0.5) * 8
    for (const st of storms) {
      const dx = (east - st.x) / (st.r * st.ax), dy = (south - st.y) / st.r
      const r2 = dx * dx + dy * dy
      if (r2 > 6) continue
      const dome = Math.exp(-r2 * 1.15) - 0.35 * Math.exp(-r2 * 10)
      h += st.lift * dome
    }
    // Keep the first-arrival footprint flat and level for the hull.
    const pad = smooth((d - 24) / 220)
    return Math.fround(Math.max(0, h * pad))
  }
}

export function makeOchreRegion(_pixels: Uint8Array): Region | undefined {
  return undefined
}
