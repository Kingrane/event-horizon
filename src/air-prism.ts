import glsl from './air-prism.glsl?raw'
import type { Vector3 as V } from 'three'
import type { AirProfile, AirResult } from './air-types.ts'

// Opal (Vesper): thin prismatic haze and sparse crystal dust. Layer heights are
// chosen for its compact 119 km radius; the shell ends at 18 km.
const TOP = 18

const prism: AirProfile = {
  id: 'prism',
  fragmentShader: glsl,
  extraUniforms: { uPulse: { value: 1 } },
  update(ctx): AirResult {
    const { local, heightKm: h, shared: a, noise, weatherDrift, time } = ctx
    if (h >= TOP) return { active: false, cloudShade: 1 }
    a.height.value = h
    a.radiusKm.value = ctx.radiusKm
    const fade = 1 - smoothstep(h, 11, TOP)
    a.fade.value = fade
    const light = a.sun.value as V
    const elevation = light.dot(local)
    const anchor = a.anchor.value as V
    anchor.copy(weatherDrift).multiplyScalar(time * 2.5)
    const field = noise.fbm(local.x * 6.5, local.y * 6.5, local.z * 6.5, 4)
    a.weather.value = (field - .5) * .22 - .01
    const cloudShade = 1 - .10 * smoothstep(field, .56, .78)
    prism.extraUniforms.uPulse.value = .60 + .40 * (.5 + .5 * Math.sin(time * 6))
    const influence = fade * (1 - smoothstep(h, 3, 11)) * .30
    return { active: true, cloudShade, fade, sunInfluence: influence, elevation }
  }
}

function smoothstep(x: number, a: number, b: number) {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)))
  return t * t * (3 - 2 * t)
}

export default prism
