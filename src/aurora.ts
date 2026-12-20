import * as T from 'three'
import noise from './noise.glsl?raw'
import auroraFragment from './aurora.glsl?raw'

// Cirrus polar aurora: procedural nested dipole shells around both magnetic poles.
// Geometry is one merged indexed buffer of semi-transparent ribbons (main curtains,
// diffuse veils, high crown rays, polar caps). Every layer sits on its own dipole
// colatitude, so shells never intersect; additive premultiplied blending makes draw
// order irrelevant and keeps the bodies-layer alpha untouched for the sky pass.

const TAU = Math.PI * 2

// The cloud bands and polar haze of Cirrus (planet.glsl, kind == 7) are aligned
// with this spin axis. The magnetic dipole is tilted ~11.5 degrees from it.
export const SPIN_AXIS = new T.Vector3(0.36, 0.88, 0.29).normalize()
const MAG_TILT = 11.5 * Math.PI / 180
const TILT_REF = new T.Vector3(0.25, 0.1, 0.96).normalize()
const TILT_DIR = new T.Vector3().crossVectors(SPIN_AXIS, TILT_REF).normalize()
export const MAG_AXIS = new T.Vector3()
  .copy(SPIN_AXIS).multiplyScalar(Math.cos(MAG_TILT))
  .addScaledVector(TILT_DIR, Math.sin(MAG_TILT)).normalize()
export const MAG_TANGENT = new T.Vector3().crossVectors(MAG_AXIS, SPIN_AXIS).normalize()
export const MAG_BINORMAL = new T.Vector3().crossVectors(MAG_AXIS, MAG_TANGENT).normalize()

// Dipole field lines: r = L sin^2(theta), anchored at r = 1 (sin^2 theta0 = 1/L).
export function dipoleColatitude(r: number, theta0: number) {
  const s = Math.sqrt(Math.max(0, r)) * Math.sin(theta0)
  return Math.asin(Math.min(1, Math.max(0, s)))
}

// 0 main curtain, 1 diffuse veil, 2 high crown rays, 3 polar cap.
export type AuroraKind = 0 | 1 | 2 | 3
export type AuroraLayer = {
  name: string
  pole: 1 | -1
  kind: AuroraKind
  theta: number
  rBase: number
  rTop: number
  freq: number
  gain: number
  seed: number
  bias: number
  fine: number
  arcFrag: number
  phase: number
  segU: number
  segV: number
}

