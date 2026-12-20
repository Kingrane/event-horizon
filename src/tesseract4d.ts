import * as T from 'three'

const V = T.Vector3

export const TESSERACT_WORLD = 7
// Flight units -> voxel cell units (1 voxel cell = 208.33 flight units).
// Monumental Interstellar scale: each laminated beam is ~90 flight units thick,
// dwarfing Kepler so the cathedral feels truly astronomical.
export const TESSERACT_SCALE = 0.0048
export const TESSERACT_SHIP_SCALE = 0.72
export const TESSERACT_PORTAL_RADIUS = 21.0
export const TESSERACT_SHIP_RADIUS = 3.4

const fromVoxel = (x: number, y: number, z: number) =>
  new V(x / TESSERACT_SCALE, y / TESSERACT_SCALE, z / TESSERACT_SCALE)

// Open cathedral intersection positioned back slightly inside the carved bay
// so all four monumental 3D portals frame Kepler cleanly on spawn!
export const tesseractSpawn    = fromVoxel(0.5, 0.5, 0.08)

// All 4 real 3D portals placed cleanly inside carved axial alcoves visible from the cathedral!
export const tesseractReturn   = fromVoxel(0.5, 0.5, 2.5)   // -> World 0 (Black Hole, straight ahead)
export const tesseractToQuasar = fromVoxel(2.0, 0.5, 1.5)   // -> World 5 (Quasar, right-front bay)
export const tesseractToWhite  = fromVoxel(-1.0, 0.5, 1.5)  // -> World 3 (White Hole, left-front bay)
export const tesseractToVesper = fromVoxel(0.5, 1.5, 1.5)   // -> World 2 (Vesper Pulsar, upper bay)
export const tesseractCore     = fromVoxel(0.5, 0.5, 4.5)   // Deep axial landmark

// Keep exact geometry constants synchronized with src/tesseract4d.glsl!
const THICKNESS = 0.215
const DEPTH_AMOUNT = 0.038

const PORTAL_VOXELS: readonly [number, number, number][] = [
  [0.5, 0.5, 2.5],
  [2.0, 0.5, 1.5],
  [-1.0, 0.5, 1.5],
  [0.5, 1.5, 1.5]
]

const fract = (x: number) => x - Math.floor(x)

function hash11(p: number): number {
  let x = fract(p * 0.1031)
  x *= x + 33.33
  x *= x + x
  return fract(x)
}

function hash21(px: number, py: number): number {
  let x = fract(px * 0.1031)
  let y = fract(py * 0.1030)
  let z = fract(px * 0.0973)
  const d = x * (y + 33.33) + y * (z + 33.33) + z * (x + 33.33)
  x += d
  y += d
  z += d
  return fract((x + y) * z)
}

const mod2 = (n: number) => ((n % 2) + 2) % 2

// Exact mirror of isCarvedCell() in src/tesseract4d.glsl so collisions match visuals 1:1.
export function isTesseractCarvedCell(wx: number, wy: number, wz: number): boolean {
  const cx = wx + 0.5
  const cy = wy + 0.5
  const cz = wz + 0.5
  if (Math.abs(cx - 0.5) < 1.25 && Math.abs(cy - 0.5) < 1.25 && Math.abs(cz - 0.8) < 1.65) return true
  if (Math.abs(cx - 0.5) < 0.75 && Math.abs(cy - 0.5) < 0.85 && cz > -0.6 && cz < 3.6) return true
  if (Math.abs(cy - 0.5) < 0.75 && Math.abs(cz - 1.5) < 0.75 && cx > -1.5 && cx < 2.6) return true
  if (Math.abs(cx - 0.5) < 0.75 && Math.abs(cz - 1.5) < 0.75 && cy > 0.0 && cy < 2.1) return true
  for (let i = 0; i < 4; i++) {
    const p = PORTAL_VOXELS[i]
    const dx = Math.abs(cx - p[0])
    const dy = Math.abs(cy - p[1])
    const dz = Math.abs(cz - p[2])
    if (Math.max(dx, dy, dz) < 0.78) return true
  }
  return false
}

