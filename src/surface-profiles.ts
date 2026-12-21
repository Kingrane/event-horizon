import { makeElevation, type Elevation } from './rime-height.ts'

// Index is shared by the worker, the collision sampler and the terrain shader.
const surfaces=['rime','ember','sable','nereid','giant','ochre','cirrus']
export const SURFACE_IDS=new Set(surfaces)
export function surfaceKindForId(id:string|undefined){
  return Math.max(0,surfaces.indexOf(id??''))
}
// Contact patches are authored in 10 m terrain units. Nereid starts on
// a shoal above sea level, so the flight datum must include its elevation.
export const padHeight=(id:string)=>id==='nereid'?140:0

function smooth(t: number) {
  const u = Math.min(1, Math.max(0, t))
  return u * u * (3 - 2 * u)
}

/**
 * Shared procedural height profiles reusing the worker's 256×256 noise slices.
 * Kind 0 delegates verbatim to Rime's untouched makeElevation().
 */
export function makeSurfaceElevation(kind: number, pixels: Uint8Array): Elevation {
  if (kind === 0) return makeElevation(pixels)

  const at = (x: number, y: number, c: number) => pixels[2 * ((x & 255) + 256 * (y & 255)) + c]
  function noise(x: number, y: number, z: number) {
    const i = Math.floor(x), j = Math.floor(y), k = Math.floor(z)
    const a = smooth(x - i), b = smooth(y - j), c = smooth(z - k)
    const u = i + 37 * k, v = j + 17 * k
    const slice = (ch: number) =>
      (at(u, v, ch) * (1 - a) + at(u + 1, v, ch) * a) * (1 - b) +
      (at(u, v + 1, ch) * (1 - a) + at(u + 1, v + 1, ch) * a) * b
    return (slice(0) * (1 - c) + slice(1) * c) / 255
  }
  function fbm(x: number, y: number, z: number, octaves = 5) {
    let value = 0, amp = 0.54
    for (let i = 0; i < octaves; i++) {
      value += amp * noise(x, y, z)
      const prev = x
      x = y * 2.08 + 3.1; y = z * 2.08 - 1.7; z = prev * 2.08 + 5.3
      amp *= 0.49
    }
    return value
  }

  if (kind === 1) {
    // Cinder: flat glowing magma valleys framed by fractured basalt cliffs.
    return (east: number, south: number) => {
      const d = Math.hypot(east, south)
      const x = east * 0.0021, y = south * 0.0021
      const crust = fbm(x, y, 21)
      const crack = 1 - Math.abs(2 * fbm(x * 1.1 + crust * 0.45, y * 1.1 + crust * 0.45, 43) - 1)
      const wall = smooth((crust - 0.36) / 0.34)
      const spike = Math.pow(crack, 2.2) * wall
      const rough = fbm(x * 18, y * 18, 105, 4)
      const h = (spike * 210 + wall * 64 + (rough - 0.5) * 18) * smooth((d - 70) / 850)
      return Math.fround(Math.max(0, h))
    }
  }

  if (kind === 2) {
    // Sable: stark airless moon with crater rims and dark graphite ridges.
    return (east: number, south: number) => {
      const d = Math.hypot(east, south)
      const x = east * 0.0019, y = south * 0.0019
      const base = fbm(x, y, 67)
      const ridge = 1 - Math.abs(2 * fbm(x * 0.85, y * 0.85, 89) - 1)
      // Simple tiled pseudo-craters using periodic cell distances.
      const cx = east * 0.0012, cy = south * 0.0012
      const fx = cx - Math.floor(cx) - 0.5
      const fy = cy - Math.floor(cy) - 0.5
      const cr = Math.hypot(fx, fy)
      const bowl = -smooth((0.36 - cr) / 0.24) * 34 + Math.exp(-Math.pow((cr - 0.34) / 0.06, 2)) * 28
      const h = (ridge * ridge * 195 + (base - 0.45) * 90 + bowl) * smooth((d - 65) / 720)
      return Math.fround(h)
    }
  }

  if (kind === 4) {
    // Lyra: soft rolling sapphire/pearl atmospheric cloud billows beneath the giant rings.
    return (east: number, south: number) => {
      const d = Math.hypot(east, south)
      const x = east * 0.00085, y = south * 0.00085
      const swell = fbm(x * 1.1, y * 0.55, 211, 4)
      const puff = fbm(x * 2.8 + swell * 0.55, y * 1.9, 241, 4)
      const bands = 0.5 + 0.5 * Math.sin(south * 0.0012 + swell * 2.2)
      const h = (swell * 68 + bands * 38 + (puff - 0.45) * 28) * smooth((d - 95) / 800)
      return Math.fround(Math.max(0, h))
    }
  }

  if (kind === 5) {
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

  if(kind===6){
    // Cirrus: low swept channels between banks of high methane ice.
    return (east:number,south:number)=>{
      const x=east*.00072,y=south*.0013
      const curl=fbm(x,y,428,4)
      const jet=y+.54*curl+.18*Math.sin(x*2.7)
      const tops=fbm(x*2.1+curl,jet*2.5,502,4)
      const front=1-Math.abs(Math.sin(jet*2.5+x*.34))
      const bank=front*front*(.5+tops)*122+tops*62
      return Math.fround(bank*smooth((Math.hypot(east,south)-65)/650))
    }
  }

  // Nereid: serene turquoise ocean at y = 0 with terraced slate-green volcanic islands.
  return (east: number, south: number) => {
    const d = Math.hypot(east, south)
    const x = east * 0.0014, y = south * 0.0014
    const continent = fbm(x, y, 131)
    const detail = fbm(x * 7, y * 7, 173, 4)
    const pad = smooth((140 - d) / 110) * (padHeight("nereid")/10) // Guaranteed landing shoal right under spawn.
    const land = smooth((continent - 0.48) / 0.24) * (145 + (detail - 0.45) * 65)
    return Math.fround(Math.max(0, land * smooth((d - 60) / 550) + pad))
  }
}
