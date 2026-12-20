import * as T from 'three'

const V = T.Vector3

export const QUASAR_WORLD = 5
export const QUASAR_RS = 1.0
// Slight cinematic tilt echoing the references so the twin jets cut dramatically
// across the frame while remaining effortless to orbit and navigate.
export const QUASAR_AXIS = new V(0.065, 1.0, -0.04).normalize()

// Approach between the lifted dust banks, with a clear line to the core.
export const quasarSpawn = new V(11, 24, 66)
// Return fold positioned cleanly off to the side so the hero arrival shot is unobstructed.
export const quasarReturn = new V(-46, 56, 78)
// Key exploration landmarks around the quasar.
export const quasarCoreTarget = new V(0, 0, 0)
export const quasarJetNorth = new V(8, 62, -4)
export const quasarJetSouth = new V(-8, -60, 4)
export const quasarTorusRim = new V(-188, 12, 74)

const vert3 = `out vec2 uv0;void main(){uv0=uv;gl_Position=vec4(position.xy,0.,1.);}`

// Fast periodic integer hash for seamless tileable 2D procedural noise.
function pHash(x: number, y: number, period: number, seed: number): number {
  const px = ((x % period) + period) % period
  const py = ((y % period) + period) % period
  let h = (px * 374761393 + py * 668265263 + seed * 2147483647) | 0
  h = Math.imul(h ^ (h >>> 13), 1274126177)
  h = h ^ (h >>> 16)
  return (h >>> 0) / 4294967296
}

function periodicNoise(u: number, v: number, period: number, seed: number): number {
  const x = u * period
  const y = v * period
  const ix = Math.floor(x)
  const iy = Math.floor(y)
  const fx = x - ix
  const fy = y - iy
  const sx = fx * fx * (3 - 2 * fx)
  const sy = fy * fy * (3 - 2 * fy)
  const a = pHash(ix, iy, period, seed)
  const b = pHash(ix + 1, iy, period, seed)
  const c = pHash(ix, iy + 1, period, seed)
  const d = pHash(ix + 1, iy + 1, period, seed)
  return a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy
}

function periodicFbm(u: number, v: number, basePeriod: number, octaves: number, seed: number, ridged = false): number {
  let sum = 0
  let amp = 0.5
  let norm = 0
  let p = basePeriod
  for (let i = 0; i < octaves; i++) {
    let n = periodicNoise(u, v, p, seed + i * 37)
    if (ridged) {
      n = 1 - Math.abs(n * 2 - 1)
      n = n * n * (0.4 + 0.6 * n)
    }
    sum += n * amp
    norm += amp
    p *= 2
    amp *= 0.52
  }
  return sum / norm
}

/**
 * Seamless 512x512 RGBA8 multi-scale turbulent plasma & filament texture.
 * Synthesized once at startup (~25 ms), eliminating heavy 3D FBM inside volumetric loops:
 *   R = domain-warped billowing cloud envelope (high-contrast troughs & puffs)
 *   G = razor-sharp ridged plasma veins & lightning braids
 *   B = fine lacy curled smoke/turbulence (outer torus & billowing crests)
 *   A = crisp high-frequency fibrous grit
 */
export function createQuasarNoiseTexture(): T.DataTexture {
  const size = 512
  const data = new Uint8Array(size * size * 4)
  for (let y = 0; y < size; y++) {
    const v = y / size
    for (let x = 0; x < size; x++) {
      const u = x / size
      // Double domain-warp for authentic fluid-dynamic turbulence & curling plumes.
      const w1x = periodicFbm(u, v, 4, 4, 17, false) - 0.5
      const w1y = periodicFbm(u + 0.31, v + 0.67, 4, 4, 59, false) - 0.5
      const u1 = u + w1x * 0.22
      const v1 = v + w1y * 0.22
      const w2x = periodicFbm(u1 + 0.13, v1 - 0.41, 8, 3, 101, false) - 0.5
      const w2y = periodicFbm(u1 - 0.29, v1 + 0.19, 8, 3, 149, false) - 0.5
      const uw = u1 + w2x * 0.09
      const vw = v1 + w2y * 0.09

      const cloud = periodicFbm(uw, vw, 4, 5, 211, false)
      const ridge = periodicFbm(uw, vw, 6, 5, 313, true)
      const curls = periodicFbm(uw + 0.17, vw - 0.33, 8, 5, 419, true)
      const grit = periodicFbm(u + w2x * 0.04, v + w2y * 0.04, 16, 4, 521, true)

      // Rich, dense turbulent plasma clouds (avoid crushing lows to empty holes).
      const cOut = Math.pow(Math.min(1, Math.max(0, (cloud - 0.08) / 0.84)), 1.12)
      const rOut = Math.pow(Math.min(1, Math.max(0, ridge * 1.15)), 1.42)
      const bOut = Math.pow(Math.min(1, Math.max(0, curls * 1.10)), 1.22)

      const idx = (y * size + x) * 4
      data[idx] = Math.round(cOut * 255)
      data[idx + 1] = Math.round(rOut * 255)
      data[idx + 2] = Math.round(bOut * 255)
      data[idx + 3] = Math.round(Math.min(1, Math.max(0, grit)) * 255)
    }
  }
  const tex = new T.DataTexture(data, size, size, T.RGBAFormat, T.UnsignedByteType)
  tex.wrapS = tex.wrapT = T.RepeatWrapping
  tex.magFilter = T.LinearFilter
  tex.minFilter = T.LinearMipmapLinearFilter
  tex.generateMipmaps = true
  tex.anisotropy = 4
  tex.needsUpdate = true
  return tex
}