function resolveAxisBox(
  lp: [number, number, number],
  cx: number, cy: number, cz: number,
  axis: number,
  radius: number,
  outPush: [number, number, number]
): boolean {
  if (Math.abs(mod2(cx) - mod2(cy)) < 0.5) return false
  const group = hash21(cx + axis * 37.17, cy + axis * 37.17)
  const hw = THICKNESS + (group - 0.5) * 0.048 + 0.004
  const hh = THICKNESS + (hash11(group * 71.0) - 0.5) * 0.042 + DEPTH_AMOUNT * 1.28 + 0.004
  const hz = 0.5

  const ox = lp[0] - (cx + 0.5)
  const oy = lp[1] - (cy + 0.5)
  const oz = lp[2] - (cz + 0.5)

  const qx = Math.max(-hw, Math.min(hw, ox))
  const qy = Math.max(-hh, Math.min(hh, oy))
  const qz = Math.max(-hz, Math.min(hz, oz))

  const dx = ox - qx
  const dy = oy - qy
  const dz = oz - qz
  const d2 = dx * dx + dy * dy + dz * dz
  if (d2 >= radius * radius) return false

  let nx = 0, ny = 0, nz = 0, push = 0
  if (d2 > 1e-10) {
    const d = Math.sqrt(d2)
    nx = dx / d; ny = dy / d; nz = dz / d
    push = radius - d
  } else {
    // Inside the solid beam box: eject along the shallowest face.
    const px = hw - Math.abs(ox)
    const py = hh - Math.abs(oy)
    const pz = hz - Math.abs(oz)
    if (px <= py && px <= pz) {
      nx = ox >= 0 ? 1 : -1; push = px + radius
    } else if (py <= pz) {
      ny = oy >= 0 ? 1 : -1; push = py + radius
    } else {
      nz = oz >= 0 ? 1 : -1; push = pz + radius
    }
  }

  // Convert local axis-space normal back to world voxel coordinates.
  if (axis === 0) {
    outPush[0] = nx * push; outPush[1] = ny * push; outPush[2] = nz * push
  } else if (axis === 1) {
    outPush[0] = nz * push; outPush[1] = nx * push; outPush[2] = ny * push
  } else {
    outPush[0] = ny * push; outPush[1] = nz * push; outPush[2] = nx * push
  }
  return true
}

/**
 * Analytical O(1) physical collision against the laminated Tesseract beams.
 * Pushes the ship smoothly out of any intersected beam and slides along the wall.
 */
