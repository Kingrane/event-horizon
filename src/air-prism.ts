import glsl from './air-prism.glsl?raw'
import type { AirProfile } from './air-types.ts'

// Stub profile; the Opal owner replaces the shader and update logic.
const prism: AirProfile = {
  id: 'prism',
  fragmentShader: glsl,
  extraUniforms: {},
  update() {
    return { active: false, cloudShade: 1 }
  }
}
export default prism