// Fast periodic 3D integer hash for seamless tileable volumetric textures.
function pHash3(x: number, y: number, z: number, period: number, seed: number): number {
  const px = ((x % period) + period) % period
  const py = ((y % period) + period) % period
  const pz = ((z % period) + period) % period
  let h = (px * 374761393 + py * 668265263 + pz * 2147483647 + seed * 1274126177) | 0
  h = Math.imul(h ^ (h >>> 13), 1274126177)
  h = h ^ (h >>> 16)
  return (h >>> 0) / 4294967296
}

function periodicNoise3(x: number, y: number, z: number, period: number, seed: number): number {
  const sx = x * period
  const sy = y * period
  const sz = z * period
  const ix = Math.floor(sx), iy = Math.floor(sy), iz = Math.floor(sz)
  const fx = sx - ix, fy = sy - iy, fz = sz - iz
  const ux = fx * fx * (3 - 2 * fx)
  const uy = fy * fy * (3 - 2 * fy)
  const uz = fz * fz * (3 - 2 * fz)
  const n000 = pHash3(ix, iy, iz, period, seed)
  const n100 = pHash3(ix + 1, iy, iz, period, seed)
  const n010 = pHash3(ix, iy + 1, iz, period, seed)
  const n110 = pHash3(ix + 1, iy + 1, iz, period, seed)
  const n001 = pHash3(ix, iy, iz + 1, period, seed)
  const n101 = pHash3(ix + 1, iy, iz + 1, period, seed)
  const n011 = pHash3(ix, iy + 1, iz + 1, period, seed)
  const n111 = pHash3(ix + 1, iy + 1, iz + 1, period, seed)
  const nx00 = n000 + (n100 - n000) * ux
  const nx10 = n010 + (n110 - n010) * ux
  const nx01 = n001 + (n101 - n001) * ux
  const nx11 = n011 + (n111 - n011) * ux
  const nxy0 = nx00 + (nx10 - nx00) * uy
  const nxy1 = nx01 + (nx11 - nx01) * uy
  return nxy0 + (nxy1 - nxy0) * uz
}

function periodicFbm3(x: number, y: number, z: number, basePeriod: number, octaves: number, seed: number, ridged = false): number {
  let sum = 0, amp = 0.5, norm = 0, p = basePeriod
  for (let i = 0; i < octaves; i++) {
    let n = periodicNoise3(x, y, z, p, seed + i * 31)
    if (ridged) {
      n = 1 - Math.abs(n * 2 - 1)
      n = n * n
    }
    sum += n * amp
    norm += amp
    p *= 2
    amp *= 0.5
  }
  return sum / norm
}

function periodicWorley3(x: number, y: number, z: number, period: number, seed: number): number {
  const sx = x * period, sy = y * period, sz = z * period
  const ix = Math.floor(sx), iy = Math.floor(sy), iz = Math.floor(sz)
  const fx = sx - ix, fy = sy - iy, fz = sz - iz
  let minD2 = 9.0
  for (let dz = -1; dz <= 1; dz++) {
    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        const cx = ix + dx, cy = iy + dy, cz = iz + dz
        const ox = dx + pHash3(cx, cy, cz, period, seed) - fx
        const oy = dy + pHash3(cx, cy, cz, period, seed + 19) - fy
        const oz = dz + pHash3(cx, cy, cz, period, seed + 47) - fz
        const d2 = ox * ox + oy * oy + oz * oz
        if (d2 < minD2) minD2 = d2
      }
    }
  }
  return Math.min(1, Math.sqrt(minD2))
}