// Ordered by visual importance: the first 4 layers are the minimum LOD, the first
// 8 add the inner curtains and low veils, the last 4 add outer veils and crown rays.
// Colatitudes stay strictly ordered (cap < inner < crown < main < veil < outer) so
// no two shells can cross at any altitude.
export const LAYERS: AuroraLayer[] = [
  { name: 'main-n', pole: 1, kind: 0, theta: 0.415, rBase: 1.020, rTop: 1.360, freq: 1.0, gain: 1.18, seed: 1.0, bias: 0.55, fine: 1.0, arcFrag: 0.22, phase: 0.4, segU: 192, segV: 9 },
  { name: 'main-s', pole: -1, kind: 0, theta: 0.428, rBase: 1.020, rTop: 1.345, freq: 1.0, gain: 1.12, seed: 3.7, bias: 0.42, fine: 1.0, arcFrag: 0.26, phase: 2.1, segU: 192, segV: 9 },
  { name: 'cap-n', pole: 1, kind: 3, theta: 0.298, rBase: 1.012, rTop: 1.012, freq: 1.0, gain: 0.20, seed: 5.3, bias: 0.50, fine: 0.6, arcFrag: 0.0, phase: 0.9, segU: 64, segV: 8 },
  { name: 'cap-s', pole: -1, kind: 3, theta: 0.312, rBase: 1.012, rTop: 1.012, freq: 1.0, gain: 0.18, seed: 7.9, bias: 0.50, fine: 0.6, arcFrag: 0.0, phase: 2.8, segU: 64, segV: 8 },
  { name: 'inner-n', pole: 1, kind: 0, theta: 0.352, rBase: 1.018, rTop: 1.300, freq: 1.42, gain: 0.78, seed: 9.4, bias: 0.72, fine: 0.9, arcFrag: 0.50, phase: 1.3, segU: 160, segV: 8 },
  { name: 'inner-s', pole: -1, kind: 0, theta: 0.364, rBase: 1.019, rTop: 1.280, freq: 1.5, gain: 0.74, seed: 11.6, bias: 0.68, fine: 0.9, arcFrag: 0.55, phase: 3.2, segU: 160, segV: 8 },
  { name: 'veil-n', pole: 1, kind: 1, theta: 0.472, rBase: 1.028, rTop: 1.285, freq: 0.82, gain: 0.34, seed: 13.2, bias: 0.38, fine: 0.35, arcFrag: 0.18, phase: 0.2, segU: 128, segV: 6 },
  { name: 'veil-s', pole: -1, kind: 1, theta: 0.488, rBase: 1.028, rTop: 1.265, freq: 0.86, gain: 0.32, seed: 15.8, bias: 0.40, fine: 0.35, arcFrag: 0.20, phase: 2.5, segU: 128, segV: 6 },
  { name: 'outer-n', pole: 1, kind: 1, theta: 0.528, rBase: 1.032, rTop: 1.235, freq: 0.70, gain: 0.18, seed: 17.3, bias: 0.50, fine: 0.25, arcFrag: 0.12, phase: 1.1, segU: 112, segV: 5 },
  { name: 'outer-s', pole: -1, kind: 1, theta: 0.545, rBase: 1.032, rTop: 1.220, freq: 0.74, gain: 0.17, seed: 19.7, bias: 0.50, fine: 0.25, arcFrag: 0.12, phase: 3.4, segU: 112, segV: 5 },
  { name: 'crown-n', pole: 1, kind: 2, theta: 0.398, rBase: 1.070, rTop: 1.485, freq: 1.75, gain: 0.68, seed: 21.4, bias: 0.82, fine: 1.0, arcFrag: 0.35, phase: 0.7, segU: 160, segV: 7 },
  { name: 'crown-s', pole: -1, kind: 2, theta: 0.412, rBase: 1.070, rTop: 1.465, freq: 1.82, gain: 0.62, seed: 23.9, bias: 0.85, fine: 1.0, arcFrag: 0.38, phase: 3.0, segU: 160, segV: 7 }
]

// Outer radius used for culling and screen-size LOD, in planet radii.
export const AURORA_RADIUS = 1.66
export const LOD_STEPS = [2.4, 16, 56] as const
export const LOD_LAYERS = [0, 4, 8, 12] as const
export const LOD_DETAIL = [0, 0.28, 0.64, 1] as const

// Detail level from the apparent pixel radius of the aurora shell.
export function auroraLod(pixelRadius: number): 0 | 1 | 2 | 3 {
  if (!(pixelRadius >= LOD_STEPS[0])) return 0
  if (pixelRadius < LOD_STEPS[1]) return 1
  if (pixelRadius < LOD_STEPS[2]) return 2
  return 3
}

const _dir = new T.Vector3()
function ovalDir(pole: number, theta: number, phi: number, out: T.Vector3) {
  const st = Math.sin(theta), ct = Math.cos(theta)
  const cx = Math.cos(phi), sx = Math.sin(phi)
  return out.set(
    MAG_AXIS.x * pole * ct + (MAG_TANGENT.x * cx + MAG_BINORMAL.x * sx) * st,
    MAG_AXIS.y * pole * ct + (MAG_TANGENT.y * cx + MAG_BINORMAL.y * sx) * st,
    MAG_AXIS.z * pole * ct + (MAG_TANGENT.z * cx + MAG_BINORMAL.z * sx) * st
  )
}

