import type { Vector3 as V } from 'three'
import glsl from './nereid.glsl?raw'
import type { AirProfile, AirResult } from './air-types.ts'

const nereid: AirProfile = {
  id: 'nereid',
  fragmentShader: glsl,
  extraUniforms: {},
  update(ctx): AirResult {
    const { local, heightKm: h, shared: a, noise, pixels, weatherDrift, time } = ctx
    void pixels
    if (h >= 125) return { active: false, cloudShade: 1 }
    a.height.value = h
    a.radiusKm.value = ctx.radiusKm
    a.fade.value = 1 - smoothstep(h, 46, 125)
    const light = a.sun.value as V
    const elevation = light.dot(local)
    const anchor = a.anchor.value as V
    anchor.copy(local).multiplyScalar((a.radiusKm.value as number) * .195).addScaledVector(weatherDrift, time)
    anchor.set(anchor.x % 1024, anchor.y % 1024, anchor.z % 1024)
    const weather = (noise.fbm(local.x * 38, local.y * 38, local.z * 38) - .5) * .34 - .028
    a.weather.value = weather
    const t = .195 * 2.35 / Math.max(.15, elevation)
    const x = anchor.x + t * (light.x - local.x * elevation)
    const y = anchor.y + t * (light.y - local.y * elevation)
    const z = anchor.z + t * (light.z - local.z * elevation)
    const field = noise.noise(x, y, z + 1.08) * .55 + noise.noise(y * 2 + 3.1, z * 2 + 5.26, x * 2 + 3.1) * .28 +
      noise.noise(z * 4 + .62, x * 4 - 3.7, y * 4 - 3.7) * .17 + .4 * (noise.noise(x * .25, y * .25, z * .25) - .5) + weather
    const cloudShade = 1 - .55 * smoothstep(field, .49, .73)
    const influence = (a.fade.value as number) * (1 - smoothstep(h, 1.4, 3.8))
    return { active: true, cloudShade, fade: a.fade.value as number, sunInfluence: influence, elevation }
  }
}

function smoothstep(x: number, a: number, b: number) {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)))
  return t * t * (3 - 2 * t)
}

export default nereid
