import { noiseField, type Elevation } from './rime-height.ts'
import { smooth, type Region } from './surface-types.ts'

export const padHeight = 0

// Shared terrace parameters. The same frequencies and constants live in
// orbital-prism.glsl so regional relief and orbital shading describe the
// same obsidian flow sheets on a normalized planet vector.
const STRATA_K = 5.2
const RISER_START = 0.08
const RISER_WIDTH = 0.20

function terraceStep(raw: number, start = RISER_START, width = RISER_WIDTH) {
  return Math.floor(raw) + smooth((raw - Math.floor(raw) - start) / width)
}

export function makePrismElevation(pixels: Uint8Array): Elevation {
  const { fbm } = noiseField(pixels)
  // Opal (Vesper prismatic world), surface kind 8. One terrain unit is 10 m
  // and the sphere radius is 11944 units (2.15 * 10 / 0.00018 m). The orbital
  // angular frequencies 8 / rad, 20 / rad and 4 / rad become 0.000670,
  // 0.001674 and 0.000335 per terrain unit near the landing field.
  return (east: number, south: number) => {
    const d = Math.hypot(east, south)
    const pad = smooth((d - 65) / 320)
    if (pad <= 0) return 0
    const f = fbm(east * 0.000335, south * 0.000335, 7.3, 6)
    const strata = fbm(east * 0.000670 + f * 1.7, south * 0.000670 + f * 1.7, 11.7 + f * 1.7, 4) * STRATA_K
    const major = terraceStep(strata) / STRATA_K
    // Finer secondary ledges broken into the treads of the major terraces.
    const fineRaw = fbm(east * 0.00190 + f * 2.4, south * 0.00190 + f * 2.4, 23.1 + f * 2.4, 4) * 4.2
    const minor = terraceStep(fineRaw, 0.12, 0.20) / 4.2
    // Fractured crystalline outcrops and a broad volcanic swell.
    const ridge = 1 - Math.abs(2 * fbm(east * 0.0031, south * 0.0031, 683, 4) - 1)
    const blocks = ridge * ridge
    const swell = fbm(east * 0.00042, south * 0.00042, 617, 4)
    const h = (10 + major * 140 + (minor - 0.5) * 46 + blocks * 34 + (swell - 0.5) * 34) * pad
    return Math.fround(Math.max(0, h))
  }
}

export function makePrismRegion(pixels: Uint8Array): Region | undefined {
  const { fbm } = noiseField(pixels)
  return (x: number, y: number, z: number, h: number) => {
    const f = fbm(x * 4, y * 4, z * 4)
    const strata = fbm(x * 8 + f * 1.7, y * 8 + f * 1.7, z * 8 + f * 1.7, 4) * STRATA_K
    const major = terraceStep(strata) / STRATA_K
    const fineRaw = fbm(x * 22.7 + f * 2.4, y * 22.7 + f * 2.4, z * 22.7 + f * 2.4, 4) * 4.2
    const minor = terraceStep(fineRaw, 0.12, 0.20) / 4.2
    const ridge = 1 - Math.abs(2 * fbm(x * 37 + f * 3.1, y * 37 + f * 3.1, z * 37 + f * 3.1) - 1)
    const blocks = ridge * ridge
    const swell = fbm(x * 5, y * 5, z * 5)
    const large = 10 + major * 140 + (minor - 0.5) * 46 + blocks * 34 + (swell - 0.5) * 34
    return Math.fround(Math.max(0, h * 0.45 + large * 0.75))
  }
}
