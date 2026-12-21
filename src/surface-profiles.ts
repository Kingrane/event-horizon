import { makeElevation, noiseField, type Elevation } from './rime-height.ts'

// Index is shared by the worker, the collision sampler and the terrain shader.
const surfaces=['rime','ember','sable','nereid','giant','ochre','cirrus','ice','prism','lyraMoon1','lyraMoon2','lyraMoon3','nereidMoon']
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

  const {fbm}=noiseField(pixels)

  if (kind === 1) {
    // Cinder: flat glowing magma valleys framed by fractured basalt cliffs.
    return (east: number, south: number) => {
      const d = Math.hypot(east, south)
      const x = east * 0.0021, y = south * 0.0021
      const crust = fbm(x, y, 21, 5)
      const crack = 1 - Math.abs(2 * fbm(x * 1.1 + crust * 0.45, y * 1.1 + crust * 0.45, 43, 5) - 1)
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
      const base = fbm(x, y, 67, 5)
      const ridge = 1 - Math.abs(2 * fbm(x * 0.85, y * 0.85, 89, 5) - 1)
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

  if (kind === 7) {
    // Nix (Vesper ice moon): crisp glacial ice sheets and deep cyan pulsar crevasses.
    return (east: number, south: number) => {
      const d = Math.hypot(east, south)
      const x = east * 0.0022, y = south * 0.0022
      const sheet = fbm(x, y, 521, 5)
      const crack = Math.abs(fbm(x * 1.4 + sheet * 0.5, y * 1.4 + sheet * 0.5, 577, 4) - 0.5)
      const ridge = 1 - Math.abs(2 * fbm(x * 0.9, y * 0.9, 601, 4) - 1)
      const h = (ridge * 145 + sheet * 55 - Math.exp(-crack * 28) * 32) * smooth((d - 60) / 720)
      return Math.fround(Math.max(-18, h))
    }
  }

  if (kind === 8) {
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

  if (kind >= 9 && kind <= 12) {
    // Lyra moons (Vesta/Thallo/Eira) and Nereid moon (Selen): distinct cratered rocky/icy relief.
    const seed = kind * 73 + 19
    const amp = kind === 10 ? 155 : kind === 11 ? 185 : 140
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

  // Nereid: serene turquoise ocean at y = 0 with terraced slate-green volcanic islands.
  return (east: number, south: number) => {
    const d = Math.hypot(east, south)
    const x=east*.00038,y=south*.00052
    const warp=fbm(x,y,131,4)-.5
    const island=fbm(x*1.52+warp,y*1.38,154,5)
    const ridge=1-Math.abs(2*fbm(x*4.3,y*2.7+warp,188,5)-1)
    const flank=smooth((island+.28*warp-.46)/.28)
    // An irregular rocky shore outside the flat landing footprint.
    const coast=1+smooth((d-30)/50)*.46*(fbm(east*.018,south*.018,104,4)-.5)
    const pad=smooth((140-d*coast)/110)*(padHeight("nereid")/10)
    // Keep the lagoon clear around the approach. Long folds produce
    // headlands several kilometres wide with finer spurs on the flanks.
    const channel=Math.abs(east+100*Math.sin(south*.003))
    const lagoon=smooth((channel-170)/370)
    const shore=1-(1-lagoon)*(1-smooth((d-900)/480))
    return Math.fround(flank*(45+ridge*ridge*230)*smooth((d-180)/670)*shore+pad)
  }
}

// The large formations use the same noise slices, orientation and constants
// as planet.glsl. Local ridges and channels ride on top of that relief.
export function makeRegion(kind:number,pixels:Uint8Array){
  if(kind>=4)return
  const {fbm,noise}=noiseField(pixels)
  return (x:number,y:number,z:number,h:number)=>{
    const f=fbm(x*4,y*4,z*4)
    if(kind===3){
      const field=fbm(x*2.8+f+8,y*2.8+f*.34+8,z*2.8+8)
      // Same ridged component and thresholds as the orbital ocean shader.
      let a=x*18,b=y*18,c=z*18,amp=.54,ridges=0
      for(let i=0;i<5;i++){
        ridges+=amp*(1-Math.abs(noise(a,b,c)*2-1))
        const prev=a
        a=b*2.15+1.6;b=c*2.15+1.6;c=prev*2.15+1.6
        amp*=.49
      }
      const relief=field+.15*(ridges-.5)
      const land=smooth((relief-.545)/.017)
      const shelves=smooth((relief-.44)/.107)
      return h*(.43*shelves+.57*land)+land*(28+56*smooth((relief-.56)/.16))
    }
    if(kind===1){
      const fault=Math.abs(fbm(x*4.1+f*1.75,y*4.1+f*1.75,z*4.1+f*1.75)-.52)
      return h*(.035+.965*smooth((fault-.012)/.079))
    }
    if(kind===0){
      const bend=.19*fbm(x*17,y*17,z*17)
      const salt=fbm((x*3.2+f+bend)*2.7,(y*3.2+f*.35+bend)*2.7,(z*3.2+bend)*2.7)
      return h*(1-.64*smooth((salt-.36)/.3))
    }
    return h*(.46+.54*smooth((f-.28)/.42))
  }
}
