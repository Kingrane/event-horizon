import * as T from 'three'

const V = T.Vector3

export const QUASAR_WORLD = 5
export const QUASAR_RS = 1.0
// Slight cinematic tilt echoing the references so the twin jets cut dramatically
// across the frame while remaining effortless to orbit and navigate.
export const QUASAR_AXIS = new V(0.065, 1.0, -0.04).normalize()

// High panoramic spawn ~33° above the disc plane, distance ~112 Rs.
export const quasarSpawn = new V(16, 62, 92)
// Return fold positioned cleanly off to the side so the hero arrival shot is unobstructed.
export const quasarReturn = new V(-46, 56, 78)
// Key exploration landmarks around the quasar.
export const quasarCoreTarget = new V(0, 0, 0)
export const quasarJetNorth = new V(5, 58, -3)
export const quasarJetSouth = new V(-5, -56, 3)
export const quasarTorusRim = new V(-138, 18, 68)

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

export function createQuasarMaterial(noiseSrc: string, quasarFrag: string, grain: T.Texture, qNoise: T.Texture, sky: T.Texture): T.ShaderMaterial {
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

  const flicker = reduced ? 0 : Math.sin(time * 3.1) * 0.07 + Math.sin(time * 7.3) * 0.025
  const coreGain = Math.min(2.4, 52 / Math.max(18, r))
  const discGlow = 1 / (1 + Math.abs(height) * 0.032)
  const jetGlow = Math.min(1.8, 30 / Math.max(10, jetDist))

  // Warm blazing champagne-bronze core & disc key light.
  sun.position.copy(_dir).addScaledVector(QUASAR_AXIS, -Math.sign(height || 1) * 0.22).normalize().multiplyScalar(28)
  sun.color.setRGB(1.0, 0.85, 0.68)
  sun.intensity = 2.4 + coreGain * 1.25 + flicker * 0.6

  // Cool desaturated ice-teal jet rim light contrasting subtly across Kepler's ceramic hull.
  rim.position.copy(_jetDir).multiplyScalar(26)
  rim.color.setRGB(0.46, 0.72, 0.92)
  rim.intensity = 1.65 + jetGlow * 1.35 + flicker * 0.4

  // Muted bronze-amber bounce from underneath when soaring above the plasma ocean.
  bounce.position.copy(QUASAR_AXIS).multiplyScalar(-sign * 22)
  bounce.color.setRGB(0.86, 0.56, 0.30)
  bounce.intensity = 0.82 * discGlow + (planarR < 155 ? 0.38 : 0.06)

  ambient.color.setHex(0x88b0cc)
  ambient.groundColor.setHex(0x3e281a)
  ambient.intensity = 0.56
  scene.environmentIntensity = 0.44 + Math.min(0.32, coreGain * 0.18)
}
