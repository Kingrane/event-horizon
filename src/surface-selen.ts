import { noiseField, type Elevation } from './rime-height.ts'
import { smooth, type Region } from './surface-types.ts'

export const padHeight = 0

export function makeSelenElevation(pixels: Uint8Array): Elevation {
  const { fbm } = noiseField(pixels)
  // Selen (Nereid moon): cratered rocky/icy relief (surface kind 12).
  const seed = 12 * 73 + 19
  const amp = 140
  return (east: number, south: number) => {
    const d = Math.hypot(east, south)
    const x = east * 0.0020, y = south * 0.0020
    const base = fbm(x, y, seed, 5)
    const ridge = 1 - Math.abs(2 * fbm(x * 0.95, y * 0.95, seed + 29, 4) - 1)
    const cx = east * 0.0014, cy = south * 0.0014
    const fx = cx - Math.floor(cx) - 0.5, fy = cy - Math.floor(cy) - 0.5
    const cr = Math.hypot(fx, fy)
    const bowl = -smooth((0.35 - cr) / 0.22) * 32 + Math.exp(-Math.pow((cr - 0.33) / 0.06, 2)) * 26
    const h = (ridge * ridge * amp + (base - 0.45) * 80 + bowl) * smooth((d - 55) / 680)
    return Math.fround(h)
  }
}

export function makeSelenRegion(_pixels: Uint8Array): Region | undefined {
  return undefined
}