/**
 * Seamless 64x64x64 RGBA8 3D Volumetric Nebula & Plasma Texture (~1.0 MB VRAM).
 * Eliminates all polar/atan wood-grain stretching, seams, and 2D-atlas snapping:
 *   R = Perlin-Worley billowing cumulus cloud density (towers, puffs, dark canyons)
 *   G = sharp 3D ridged filamentary tendrils & ionized web edges
 *   B = domain-warped wispy smoke / turbulence
 *   A = crisp high-frequency cellular micro-detail for close-up exploration
 */
export function createQuasarVolumeTexture(): T.Data3DTexture {
  const size = 64
  const data = new Uint8Array(size * size * size * 4)
  let ptr = 0
  for (let z = 0; z < size; z++) {
    const fz = z / size
    for (let y = 0; y < size; y++) {
      const fy = y / size
      for (let x = 0; x < size; x++) {
        const fx = x / size
        // Gentle 3D domain warp for billowing organic cloud folds.
        const wx = periodicFbm3(fx, fy, fz, 2, 2, 11) - 0.5
        const wy = periodicFbm3(fx + 0.37, fy + 0.19, fz + 0.53, 2, 2, 29) - 0.5
        const wz = periodicFbm3(fx + 0.61, fy + 0.43, fz + 0.13, 2, 2, 53) - 0.5
        const px = fx + wx * 0.18
        const py = fy + wy * 0.18
        const pz = fz + wz * 0.18

        // Inverted Worley billows mixed with 3D FBM -> authentic cumulus nebula towers!
        const baseFbm = periodicFbm3(px, py, pz, 4, 3, 97)
        const w1 = 1 - periodicWorley3(px, py, pz, 4, 131)
        const w2 = 1 - periodicWorley3(px + 0.23, py + 0.41, pz - 0.17, 8, 173)
        const worley = w1 * 0.66 + w2 * 0.34
        // Perlin-Worley remap stretched to full [0..1] range -> 0.0 empty black canyons + 1.0 towering cumulus!
        const rawCloud = baseFbm * 0.56 + worley * 0.52
        const cloudNorm = Math.max(0, Math.min(1, (rawCloud - 0.34) / 0.38))
        const cloud = cloudNorm * cloudNorm * (3 - 2 * cloudNorm)

        // Sharp 3D filamentary veins & ionized ridges (full contrast, zero wood grain).
        const ridge = periodicFbm3(px + 0.11, py - 0.27, pz + 0.33, 4, 3, 223, true)
        const webRaw = Math.max(0, Math.min(1, (ridge * 0.68 + w2 * 0.42 - 0.24) / 0.56))
        const web = Math.pow(webRaw, 1.45)

        // Wispy mid-scale smoke/plasma turbulence (full contrast).
        const wispRaw = periodicFbm3(fx + wy * 0.22, fy + wz * 0.22, fz + wx * 0.22, 4, 3, 307)
        const wisp = Math.max(0, Math.min(1, (wispRaw - 0.26) / 0.48))

        // High-frequency crisp cellular grit for flying inside clouds.
        const gritRaw = (1 - periodicWorley3(fx, fy, fz, 12, 401)) * 0.62 + periodicFbm3(fx, fy, fz, 8, 2, 467, true) * 0.52
        const grit = Math.max(0, Math.min(1, (gritRaw - 0.28) / 0.50))

        data[ptr++] = Math.round(cloud * 255)
        data[ptr++] = Math.round(web * 255)
        data[ptr++] = Math.round(wisp * 255)
        data[ptr++] = Math.round(grit * 255)
      }
    }
  }
  const tex = new T.Data3DTexture(data, size, size, size)
  tex.format = T.RGBAFormat
  tex.type = T.UnsignedByteType
  tex.wrapS = tex.wrapT = tex.wrapR = T.RepeatWrapping
  tex.magFilter = T.LinearFilter
  tex.minFilter = T.LinearFilter
  tex.unpackAlignment = 1
  tex.needsUpdate = true
  return tex
}

