import glsl from './air-rime.glsl?raw'
import type { AirProfile } from './air-types.ts'

// Stub profile; the Rime owner replaces the shader and update logic.
const rime: AirProfile = {
  id: 'rime',
  fragmentShader: glsl,
  extraUniforms: {},
  update() {
    return { active: false, cloudShade: 1 }
  }
}
export default rime