export function resolveTesseractCollision(
  pos: T.Vector3,
  vel: T.Vector3,
  radiusWorld = TESSERACT_SHIP_RADIUS
): boolean {
  const vx = pos.x * TESSERACT_SCALE
  const vy = pos.y * TESSERACT_SCALE
  const vz = pos.z * TESSERACT_SCALE
  const r = radiusWorld * TESSERACT_SCALE
  const bx = Math.floor(vx)
  const by = Math.floor(vy)
  const bz = Math.floor(vz)
  const lp0: [number, number, number] = [vx, vy, vz]
  const lp1: [number, number, number] = [vy, vz, vx]
  const lp2: [number, number, number] = [vz, vx, vy]
  const push: [number, number, number] = [0, 0, 0]
  let collided = false

  for (let pass = 0; pass < 2; pass++) {
    let anyPass = false
    for (let dx = -1; dx <= 1; dx++) {
      const cx = bx + dx
      if (Math.abs(vx - (cx + 0.5)) > 0.5 + r) continue
      for (let dy = -1; dy <= 1; dy++) {
        const cy = by + dy
        if (Math.abs(vy - (cy + 0.5)) > 0.5 + r) continue
        for (let dz = -1; dz <= 1; dz++) {
          const cz = bz + dz
          if (Math.abs(vz - (cz + 0.5)) > 0.5 + r) continue
          if (isTesseractCarvedCell(cx, cy, cz)) continue

          if (resolveAxisBox(lp0, cx, cy, cz, 0, r, push)) {
            lp0[0] += push[0]; lp0[1] += push[1]; lp0[2] += push[2]
            lp1[0] = lp0[1]; lp1[1] = lp0[2]; lp1[2] = lp0[0]
            lp2[0] = lp0[2]; lp2[1] = lp0[0]; lp2[2] = lp0[1]
            applySlide(vel, push); collided = true; anyPass = true
          }
          if (resolveAxisBox(lp1, cy, cz, cx, 1, r, push)) {
            lp0[0] += push[0]; lp0[1] += push[1]; lp0[2] += push[2]
            lp1[0] = lp0[1]; lp1[1] = lp0[2]; lp1[2] = lp0[0]
            lp2[0] = lp0[2]; lp2[1] = lp0[0]; lp2[2] = lp0[1]
            applySlide(vel, push); collided = true; anyPass = true
          }
          if (resolveAxisBox(lp2, cz, cx, cy, 2, r, push)) {
            lp0[0] += push[0]; lp0[1] += push[1]; lp0[2] += push[2]
            lp1[0] = lp0[1]; lp1[1] = lp0[2]; lp1[2] = lp0[0]
            lp2[0] = lp0[2]; lp2[1] = lp0[0]; lp2[2] = lp0[1]
            applySlide(vel, push); collided = true; anyPass = true
          }
        }
      }
    }
    if (!anyPass) break
  }

  if (collided) {
    pos.set(lp0[0] / TESSERACT_SCALE, lp0[1] / TESSERACT_SCALE, lp0[2] / TESSERACT_SCALE)
  }
  return collided
}

function applySlide(vel: T.Vector3, push: [number, number, number]) {
  const len = Math.hypot(push[0], push[1], push[2])
  if (len < 1e-10) return
  const nx = push[0] / len, ny = push[1] / len, nz = push[2] / len
  const vn = vel.x * nx + vel.y * ny + vel.z * nz
  if (vn < 0) {
    // Gentle damped deflection so Kepler slides cleanly along giant walls.
    vel.x -= nx * vn * 1.12
    vel.y -= ny * vn * 1.12
    vel.z -= nz * vn * 1.12
  }
}

const _camZero = new V()

/** Keeps the Chase camera outside solid Tesseract walls when grazing a beam. */
export function clampTesseractCamera(eye: T.Vector3) {
  _camZero.set(0, 0, 0)
  resolveTesseractCollision(eye, _camZero, 1.35)
}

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
      uPortals: {
        value: PORTAL_VOXELS.map(p => new V(p[0], p[1], p[2]))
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
  const pulse = reduced ? 0 : Math.sin(time * 1.6 + (pos.x + pos.y + pos.z) * 0.014) * 0.12
  const wTint = Math.max(-1, Math.min(1, w))

  // Warm amber-champagne key bridging the black hole palette with soft dusty tones.
  sun.position.copy(_lightKey).multiplyScalar(28)
  sun.color.setRGB(1.0, 0.80 - wTint * 0.05, 0.58 + wTint * 0.09)
  sun.intensity = 2.15 + pulse

  // Subtle cool slate-steel rim from opposite vertical shafts.
  rim.position.copy(_lightRim).multiplyScalar(26)
  rim.color.setRGB(0.62, 0.72, 0.84)
  rim.intensity = 1.25 - pulse * 0.3

  // Warm smoked-bronze bounce from lower beams echoing the accretion disk glow.
  bounce.position.set(0.35, -1.0, 0.25).normalize().multiplyScalar(22)
  bounce.color.setRGB(0.62, 0.40, 0.24)
  bounce.intensity = 0.82

  ambient.color.setHex(0x888f96)
  ambient.groundColor.setHex(0x302016)
  ambient.intensity = 0.58
  scene.environmentIntensity = 0.44
}
