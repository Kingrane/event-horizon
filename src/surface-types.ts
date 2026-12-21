import type { Elevation } from './rime-height.ts'

export type Region = (x: number, y: number, z: number, h: number) => number
export type { Elevation }

export function smooth(t: number) {
  const u = Math.min(1, Math.max(0, t))
  return u * u * (3 - 2 * u)
}
