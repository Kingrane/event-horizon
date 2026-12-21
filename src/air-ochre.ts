import type { Vector3 as V } from 'three'
import glsl from './air-ochre.glsl?raw'
import type { AirProfile, AirResult } from './air-types.ts'

// Anchored cloud coordinates: noise units per kilometre. Must match OCHRE_S in the shader.
const OCHRE_S = .34

function smoothstep(x: number, a: number, b: number) {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)))
  return t * t * (3 - 2 * t)
}
function wrap(v: number) {
  const r = v % 1024
  return r < 0 ? r + 1024 : r
}

const ochre: AirProfile = {
  id: 'ochre',
  fragmentShader: glsl,
  extraUniforms: { uTime: { value: 0 } },
  update(ctx): AirResult {
    const { local, heightKm: h, shared: a, noise, weatherDrift, time } = ctx
    if (h >= 86) return { active: false, cloudShade: 1 }
    a.height.value = h
    a.radiusKm.value = ctx.radiusKm
    const fade = 1 - smoothstep(h, 22, 84)
    a.fade.value = fade
    const anchor = a.anchor.value as V
    anchor.copy(local).multiplyScalar(radiusScale(ctx.radiusKm)).addScaledVector(weatherDrift, time)
    anchor.set(wrap(anchor.x), wrap(anchor.y), wrap(anchor.z))
    const weather = (noise.fbm(local.x * 38, local.y * 38, local.z * 38) - .5) * .34 - .03
    a.weather.value = weather
    ochre.extraUniforms.uTime.value = time
    // Lower storm deck coverage above the ship dims its key light.
    const ax = wrap(anchor.x), ay = wrap(anchor.y), az = wrap(anchor.z)
    const field = noise.fbm(ax * .64, ay * .64, az * .64, 3) * .62 +
      noise.fbm(ay * .64 + 3.1, az * .64, ax * .64 - 1.7, 2) * .38 + weather
    const cloudShade = 1 - .5 * smoothstep(field, .48, .66)
    const influence = fade * (1 - smoothstep(h, 2.4, 4.8)) * (.35 + .65 * (1 - cloudShade)) * .6
    return { active: true, cloudShade, fade, sunInfluence: influence, elevation: ctx.elevation }
  }
}

function radiusScale(radiusKm: number) {
  return radiusKm * OCHRE_S
}

export default ochre