export function createQuasarMaterial(noiseSrc: string, quasarFrag: string, grain: T.Texture, qNoise: T.Texture, vol3D: T.Data3DTexture, sky: T.Texture): T.ShaderMaterial {
  return new T.ShaderMaterial({
    glslVersion: T.GLSL3,
    vertexShader: vert3,
    fragmentShader: noiseSrc + quasarFrag,
    depthTest: true,
    depthFunc: T.AlwaysDepth,
    depthWrite: true,
    uniforms: {
      grain: { value: grain },
      uNoise: { value: qNoise },
      uVol3D: { value: vol3D },
      sky: { value: sky },
      frame: { value: new T.Matrix3() },
      plane: { value: new T.Vector2() },
      eye: { value: new V() },
      uAxis: { value: QUASAR_AXIS.clone() },
      uRs: { value: QUASAR_RS },
      time: { value: 0 },
      reduced: { value: 0 },
      uQuality: { value: 4 },
      uCamNear: { value: 0.04 },
      uCamFar: { value: 10000 }
    }
  })
}

const _p = new V()
const _dir = new V()
const _jetDir = new V()
const _rad = new V()

/**
 * Physically motivated HDR ship lighting inside the Quasar dimension:
 * warm golden-champagne accretion disc illumination + cold turquoise-cyan jet rim light.
 */
export function applyQuasarLighting(
  pos: T.Vector3,
  time: number,
  reduced: boolean,
  sun: T.DirectionalLight,
  rim: T.DirectionalLight,
  bounce: T.DirectionalLight,
  ambient: T.HemisphereLight,
  scene: T.Scene
) {
  const r = Math.max(2.0, pos.length())
  const height = pos.dot(QUASAR_AXIS)
  _dir.copy(pos).negate().normalize()
  _p.copy(pos).addScaledVector(QUASAR_AXIS, -height)
  const planarR = Math.max(1.0, _p.length())
  _rad.copy(_p).divideScalar(planarR)
  const sign = height >= 0 ? 1 : -1
  _jetDir.copy(QUASAR_AXIS).multiplyScalar(Math.max(4, Math.abs(height)) * sign).sub(pos)
  const jetDist = Math.max(3.5, _jetDir.length())
  _jetDir.divideScalar(jetDist)

  const flicker = reduced ? 0 : Math.sin(time * 2.8) * 0.07 + Math.sin(time * 6.4) * 0.03
  const coreGain = Math.min(2.8, 56 / Math.max(16, r))
  const discGlow = 1 / (1 + Math.abs(height) * 0.028)
  const jetGlow = Math.min(2.4, 38 / Math.max(10, jetDist))
  // Flying inside the outer dusty torus dims direct core light while warming ambient scatter.
  const inTorus = planarR > 46 && planarR < 338 && Math.abs(height) < 82
    ? Math.max(0, Math.min(1, 1 - Math.abs(height) / 82)) * T.MathUtils.smoothstep(planarR,46,124)*(1-T.MathUtils.smoothstep(planarR,270,338))
    : 0
  const cloudShadow = 1 - inTorus * 0.52

  // Warm blazing ivory-gold core & disc key light.
  sun.position.copy(_dir).addScaledVector(QUASAR_AXIS, -Math.sign(height || 1) * 0.18).normalize().multiplyScalar(28)
  sun.color.setRGB(1.0, 0.84, 0.60)
  sun.intensity = (2.6 + coreGain * 1.45 + flicker * 0.65) * cloudShadow

  // Vivid electric ice-blue/sapphire jet rim light across Kepler's ceramic hull.
  rim.position.copy(_jetDir).multiplyScalar(26)
  rim.color.setRGB(0.42, 0.72, 1.0)
  rim.intensity = 1.9 + jetGlow * 1.65 + flicker * 0.45

  // Rich amber-copper bounce from the plasma ocean or illuminated dust walls.
  bounce.position.copy(QUASAR_AXIS).multiplyScalar(-sign * 22)
  bounce.color.setRGB(0.92, 0.56, 0.24)
  bounce.intensity = 0.88 * discGlow + (planarR < 170 ? 0.42 : 0.12) + inTorus * 0.55

  ambient.color.setHex(inTorus > 0.2 ? 0xa6866a : 0x82b2e0)
  ambient.groundColor.setHex(0x3a2416)
  ambient.intensity = 0.54 + inTorus * 0.14
  scene.environmentIntensity = (0.46 + Math.min(0.36, coreGain * 0.2)) * (0.72 + 0.28 * cloudShadow)
}
