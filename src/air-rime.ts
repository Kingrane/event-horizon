import glsl from './air-rime.glsl?raw'
import type { AirProfile, AirResult } from './air-types.ts'
import type { Vector3 as V } from 'three'

// Rime carries a thin cold atmosphere: low haze and ground blizzards that
// pool in the salt canyons. The near pass fades out before the orbital view.
const CEILING = 30 // km
const SCALE = 4.5 // km: cold air pools in the low ground

const rime: AirProfile = {
  id: 'rime',
  fragmentShader: glsl,
  extraUniforms: { rimeTime: { value: 0 } },
  update(ctx): AirResult {
    const { local, heightKm: h, shared: a, noise, weatherDrift, time } = ctx
    if (h >= CEILING) return { active: false, cloudShade: 1 }
    a.height.value = h
    a.radiusKm.value = ctx.radiusKm
    const fade = 1 - smoothstep(h, 4, CEILING)
    a.fade.value = fade
    const light = a.sun.value as V
    const elevation = light.dot(local)
    const anchor = a.anchor.value as V
    anchor.copy(local).multiplyScalar((a.radiusKm.value as number) * .195).addScaledVector(weatherDrift, time * 5)
    anchor.set(anchor.x % 1024, anchor.y % 1024, anchor.z % 1024)
    // Slow weather bias: local cold pools and gaps in the drifting snow.
    const weather = (noise.fbm(local.x * 46 + 3.1, local.y * 46, local.z * 46) - .5) * .30 - .05
    a.weather.value = weather
    ;(rime.extraUniforms.rimeTime as { value: number }).value = time
    const influence = fade * (1 - smoothstep(h, .8, SCALE))
    return { active: true, cloudShade: 1 - .05 * influence, fade, sunInfluence: influence * .25, elevation }
  }
}

function smoothstep(x: number, a: number, b: number) {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)))
  return t * t * (3 - 2 * t)
}

export default rime
