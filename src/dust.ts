import * as T from 'three'

const COUNT = 420
const BOX = 34

const dustVert = `
attribute float side;
attribute float seed;
uniform vec3 uScroll;
uniform vec3 uVelDir;
uniform float uStreak;
uniform float uBox;
varying float vAlpha;
varying float vSide;
void main() {
  vec3 wrapped = mod(position - uScroll, uBox) - uBox * 0.5;
  // Slightly elongate along travel direction while keeping a crisp mote at low speed.
  float len = (0.055 + seed * 0.14) + uStreak * (0.65 + seed * 2.55);
  vec3 worldPos = wrapped - uVelDir * (side * len);
  vec4 mv = modelViewMatrix * vec4(worldPos, 1.0);
  float dist = -mv.z;
  float edge = max(abs(wrapped.x), max(abs(wrapped.y), abs(wrapped.z))) / (uBox * 0.5);
  float fadeBox = 1.0 - smoothstep(0.62, 1.0, edge);
  float fadeNear = smoothstep(1.25, 4.2, dist);
  float fadeFar = 1.0 - smoothstep(uBox * 0.30, uBox * 0.52, dist);
  vAlpha = fadeBox * fadeNear * fadeFar * (0.45 + 0.55 * seed);
  vSide = side;
  gl_Position = projectionMatrix * mv;
}
`

const dustFrag = `
uniform vec3 uColor;
uniform float uOpacity;
varying float vAlpha;
varying float vSide;
void main() {
  float tail = 1.0 - vSide * 0.85;
  float a = vAlpha * tail * uOpacity;
  if (a < 0.002) discard;
  gl_FragColor = vec4(uColor * a, a);
}
`

function seeded(i: number) {
  const s = Math.sin(i * 127.1 + 311.7) * 43758.5453123
  return s - Math.floor(s)
}

export class CosmicDust {
  readonly mesh: T.LineSegments
  private readonly mat: T.ShaderMaterial
  private readonly scroll = new T.Vector3()
  private readonly tmp = new T.Vector3()
  private readonly invCam = new T.Quaternion()

  constructor() {
    const pos = new Float32Array(COUNT * 2 * 3)
    const side = new Float32Array(COUNT * 2)
    const seed = new Float32Array(COUNT * 2)
    for (let i = 0; i < COUNT; i++) {
      const x = (seeded(i * 3 + 1) - 0.5) * BOX
      const y = (seeded(i * 3 + 2) - 0.5) * BOX
      const z = (seeded(i * 3 + 3) - 0.5) * BOX
      const s = seeded(i * 5 + 7)
      for (let v = 0; v < 2; v++) {
        const k = i * 2 + v
        pos[k * 3] = x
        pos[k * 3 + 1] = y
        pos[k * 3 + 2] = z
        side[k] = v
        seed[k] = s
      }
    }
    const geo = new T.BufferGeometry()
    geo.setAttribute('position', new T.BufferAttribute(pos, 3))
    geo.setAttribute('side', new T.BufferAttribute(side, 1))
    geo.setAttribute('seed', new T.BufferAttribute(seed, 1))
    this.mat = new T.ShaderMaterial({
      vertexShader: dustVert,
      fragmentShader: dustFrag,
      transparent: true,
      depthWrite: false,
      blending: T.AdditiveBlending,
      uniforms: {
        uScroll: { value: new T.Vector3() },
        uVelDir: { value: new T.Vector3(0, 0, 1) },
        uStreak: { value: 0 },
        uBox: { value: BOX },
        uColor: { value: new T.Color(0xffe6c4) },
        uOpacity: { value: 0 },
      },
    })
    this.mesh = new T.LineSegments(geo, this.mat)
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
    if (onGround || (speed < 0.08 && !boost)) {
      u.uOpacity.value = 0
      this.mesh.visible = false
      return
    }
    this.mesh.visible = true
    this.invCam.copy(cam.quaternion).invert()
    // Keep scroll wrapped cleanly inside [0, BOX) so float32 stays razor-sharp forever.
    const visualSpeed = Math.min(34, speed * (phase === 7 ? 0.42 : phase === 4 ? 1.8 : 0.65) + boost * 14)
    this.tmp.copy(vel)
    if (this.tmp.lengthSq() > 1e-6) this.tmp.normalize()
    else this.tmp.set(0, 0, -1)
    this.scroll.addScaledVector(this.tmp, visualSpeed * dt)
    this.scroll.set(
      ((this.scroll.x % BOX) + BOX) % BOX,
      ((this.scroll.y % BOX) + BOX) % BOX,
      ((this.scroll.z % BOX) + BOX) % BOX,
    )
    // Transform scroll & velocity direction into camera-local space so dust wraps seamlessly.
    u.uScroll.value.copy(this.scroll).applyQuaternion(this.invCam)
    this.mesh.position.copy(cam.position)
    this.mesh.quaternion.copy(cam.quaternion)
    u.uVelDir.value.copy(this.tmp).applyQuaternion(this.invCam)
    const speedNorm = T.MathUtils.smoothstep(speed, 0.25, 22)
    const motionScale = reduced ? 0.25 : 1.0
    u.uStreak.value = Math.min(2.1, speedNorm * 0.85 + boost * 1.45) * motionScale
    const baseOpacity = (0.07 + 0.28 * speedNorm + 0.22 * boost) * (cockpit ? 1.20 : 1.0) * (1 - 0.92 * dark) * motionScale
    u.uOpacity.value = Math.min(0.52, baseOpacity)
    const col = u.uColor.value as T.Color
    if (phase === 0) col.setHex(0xffe1b8)
    else if (phase === 2) col.setHex(0x9be2ff)
    else if (phase === 3) col.setHex(0xe8f4ff)
    else if (phase === 4) col.setHex(0xffd29a)
    else if (phase === 5) col.setHex(0xffe2ae)
    else if (phase === 6) col.setHex(0xffc3d2)
    else if (phase === 7) col.setHex(0xf3d4a4)
    else col.setHex(0xe4e8ef)
  }

  dispose() {
    this.mesh.geometry.dispose()
    this.mat.dispose()
  }
}