export function buildAuroraGeometry() {
  const position: number[] = [], uv: number[] = [], aOval: number[] = [], aShape: number[] = [], aLook: number[] = [], index: number[] = []
  const layerIndexCounts: number[] = []
  for (const L of LAYERS) {
    const base = position.length / 3
    const cols = L.segU + 1, rows = L.segV + 1
    for (let j = 0; j < rows; j++) {
      const v = j / L.segV
      for (let i = 0; i < cols; i++) {
        const u = i / L.segU
        const phi = u * TAU
        let r: number, theta: number
        if (L.kind === 3) {
          theta = L.theta * v
          r = L.rBase
        } else {
          r = L.rBase + (L.rTop - L.rBase) * v
          theta = dipoleColatitude(r, L.theta)
        }
        ovalDir(L.pole, theta, phi, _dir)
        position.push(_dir.x * r, _dir.y * r, _dir.z * r)
        uv.push(u, v)
        aOval.push(L.pole, L.theta, L.phase, L.kind)
        aShape.push(L.rBase, L.rTop, L.freq, L.gain)
        aLook.push(L.seed, L.bias, L.fine, L.arcFrag)
      }
    }
    for (let j = 0; j < L.segV; j++) {
      for (let i = 0; i < L.segU; i++) {
        const a = base + j * cols + i, b = a + 1, c = a + cols, d = c + 1
        index.push(a, c, b, b, c, d)
      }
    }
    layerIndexCounts.push(index.length)
  }
  const geometry = new T.BufferGeometry()
  geometry.setAttribute('position', new T.Float32BufferAttribute(position, 3))
  geometry.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
  geometry.setAttribute('aOval', new T.Float32BufferAttribute(aOval, 4))
  geometry.setAttribute('aShape', new T.Float32BufferAttribute(aShape, 4))
  geometry.setAttribute('aLook', new T.Float32BufferAttribute(aLook, 4))
  geometry.setIndex(index)
  geometry.boundingSphere = new T.Sphere(new T.Vector3(), AURORA_RADIUS)
  geometry.userData.layerIndexCounts = layerIndexCounts
  return geometry
}

// The vertex shader builds each ribbon vertex from the merged attributes and ends
// with #include <project_vertex>, so bendGeometry() redirects it through projectBody
// and gives it the same geodesic depth as the planet and its atmosphere.
export const AURORA_VERTEX = /* glsl */`
attribute vec4 aOval;
attribute vec4 aShape;
attribute vec4 aLook;
uniform float uTime;
uniform vec3 uMagAxis;
uniform vec3 uTangent;
varying vec2 vUv;
varying vec4 vOval;
varying vec4 vShape;
varying vec4 vLook;
varying vec3 vFootW;
varying vec3 vRadialW;
varying vec3 vWorldPos;
const float TAU = 6.28318530718;

vec3 ovalDirection(vec3 axis, vec3 east, vec3 north, float theta, float phi) {
  return axis * cos(theta) + (east * cos(phi) + north * sin(phi)) * sin(theta);
}

void main() {
  vUv = uv;
  vOval = aOval;
  vShape = aShape;
  vLook = aLook;
  vec3 M = normalize(uMagAxis);
  vec3 T = normalize(uTangent - M * dot(uTangent, M));
  vec3 B = cross(M, T);
  vec3 axis = M * aOval.x;
  float theta0 = aOval.y;
  float phase = aOval.z;
  float kind = aOval.w;
  float seed = aLook.x;
  float phi = uv.x * TAU;
  float v = uv.y;
  float rBase = aShape.x;
  float rTop = aShape.y;
  // Slow oval eccentricity shared by all layers keeps nested shells ordered.
  float ovalShape = 1.0 + 0.050 * cos(phi - 0.65) + 0.020 * cos(phi * 2.0 + 0.9);
  float theta = 0.0;
  float footTheta = 0.0;
  float r = 1.0;
  float phiRender = phi;
  if (kind > 2.5) {
    theta = theta0 * v;
    footTheta = theta;
    r = rBase;
  } else {
    float w1 = sin(phi * 2.0 + phase + uTime * 0.052);
    float w2 = sin(phi * 3.0 - phase * 1.7 - uTime * 0.079);
    phiRender = phi + 0.040 * w1 + 0.016 * w2;
    float flow = 0.55 * sin(phi * 4.0 + v * 2.2 - uTime * 0.21 + phase * 2.3)
               + 0.45 * sin(phi * 7.0 - v * 1.4 + uTime * 0.16 + seed * 3.1);
    // Shared undulation: every layer folds with the same wave at a given (phi, v),
    // so neighbouring shells ripple together and can never cross each other.
    float undulate = 0.038 * sin(phi * 3.0 + v * 2.3 - uTime * 0.17)
                   + 0.018 * sin(phi * 6.0 - v * 1.6 + uTime * 0.11);
    float span = rTop - rBase;
    float topSway = 1.0 + 0.085 * sin(phi * 2.0 + phase + uTime * 0.085)
                        + 0.045 * sin(phi * 5.0 - phase * 1.6 - uTime * 0.13);
    float th0 = theta0 * ovalShape;
    r = rBase + span * v * topSway * (1.0 + 0.028 * flow * v);
    phiRender += v * (0.020 * flow + undulate);
    theta = asin(clamp(sqrt(r) * sin(th0), 0.0, 0.995));
    footTheta = th0;
  }
  vec3 radialDir = ovalDirection(axis, T, B, theta, phiRender);
  vec3 footDir = ovalDirection(axis, T, B, footTheta, phi);
  vec3 transformed = radialDir * r;
  vec4 wp = modelMatrix * vec4(transformed, 1.0);
  vWorldPos = wp.xyz;
  mat3 rot = mat3(modelMatrix);
  vRadialW = normalize(rot * radialDir);
  vFootW = normalize(rot * footDir);
  #include <project_vertex>
}
`

