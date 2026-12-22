import { noiseField, type Elevation } from './rime-height.ts'
import { makeRimeElevation, makeRimeRegion, padHeight as padRime } from './surface-rime.ts'
import { makeOchreElevation, makeOchreRegion, padHeight as padOchre } from './surface-ochre.ts'
import { makePrismElevation, makePrismRegion, padHeight as padPrism } from './surface-prism.ts'
import { makeSelenElevation, makeSelenRegion, padHeight as padSelen } from './surface-selen.ts'
import type { Region } from './surface-types.ts'

// Index is shared by the worker, the collision sampler and the terrain shader.
const surfaces=['rime','ember','sable','nereid','giant','ochre','cirrus','ice','prism','lyraMoon1','lyraMoon2','lyraMoon3','nereidMoon','vela']
export const SURFACE_IDS=new Set(surfaces)
export function surfaceKindForId(id:string|undefined){
  return Math.max(0,surfaces.indexOf(id??''))
}
// Contact patches are authored in 10 m terrain units. Nereid starts on
// a shoal above sea level, so the flight datum must include its elevation.
export const padHeight=(id:string)=>id==='nereid'?140:id==='rime'?padRime:id==='ochre'?padOchre:id==='prism'?padPrism:id==='nereidMoon'?padSelen:0

function smooth(t: number) {
  const u = Math.min(1, Math.max(0, t))
  return u * u * (3 - 2 * u)
}

/**
 * Shared procedural height profiles reusing the worker's 256×256 noise slices.
 * Kind 0 delegates verbatim to Rime's untouched makeElevation().
 */
export function makeSurfaceElevation(kind: number, pixels: Uint8Array): Elevation {
  if (kind === 0) return makeRimeElevation(pixels)
  if (kind === 5) return makeOchreElevation(pixels)
  if (kind === 8) return makePrismElevation(pixels)
  if (kind === 12) return makeSelenElevation(pixels)

  const {fbm}=noiseField(pixels)

  if(kind===13){
    // Vela. A tidal inlet bends through basalt mesas. Keep a clear
    // approach corridor for the scout and the first few km of flight.
    return (east,south)=>{
      const x=east*.0023,z=south*.0023
      const bend=fbm(x*.58,z*.6,71,4)-.5
      const bank=Math.abs(east+66*Math.sin(z*1.9)+110*bend)
      const plain=smooth((bank-44)/64)*smooth((Math.hypot(east,south)-28)/60)
      const mass=fbm(x+.46*bend,z*.67,37,5)
      const ridge=smooth((bank-150)/340)*smooth((mass-.29)/.38)
      const cliffs=smooth((mass-.48)/.12)
      const crown=fbm(x*4,z*4,50,4)
      return Math.fround(plain*(4+17*crown)+ridge*(68+125*cliffs+42*crown))
    }
  }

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
    // A shear valley between two pressure ridges. Keep the centre below
    // the horizon and wide enough for the approach and the second pad.
    return (east,south)=>{
      const x=east*.0035,z=south*.003
      const shelf=fbm(x,z,521,4)
      const folds=fbm(x*2.7+z*.8+shelf,z*1.7,577,4)
      const teeth=1-Math.abs(2*folds-1)
      const bank=Math.abs(east+13*Math.sin(.014*south))-57-30*(shelf-.4)
      const walls=smooth(bank/61)*(.23+.77*smooth((shelf-.19)*2.1))
      const cliff=walls*(38+108*teeth**4+43*shelf)
      const outside=smooth((Math.abs(south+240)-465)/570)
      return Math.fround(cliff+(shelf*83+folds*37)*outside)
    }
  }

  if (kind >= 9 && kind <= 11) {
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
export function makeRegion(kind:number,pixels:Uint8Array): Region|undefined{
  if(kind===0)return makeRimeRegion(pixels)
  if(kind===5)return makeOchreRegion(pixels)
  if(kind===8)return makePrismRegion(pixels)
  if(kind===12)return makeSelenRegion(pixels)
  if(kind>=4&&kind!==13)return
  const {fbm,noise}=noiseField(pixels)
  return (x:number,y:number,z:number,h:number)=>{
    const f=fbm(x*4,y*4,z*4)
    if(kind===3||kind===13){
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
      if(kind===13)return smooth((relief-.473)/.019)*(h+5+56*smooth((relief-.52)/.17))
      const land=smooth((relief-.545)/.017)
      const shelves=smooth((relief-.44)/.107)
      return h*(.43*shelves+.57*land)+land*(28+56*smooth((relief-.56)/.16))
    }
    if(kind===1){
      const fault=Math.abs(fbm(x*4.1+f*1.75,y*4.1+f*1.75,z*4.1+f*1.75)-.52)
      return h*(.035+.965*smooth((fault-.012)/.079))
    }
    return h*(.46+.54*smooth((f-.28)/.42))
  }
}
