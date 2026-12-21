import { makeElevation, noiseField, type Elevation } from './rime-height.ts'
import { smooth, type Region } from './surface-types.ts'

export const padHeight = 0

export function makeRimeElevation(pixels: Uint8Array): Elevation {
  return makeElevation(pixels)
}

// Same salt-basin and fault fields as the orbital shader (src/orbital-rime.glsl)
// so regional relief and orbital colouring agree. Height stays in 10 m units.
export function makeRimeRegion(pixels: Uint8Array): Region {
  const { fbm, noise } = noiseField(pixels)
  return (x: number, y: number, z: number, h: number) => {
    const f = fbm(x * 4, y * 4, z * 4)
    const bend = .19 * fbm(x * 17, y * 17, z * 17)
    const px = x * 3.2 + f + bend
    const py = y * 3.2 + f * .35 + bend
    const pz = z * 3.2 + bend
    const salt = fbm(px * 2.7, py * 2.7, pz * 2.7)
    // Branching canyon network (same as rimeCanyon() in orbital-rime.glsl).
    const wx = x * 1.9 + f * .42, wy = y * 1.9 + f * .42, wz = z * 1.9
    const a = Math.abs(noise(wx, wy, wz) - .5)
    const b = Math.abs(noise(wx * 2.1 + 7.3, wy * 2.1 + 7.3, wz * 2.1 + 7.3) - .5)
    const c = Math.abs(noise(wx * 5.7 - 3.1, wy * 5.7 - 3.1, wz * 5.7 - 3.1) - .5)
    const trunk = 1 - smooth((a + .028 * (b - .25) - .015) / .06)
    const tribut = 1 - smooth((b + .02 * (c - .25) - .02) / .04)
    const rill = 1 - smooth((c - .01) / .03)
    const canyon = Math.min(1, Math.max(0, trunk + tribut * .55 + rill * .28))
    // Salt basins sit lower; canyons cut down through the crust.
    const basin = smooth((salt - .30) / .26)
    const relief = h * (1 - .64 * basin)
    return relief - canyon * (12 + .55 * Math.max(0, relief))
  }
}
