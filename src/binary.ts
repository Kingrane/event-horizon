import * as T from 'three'

const V = T.Vector3

export const BINARY_WORLD = 6
export const BINARY_RS1 = 1.45
export const BINARY_RS2 = 0.92
export const BINARY_A1 = 4.9
export const BINARY_A2 = 8.0
export const BINARY_OMEGA = 0.092

// Shared gentle tilt so the orbital dance reads clearly from spawn and every camera mode.
export const BINARY_AXIS = new V(-0.08, 1.0, 0.12).normalize()

// Panoramic arrival ~22° above the orbital plane showing both mini-discs, bridge & outer ring.
export const binarySpawn = new V(6, 20, 56)
export const binaryReturn = new V(-34, 18, 42)
export const binaryCenter = new V(0, 0, 0)
export const binaryBridge = new V(0, 2, 0)
export const binaryOuter = new V(-28, 8, -18)

const _right = new V(1, 0, 0).cross(BINARY_AXIS).normalize()
// Build orthonormal orbital plane basis matching src/binary.glsl makeBasis(uAxis).
const _up = BINARY_AXIS.clone()
const _ref = Math.abs(_up.y) < 0.9 ? new V(0, 1, 0) : new V(1, 0, 0)
const _basisX = _ref.clone().cross(_up).normalize()
const _basisZ = _up.clone().cross(_basisX)
void _right

/**
 * Exact 3D world-space positions of both orbiting supermassive black holes,
 * matched bit-for-bit with the GPU uniform upload inside src/renderer.ts.
 */
export function binaryPositions(time: number, outA: T.Vector3, outB: T.Vector3, phaseOffset = 0.42): void {
  const angle = time * BINARY_OMEGA + phaseOffset
  const c = Math.cos(angle)
  const s = Math.sin(angle)
  // Primary (BH-A) orbits at +a1, secondary (BH-B) oppositely at -a2.
  outA.copy(_basisX).multiplyScalar(c * BINARY_A1).addScaledVector(_basisZ, s * BINARY_A1)
  outB.copy(_basisX).multiplyScalar(-c * BINARY_A2).addScaledVector(_basisZ, -s * BINARY_A2)
}

const vert3 = `out vec2 uv0;void main(){uv0=uv;gl_Position=vec4(position.xy,0.,1.);}`

export function createBinaryMaterial(noiseSrc: string, binaryFrag: string, grain: T.Texture, qNoise: T.Texture, sky: T.Texture): T.ShaderMaterial {
  return new T.ShaderMaterial({
    glslVersion: T.GLSL3,
    vertexShader: vert3,
    fragmentShader: noiseSrc + binaryFrag,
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
      uAxis: { value: BINARY_AXIS.clone() },
      uBhA: { value: new V(BINARY_A1, 0, 0) },
      uBhB: { value: new V(-BINARY_A2, 0, 0) },
      uRs1: { value: BINARY_RS1 },
      uRs2: { value: BINARY_RS2 },
      time: { value: 0 },
      reduced: { value: 0 },
      uQuality: { value: 4 },
      uCamNear: { value: 0.04 },
      uCamFar: { value: 10000 }
    }
  })
}

const _dir = new V()
const _toA = new V()
const _toB = new V()

/**
 * Dynamic two-source HDR lighting for Kepler inside BINARY:
 * primary silver-gold core key + secondary champagne-copper rim shifting as they orbit!
 */
export function applyBinaryLighting(
  pos: T.Vector3,
  bhA: T.Vector3,
  bhB: T.Vector3,
  time: number,
  reduced: boolean,
  sun: T.DirectionalLight,
  rim: T.DirectionalLight,
  bounce: T.DirectionalLight,
  ambient: T.HemisphereLight,
  scene: T.Scene
) {
  _toA.subVectors(bhA, pos)
  const dA = Math.max(2.5, _toA.length())
  _toA.divideScalar(dA)
  _toB.subVectors(bhB, pos)
  const dB = Math.max(2.5, _toB.length())
  _toB.divideScalar(dB)
  const pulse = reduced ? 0 : Math.sin(time * 2.4) * 0.06
  _dir.copy(_toA).addScaledVector(BINARY_AXIS, 0.22).normalize()

  sun.position.copy(_dir).multiplyScalar(28)
  sun.color.setRGB(1.0, 0.94, 0.84)
  sun.intensity = 2.6 + Math.min(2.2, 46 / dA) + pulse

  rim.position.copy(_toB).addScaledVector(BINARY_AXIS, -0.28).normalize().multiplyScalar(24)
  rim.color.setRGB(0.86, 0.72, 0.56)
  rim.intensity = 1.45 + Math.min(1.6, 30 / dB)

  bounce.position.copy(BINARY_AXIS).multiplyScalar(pos.dot(BINARY_AXIS) >= 0 ? -22 : 22)
  bounce.color.setRGB(0.75, 0.66, 0.56)
  bounce.intensity = 0.55

  ambient.color.setHex(0xbcc6d6)
  ambient.groundColor.setHex(0x3a2a1e)
  ambient.intensity = 0.58
  scene.environmentIntensity = 0.46 + Math.min(0.28, 18 / Math.min(dA, dB))
}
