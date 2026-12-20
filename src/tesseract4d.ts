import * as T from 'three'

const V = T.Vector3

export const TESSERACT_WORLD = 7
// Flight units -> voxel cell units (1 voxel cell = 12.5 flight units).
// Lets Kepler (~0.9 flight units wide) glide comfortably between monumental laminated beams.
export const TESSERACT_SCALE = 0.055
export const TESSERACT_SHIP_SCALE = 0.72

// Open cathedral intersection at voxel (0.5, 0.5, 0.5) looking straight down the Z shaft
// with dramatic interlocking bronze/steel/obsidian towers framing all four portals!
export const tesseractSpawn = new V(9.09, 9.09, 9.09)

// All 4 real 3D portals placed cleanly inside carved axial alcoves visible from the cathedral!
export const tesseractReturn   = new V(9.09, 9.09, 45.45)    // -> World 0 (Black Hole, straight ahead)
export const tesseractToQuasar = new V(36.36, 9.09, 27.27)   // -> World 5 (Quasar, right-front bay)
export const tesseractToWhite  = new V(-18.18, 9.09, 27.27)  // -> World 3 (White Hole, left-front bay)
export const tesseractToVesper = new V(9.09, 27.27, 27.27)   // -> World 2 (Vesper Pulsar, upper bay)
export const tesseractCore     = new V(9.09, 9.09, 81.82)    // Deep axial landmark

const vert3 = `out vec2 uv0;void main(){uv0=uv;gl_Position=vec4(position.xy,0.,1.);}`

export function createTesseractMaterial(
  tesseractFrag: string,
  sky: T.Texture
): T.ShaderMaterial {
  return new T.ShaderMaterial({
    glslVersion: T.GLSL3,
    vertexShader: vert3,
    fragmentShader: tesseractFrag,
    depthTest: true,
    depthFunc: T.AlwaysDepth,
    depthWrite: true,
    uniforms: {
      sky: { value: sky },
      frame: { value: new T.Matrix3() },
      plane: { value: new T.Vector2() },
      eye: { value: new V() },
      uScale: { value: TESSERACT_SCALE },
      uW: { value: 0 },
      time: { value: 0 },
      reduced: { value: 0 },
      uQuality: { value: 4 },
      uCamNear: { value: 0.04 },
      uCamFar: { value: 10000 },
      uPixels: { value: 1080 },
      // Portal world centers (voxel space) carved open automatically in the shader!
      uPortals: {
        value: [
          tesseractReturn.clone().multiplyScalar(TESSERACT_SCALE),
          tesseractToQuasar.clone().multiplyScalar(TESSERACT_SCALE),
          tesseractToWhite.clone().multiplyScalar(TESSERACT_SCALE),
          tesseractToVesper.clone().multiplyScalar(TESSERACT_SCALE)
        ]
      }
    }
  })
}

const _lightKey = new V(-0.53, 0.83, -0.37).normalize()
const _lightRim = new V(0.72, -0.24, 0.64).normalize()

/**
 * Dynamic HDR hull lighting matching Experiment 03's warm champagne key +
 * cool silver-slate reflector + subtle localized junction shimmer.
 */
export function applyTesseractLighting(
  pos: T.Vector3,
  w: number,
  time: number,
  reduced: boolean,
  sun: T.DirectionalLight,
  rim: T.DirectionalLight,
  bounce: T.DirectionalLight,
  ambient: T.HemisphereLight,
  scene: T.Scene
) {
  const pulse = reduced ? 0 : Math.sin(time * 2.1 + (pos.x + pos.y + pos.z) * 0.08) * 0.14
  const wTint = Math.max(-1, Math.min(1, w))

  // Warm champagne-gold directional key echoing Experiment 03 direct light.
  sun.position.copy(_lightKey).multiplyScalar(28)
  sun.color.setRGB(1.0, 0.89 - wTint * 0.05, 0.70 + wTint * 0.10)
  sun.intensity = 2.65 + pulse

  // Cool silver-cyan reflector from opposite side for crisp metallic readability.
  rim.position.copy(_lightRim).multiplyScalar(26)
  rim.color.setRGB(0.68, 0.84, 0.96)
  rim.intensity = 1.65 - pulse * 0.4

  // Warm smoked-bronze bounce from lower laminated beams.
  bounce.position.set(0.35, -1.0, 0.25).normalize().multiplyScalar(22)
  bounce.color.setRGB(0.62, 0.46, 0.30)
  bounce.intensity = 0.85

  ambient.color.setHex(0x8899a8)
  ambient.groundColor.setHex(0x281e16)
  ambient.intensity = 0.56
  scene.environmentIntensity = 0.52
}
