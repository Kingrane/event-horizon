import * as T from 'three'

const COUNT = 140
const BOX = 36

const dustVert = `
attribute float seed;
uniform vec3 uScroll;
uniform float uBox;
uniform float uScale;
varying float vAlpha;
void main() {
  vec3 wrapped = mod(position - uScroll, uBox) - uBox * 0.5;
  vec4 mv = modelViewMatrix * vec4(wrapped, 1.0);
  float dist = max(0.5, -mv.z);
  float edge = max(abs(wrapped.x), max(abs(wrapped.y), abs(wrapped.z))) / (uBox * 0.5);
  float fadeBox = 1.0 - smoothstep(0.55, 1.0, edge);
  float fadeNear = smoothstep(2.2, 6.0, dist);
  float fadeFar = 1.0 - smoothstep(uBox * 0.28, uBox * 0.50, dist);
  vAlpha = fadeBox * fadeNear * fadeFar * (0.35 + 0.65 * seed);
  // Subtle round dust motes — never lines or hard pixels.
  gl_PointSize = clamp((1.3 + seed * 1.9) * uScale * (14.0 / dist), 1.1, 3.8);
  gl_Position = projectionMatrix * mv;
}
`

const dustFrag = `
uniform vec3 uColor;
uniform float uOpacity;
varying float vAlpha;
void main() {
  vec2 c = gl_PointCoord - 0.5;
  float r2 = dot(c, c);
  if (r2 > 0.25) discard;
  float soft = exp(-r2 * 18.0);
  float a = vAlpha * soft * uOpacity;
  if (a < 0.002) discard;
  gl_FragColor = vec4(uColor * a, a);
}
`

function seeded(i: number) {
  const s = Math.sin(i * 127.1 + 311.7) * 43758.5453123
  return s - Math.floor(s)
}

export class CosmicDust {
  readonly mesh: T.Points
  private readonly mat: T.ShaderMaterial
  private readonly scroll = new T.Vector3()
  private readonly tmp = new T.Vector3()
  private readonly invCam = new T.Quaternion()

  constructor() {
    const pos = new Float32Array(COUNT * 3)
    const seed = new Float32Array(COUNT)
    for (let i = 0; i < COUNT; i++) {
      pos[i * 3] = (seeded(i * 3 + 1) - 0.5) * BOX
      pos[i * 3 + 1] = (seeded(i * 3 + 2) - 0.5) * BOX
      pos[i * 3 + 2] = (seeded(i * 3 + 3) - 0.5) * BOX
      seed[i] = seeded(i * 5 + 7)
    }
    const geo = new T.BufferGeometry()
    geo.setAttribute('position', new T.BufferAttribute(pos, 3))
    geo.setAttribute('seed', new T.BufferAttribute(seed, 1))
    this.mat = new T.ShaderMaterial({
      vertexShader: dustVert,
      fragmentShader: dustFrag,
      transparent: true,
      depthWrite: false,
      blending: T.AdditiveBlending,
      uniforms: {
        uScroll: { value: new T.Vector3() },
        uBox: { value: BOX },
        uScale: { value: Math.min(devicePixelRatio || 1, 1.65) },
        uColor: { value: new T.Color(0xffe6c4) },
        uOpacity: { value: 0 },
      },
    })
    this.mesh = new T.Points(geo, this.mat)
    this.mesh.frustumCulled = false
    this.mesh.renderOrder = 1
  }

  update(
    cam: T.Camera,
    vel: T.Vector3,
    dt: number,
    phase: number,
    boost: number,
    dark: number,
    cockpit: boolean,
    reduced: boolean,
    onGround: boolean,
  ) {
    const speed = vel.length()
    const u = this.mat.uniforms
    if (onGround || (speed < 0.12 && !boost)) {
      u.uOpacity.value = 0
      this.mesh.visible = false
      return
    }
    this.mesh.visible = true
    this.invCam.copy(cam.quaternion).invert()
    const visualSpeed = Math.min(26, speed * (phase === 7 ? 0.36 : phase === 4 ? 1.5 : 0.52) + boost * 10)
    this.tmp.copy(vel)
    if (this.tmp.lengthSq() > 1e-6) this.tmp.normalize()
    else this.tmp.set(0, 0, -1)
    this.scroll.addScaledVector(this.tmp, visualSpeed * dt)
    this.scroll.set(
      ((this.scroll.x % BOX) + BOX) % BOX,
      ((this.scroll.y % BOX) + BOX) % BOX,
      ((this.scroll.z % BOX) + BOX) % BOX,
    )
    u.uScroll.value.copy(this.scroll).applyQuaternion(this.invCam)
    this.mesh.position.copy(cam.position)
    this.mesh.quaternion.copy(cam.quaternion)
    u.uScale.value = Math.min(devicePixelRatio || 1, 1.65)
    const speedNorm = T.MathUtils.smoothstep(speed, 0.3, 22)
    const motionScale = reduced ? 0.25 : 1.0
    const baseOpacity = (0.02 + 0.08 * speedNorm + 0.05 * boost) * (cockpit ? 1.15 : 1.0) * (1 - 0.92 * dark) * motionScale
    u.uOpacity.value = Math.min(0.14, baseOpacity)
    const col = u.uColor.value as T.Color
    if (phase === 0) col.setHex(0xffe4c4)
    else if (phase === 2) col.setHex(0xa8e6ff)
    else if (phase === 3) col.setHex(0xe8f4ff)
    else if (phase === 4) col.setHex(0xffd7a6)
    else if (phase === 5) col.setHex(0xffe4b8)
    else if (phase === 6) col.setHex(0xffcdd9)
    else if (phase === 7) col.setHex(0xf3d4a4)
    else col.setHex(0xe4e8ef)
  }

  dispose() {
    this.mesh.geometry.dispose()
    this.mat.dispose()
  }
}
