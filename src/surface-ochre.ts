import { noiseField, type Elevation } from './rime-height.ts'
import { smooth, type Region } from './surface-types.ts'

export const padHeight = 0

export function makeOchreElevation(pixels: Uint8Array): Elevation {
  const { fbm } = noiseField(pixels)
  // Ochre: wide copper-amber cloud troughs and converging soft vortex banks.
  return (east: number, south: number) => {
    const d = Math.hypot(east, south)
    const x = east * 0.0008, y = south * 0.0008
    const swell = fbm(x * 0.95, y * 0.7, 307, 4)
    const swirl = fbm(x * 2.4 - swell * 0.65, y * 1.6 + swell * 0.45, 331, 4)
    const bands = 0.5 + 0.5 * Math.sin(south * 0.0015 + swell * 3.1)
    const h = (swell * 76 + bands * 44 + (swirl - 0.45) * 32) * smooth((d - 95) / 820)
    return Math.fround(Math.max(0, h))
  }
}

export function makeOchreRegion(_pixels: Uint8Array): Region | undefined {
  return undefined
}