const _size = new T.Vector2()

export function makeAurora(grain: T.Texture, sunDir: { value: T.Vector3 }, time: { value: number }) {
  const geometry = buildAuroraGeometry()
  const layerIndexCounts = geometry.userData.layerIndexCounts as number[]
  const material = new T.ShaderMaterial({
    uniforms: {
      grain: { value: grain },
      uTime: time,
      uSunDir: sunDir,
      uDetail: { value: 1 },
      uMagAxis: { value: MAG_AXIS },
      uTangent: { value: MAG_TANGENT }
    },
    vertexShader: AURORA_VERTEX,
    fragmentShader: noise + auroraFragment,
    transparent: true,
    depthWrite: false,
    depthTest: true,
    side: T.DoubleSide,
    blending: T.CustomBlending,
    blendEquation: T.AddEquation,
    blendSrc: T.OneFactor,
    blendDst: T.OneFactor,
    blendSrcAlpha: T.ZeroFactor,
    blendDstAlpha: T.OneFactor
  })
  const mesh = new T.Mesh(geometry, material)
  mesh.name = 'CirrusAurora'
  mesh.renderOrder = 2
  mesh.frustumCulled = true
  // Screen-size LOD: drop the whole effect when the shell is just a few pixels,
  // trim shells and fibre octaves when small. Frustum culling skips it entirely
  // whenever the planet is off screen.
  mesh.onBeforeRender = (renderer, _scene, camera) => {
    const e = mesh.matrixWorld.elements
    const sx = Math.hypot(e[0], e[1], e[2])
    const dx = e[12] - camera.position.x, dy = e[13] - camera.position.y, dz = e[14] - camera.position.z
    const dist = Math.hypot(dx, dy, dz)
    let pixelRadius = Infinity
    if (camera instanceof T.PerspectiveCamera) {
      const rt = renderer.getRenderTarget()
      const height = rt ? rt.height : renderer.getDrawingBufferSize(_size).y
      const tanHalf = Math.tan(camera.fov * Math.PI / 360)
      const outer = sx * AURORA_RADIUS
      const ratio = outer / Math.max(dist, 1e-4)
      if (ratio < 1) pixelRadius = ratio / Math.sqrt(1 - ratio * ratio) / tanHalf * height * 0.5
    }
    const lod = auroraLod(pixelRadius)
    const layers = LOD_LAYERS[lod]
    const count = layers ? layerIndexCounts[layers - 1] : 0
    if (geometry.drawRange.count !== count) geometry.setDrawRange(0, count)
    material.uniforms.uDetail.value = LOD_DETAIL[lod]
  }
  return mesh
}
