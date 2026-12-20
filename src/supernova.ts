import * as T from 'three'

const V = T.Vector3

export const SUPERNOVA_WORLD = 6

// Hero panoramic spawn showing the entire expanding Cassiopeia A / Crab Nebula shell,
// tilted SN 1987A beaded shock ring, cyan inner wind cavity and blazing compact remnant.
export const supernovaSpawn = new V(14, 24, 102)
// Return fold cleanly off to the side so the hero arrival shot is unobstructed.
export const supernovaReturn = new V(-46, 30, 74)
// Key exploration landmarks inside the supernova remnant.
export const supernovaCore = new V(0, 0, 0)
export const supernovaRingPoint = new V(46, 18, 12)
export const supernovaFilament = new V(-34, -18, 38)
export const supernovaBlastWave = new V(72, 12, -46)

// Tilted axis for the SN 1987A-inspired beaded equatorial shock ring.
export const SUPERNOVA_AXIS = new V(0.24, 0.92, -0.30).normalize()

const vert3 = `out vec2 uv0;void main(){uv0=uv;gl_Position=vec4(position.xy,0.,1.);}`

export function createSupernovaMaterial(
  noiseSrc: string,
  supernovaFrag: string,
  grain: T.Texture,
  vol3D: T.Data3DTexture,
  sky: T.Texture
): T.ShaderMaterial {
  return new T.ShaderMaterial({
    glslVersion: T.GLSL3,
    vertexShader: vert3,
    fragmentShader: noiseSrc + supernovaFrag,
    depthTest: true,
    depthFunc: T.AlwaysDepth,
    depthWrite: true,
    uniforms: {
      grain: { value: grain },
      uVol3D: { value: vol3D },
      sky: { value: sky },
      frame: { value: new T.Matrix3() },
      plane: { value: new T.Vector2() },
      eye: { value: new V() },
      uAxis: { value: SUPERNOVA_AXIS.clone() },
      time: { value: 0 },
      reduced: { value: 0 },
      uQuality: { value: 4 },
      uCamNear: { value: 0.04 },
      uCamFar: { value: 10000 }
    }
  })
}

const _dir = new V()
const _perp = new V()

/**
 * Dynamic HDR ship lighting inside the Supernova remnant:
 * incandescent blue-white neutron star core + shimmering H-alpha rose/crimson
 * and O-III cyan nebula bounce depending on depth inside the shell.
 */
export function applySupernovaLighting(
  pos: T.Vector3,
  time: number,
  reduced: boolean,
  sun: T.DirectionalLight,
  rim: T.DirectionalLight,
  bounce: T.DirectionalLight,
  ambient: T.HemisphereLight,
  scene: T.Scene
) {
  const r = Math.max(4.0, pos.length())
  _dir.copy(pos).negate().normalize()
  _perp.set(-_dir.z, 0.25, _dir.x).normalize()

  const pulse = reduced ? 0 : Math.sin(time * 3.8) * 0.14 + Math.sin(time * 9.1) * 0.04
  const coreGain = Math.min(2.6, 54 / Math.max(14, r))
  const inShell = Math.max(0, Math.min(1, 1 - Math.abs(r - 48) / 34))

  // Blazing young compact remnant key light (crisp electric blue-white).
  sun.position.copy(_dir).multiplyScalar(28)
  sun.color.setRGB(0.84, 0.94, 1.15)
  sun.intensity = 2.4 + coreGain * 1.4 + pulse

  // Warm H-alpha crimson-rose ionized shell rim light.
  rim.position.copy(_perp).multiplyScalar(26)
  rim.color.setRGB(0.98, 0.36, 0.48)
  rim.intensity = 1.45 + inShell * 1.65

  // Subtle turquoise O-III / S-II gold bounce from the inner wind cavity.
  bounce.position.copy(SUPERNOVA_AXIS).multiplyScalar(-Math.sign(pos.y || 1) * 20)
  bounce.color.setRGB(0.28, 0.84, 0.92)
  bounce.intensity = 0.72 + Math.max(0, 1 - r / 52) * 0.9

  ambient.color.setHex(0x6ea8cc)
  ambient.groundColor.setHex(0x3a1828)
  ambient.intensity = 0.52 + inShell * 0.18
  scene.environmentIntensity = 0.48 + Math.min(0.28, coreGain * 0.14)
}
