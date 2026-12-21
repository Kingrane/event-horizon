import { makeElevation, noiseField, type Elevation } from './rime-height.ts'
import { smooth, type Region } from './surface-types.ts'

export const padHeight = 0

export function makeRimeElevation(pixels: Uint8Array): Elevation {
  return makeElevation(pixels)
}

export function makeRimeRegion(pixels: Uint8Array): Region {
  const { fbm } = noiseField(pixels)
  return (x: number, y: number, z: number, h: number) => {
    const f = fbm(x * 4, y * 4, z * 4)
    const bend = .19 * fbm(x * 17, y * 17, z * 17)
    const salt = fbm((x * 3.2 + f + bend) * 2.7, (y * 3.2 + f * .35 + bend) * 2.7, (z * 3.2 + bend) * 2.7)
    return h * (1 - .64 * smooth((salt - .36) / .3))
  }
}
