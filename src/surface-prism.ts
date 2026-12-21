import { noiseField, type Elevation } from './rime-height.ts'
import { smooth, type Region } from './surface-types.ts'

export const padHeight = 0

export function makePrismElevation(pixels: Uint8Array): Elevation {
  const { fbm } = noiseField(pixels)
  // Opal (Vesper prismatic world): terraced obsidian plateaus & mineral crystal ledges.
  return (east: number, south: number) => {
    const d = Math.hypot(east, south)
    const x = east * 0.0019, y = south * 0.0019
    const raw = fbm(x, y, 643, 5) * 4.2
    const terrace = Math.floor(raw) + smooth((raw % 1) / 0.24)
    const facet = 1 - Math.abs(2 * fbm(x * 2.2, y * 2.2, 683, 4) - 1)
    const h = (terrace * 42 + facet * 52) * smooth((d - 65) / 740)
    return Math.fround(Math.max(0, h))
  }
}

export function makePrismRegion(_pixels: Uint8Array): Region | undefined {
  return undefined
}
