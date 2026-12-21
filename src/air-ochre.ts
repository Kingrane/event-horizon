import glsl from './air-ochre.glsl?raw'
import type { AirProfile } from './air-types.ts'

// Stub profile; the Ochre owner replaces the shader and update logic.
const ochre: AirProfile = {
  id: 'ochre',
  fragmentShader: glsl,
  extraUniforms: {},
  update() {
    return { active: false, cloudShade: 1 }
  }
}
export default ochre
