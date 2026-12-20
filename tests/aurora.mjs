import { registerHooks } from 'node:module'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import assert from 'node:assert/strict'

// Resolve Vite's `*.glsl?raw` imports so the real aurora module can run in Node.
registerHooks({
  load(url, context, nextLoad) {
    if (url.startsWith('file:') && url.includes('.glsl?raw')) {
      const u = new URL(url)
      u.search = ''
      const source = 'export default ' + JSON.stringify(readFileSync(fileURLToPath(u), 'utf8'))
      return { format: 'module', source, shortCircuit: true }
    }
    return nextLoad(url, context)
  }
})

const T = await import('three')
const A = await import('../src/aurora.ts')
const { Lens } = await import('../src/lens.ts')
const { bendGeometry } = await import('../src/projection.ts')

let checks = 0
const ok = (cond, msg) => { assert.ok(cond, msg); checks++ }

// --- Magnetic axis ---------------------------------------------------------
ok(Math.abs(A.SPIN_AXIS.length() - 1) < 1e-6, 'spin axis is unit length')
const expectedSpin = new T.Vector3(0.36, 0.88, 0.29).normalize()
ok(A.SPIN_AXIS.distanceTo(expectedSpin) < 1e-6, 'spin axis matches Cirrus bands')
ok(Math.abs(A.MAG_AXIS.length() - 1) < 1e-6, 'magnetic axis is unit length')
const tiltDeg = Math.acos(Math.min(1, A.SPIN_AXIS.dot(A.MAG_AXIS))) * 180 / Math.PI
ok(tiltDeg > 9 && tiltDeg < 14, `magnetic axis tilted ~11.5 deg (got ${tiltDeg.toFixed(2)})`)
ok(Math.abs(A.MAG_AXIS.dot(A.MAG_TANGENT)) < 1e-6, 'tangent is perpendicular to magnetic axis')
ok(Math.abs(A.MAG_AXIS.dot(A.MAG_BINORMAL)) < 1e-6 && Math.abs(A.MAG_TANGENT.dot(A.MAG_BINORMAL)) < 1e-6, 'basis is orthonormal')

// --- Dipole field line relation: sin(theta(r)) = sqrt(r) sin(theta0) -------
for (const theta0 of [0.3, 0.415, 0.55]) {
  ok(Math.abs(A.dipoleColatitude(1, theta0) - theta0) < 1e-12, 'foot colatitude at r = 1')
  let prev = 0
  for (const r of [1.01, 1.08, 1.2, 1.38, 1.5, 1.9]) {
    const th = A.dipoleColatitude(r, theta0)
    ok(Math.abs(Math.sin(th) - Math.sqrt(r) * Math.sin(theta0)) < 1e-12, 'dipole relation holds')
    ok(th > prev, 'colatitude moves equatorward with altitude')
    prev = th
  }
  ok(Math.abs(A.dipoleColatitude(1000, theta0) - Math.PI / 2) < 1e-9, 'clamped near the equator')
}

// --- Layer table -----------------------------------------------------------
ok(A.LAYERS.length === 12, '12 aurora layers')
ok(new Set(A.LAYERS.map(l => l.name)).size === 12, 'layer names are unique')
for (const pole of [1, -1]) {
  const set = A.LAYERS.filter(l => l.pole === pole)
  ok(set.length === 6, 'six layers per pole')
}
for (const kind of [0, 1, 2, 3]) ok(A.LAYERS.some(l => l.kind === kind), `kind ${kind} present`)
ok(A.LAYERS[0].kind === 0 && A.LAYERS[1].kind === 0 && A.LAYERS[0].pole === 1 && A.LAYERS[1].pole === -1, 'main curtains are the first LOD layers')
for (const l of A.LAYERS) {
  ok(l.rBase >= 1.005 && l.rTop >= l.rBase && l.rTop < A.AURORA_RADIUS, `${l.name}: radii inside shell`)
  ok(l.gain > 0 && l.segU >= 32 && l.segV >= 3, `${l.name}: sane parameters`)
  ok(Number.isFinite(l.theta) && l.theta > 0.15 && l.theta < 0.7, `${l.name}: oval sits inside the polar cap`)
}
// Nested shells never intersect: at any shared altitude, colatitudes stay ordered,
// and the polar cap stays between the surface and every curtain foot.
for (const pole of [1, -1]) {
  const curtains = A.LAYERS.filter(l => l.pole === pole && l.kind !== 3)
  const cap = A.LAYERS.find(l => l.pole === pole && l.kind === 3)
  for (const r of [1.075, 1.15, 1.21, 1.28, 1.33]) {
    const angles = curtains.filter(l => r >= l.rBase && r <= l.rTop).map(l => A.dipoleColatitude(r, l.theta)).sort((a, b) => a - b)
    for (let i = 1; i < angles.length; i++) ok(angles[i] - angles[i - 1] > 0.01, `pole ${pole} r=${r}: shells separated`)
  }
  const inner = Math.min(...curtains.map(l => l.theta))
  ok(cap.theta < A.dipoleColatitude(cap.rBase, inner) - 0.015, `pole ${pole}: cap sits inside the innermost curtain foot`)
  ok(cap.rBase > 1 && cap.rBase < 1.02, 'cap hovers just above the cloud tops')
}

// --- Geometry --------------------------------------------------------------
const geo = A.buildAuroraGeometry()
for (const name of ['position', 'uv', 'aOval', 'aShape', 'aLook']) ok(geo.getAttribute(name), `attribute ${name}`)
ok(geo.index && geo.index.count > 0, 'indexed geometry')
const counts = geo.userData.layerIndexCounts
ok(Array.isArray(counts) && counts.length === 12, 'one index range per layer')
for (let i = 1; i < counts.length; i++) ok(counts[i] > counts[i - 1], 'index ranges grow')
ok(counts[11] === geo.index.count, 'last range covers the whole index buffer')
ok(geo.boundingSphere.radius === A.AURORA_RADIUS, 'manual bounding sphere radius')
ok(geo.boundingSphere.center.length() === 0, 'bounding sphere is centred on the planet')

const pos = geo.getAttribute('position'), aOval = geo.getAttribute('aOval'), aShape = geo.getAttribute('aShape')
let maxR = 0, minR = Infinity, maxLen = 0
const poleDirs = [new T.Vector3().copy(A.MAG_AXIS), new T.Vector3().copy(A.MAG_AXIS).negate()]
const northHits = [0, 0]
const dir = new T.Vector3(), axis = new T.Vector3()
for (let i = 0; i < pos.count; i++) {
  dir.fromBufferAttribute(pos, i)
  const r = dir.length()
  maxR = Math.max(maxR, r); minR = Math.min(minR, r)
  const pole = aOval.getX(i), kind = aOval.getW(i), rBase = aShape.getX(i), rTop = aShape.getY(i)
  const n = dir.clone().normalize()
  for (let p = 0; p < 2; p++) {
    if (poleDirs[p].dot(n) > Math.cos(0.62)) northHits[p]++
  }
  // Curtain vertices follow the dipole field line of their foot colatitude.
  if (kind !== 3) {
    axis.copy(A.MAG_AXIS).multiplyScalar(pole)
    const theta = Math.acos(Math.max(-1, Math.min(1, n.dot(axis))))
    const theta0 = aOval.getY(i)
    const relative = r / Math.max(rBase, 1e-9) // shader adds a gentle wave of a few percent
    ok(Math.abs(Math.sin(theta) - Math.sqrt(r) * Math.sin(theta0)) < 0.14 * Math.sqrt(r) * Math.sin(theta0) + 0.02, 'vertex stays near its dipole shell')
  }
  if (kind === 3) ok(Math.abs(r - rBase) < 1e-6, 'cap vertex sits on its spherical cap')
  maxLen = Math.max(maxLen, r)
}
ok(minR > 1.008, 'nothing dips below the cloud tops')
ok(maxR < A.AURORA_RADIUS, 'geometry fits inside its bounding sphere')
ok(maxR > 1.42, 'curtains reach high above the atmosphere (1.038)')
ok(northHits[0] > 100 && northHits[1] > 100, 'aurora surrounds both magnetic poles')
// Triangle edges stay short: no long geometry spikes from stray vertices.
const idx = geo.index.array
let worstEdgeSq = 0
const va = new T.Vector3(), vb = new T.Vector3()
for (let t = 0; t < idx.length; t += 3) {
  for (let k = 0; k < 3; k++) {
    va.fromBufferAttribute(pos, idx[t + k]); vb.fromBufferAttribute(pos, idx[t + (k + 1) % 3])
    worstEdgeSq = Math.max(worstEdgeSq, va.distanceToSquared(vb))
  }
}
ok(Math.sqrt(worstEdgeSq) < 0.55, 'no stretched triangles')
// 12 layered ribbons (6 per pole) ~23.9k triangles at full detail, < 10% of the main scene.
ok(idx.length / 3 < 26000, `triangle budget stays small (${idx.length / 3})`)

// --- LOD thresholds --------------------------------------------------------
ok(A.LOD_STEPS.join(',') === '2.4,16,56', 'documented LOD thresholds')
ok(A.auroraLod(0) === 0 && A.auroraLod(2.39) === 0, 'sub-2.4px: skip effect')
ok(A.auroraLod(2.4) === 1 && A.auroraLod(15.9) === 1, 'small planet: minimal layers')
ok(A.auroraLod(16) === 2 && A.auroraLod(55.9) === 2, 'medium planet: trimmed fibres')
ok(A.auroraLod(56) === 3 && A.auroraLod(500) === 3, 'close view: full detail')
ok(A.LOD_LAYERS.join(',') === '0,4,8,12', 'layer LOD steps')
ok(A.LOD_DETAIL[0] === 0 && A.LOD_DETAIL[3] === 1 && A.LOD_DETAIL[1] < A.LOD_DETAIL[2], 'detail grows with LOD')

// --- Material and shared uniforms -----------------------------------------
const grain = new T.Texture()
const sun = { value: new T.Vector3(1, 0, 0) }
const time = { value: 0 }
const mesh = A.makeAurora(grain, sun, time)
const mat = mesh.material
ok(mat instanceof T.ShaderMaterial, 'ShaderMaterial')
ok(Object.keys(mat.uniforms).sort().join(',') === 'grain,uDetail,uMagAxis,uSunDir,uTangent,uTime', 'uniform set is minimal')
ok(mat.uniforms.grain.value === grain && mat.uniforms.uSunDir === sun && mat.uniforms.uTime === time, 'shared uniforms are referenced, not copied')
ok(mat.uniforms.uMagAxis.value === A.MAG_AXIS && mat.uniforms.uTangent.value === A.MAG_TANGENT, 'magnetic basis uniforms')
ok(mat.transparent === true && mat.depthWrite === false && mat.depthTest === true, 'additive transparent, depth tested')
ok(mat.blending === T.CustomBlending && mat.blendEquation === T.AddEquation, 'custom additive equation')
ok(mat.blendSrc === T.OneFactor && mat.blendDst === T.OneFactor, 'RGB One/One')
ok(mat.blendSrcAlpha === T.ZeroFactor && mat.blendDstAlpha === T.OneFactor, 'alpha zero source, preserve destination')
ok(mat.side === T.DoubleSide, 'double sided sheets')
ok(mesh.frustumCulled === true && mesh.renderOrder === 2, 'frustum culled with explicit render order')
ok(mesh.children.length === 0 && mesh.geometry === geo || mesh.geometry.index.count === geo.index.count, 'single geometry, no child objects')

// Shader wiring: every custom attribute is declared and every varying matches.
for (const attr of ['aOval', 'aShape', 'aLook']) {
  ok(mat.vertexShader.includes(`attribute vec4 ${attr};`), `vertex declares ${attr}`)
  ok(mesh.geometry.getAttribute(attr), `geometry provides ${attr}`)
}
ok(mat.vertexShader.includes('#include <project_vertex>'), 'uses standard project_vertex anchor')
ok(mat.vertexShader.includes('vec3 transformed'), 'sets transformed for bendGeometry')
for (const v of ['vUv', 'vOval', 'vShape', 'vLook', 'vFootW', 'vRadialW', 'vWorldPos']) {
  const decl = new RegExp(`varying\\s+\\w+\\s+${v}\\b`)
  ok(decl.test(mat.vertexShader), `vertex exports ${v}`)
  ok(decl.test(mat.fragmentShader), `fragment reads ${v}`)
}
for (const u of ['uniform float uTime;', 'uniform float uDetail;', 'uniform vec3 uSunDir;']) ok(mat.fragmentShader.includes(u), `fragment uniform ${u}`)
ok(mat.fragmentShader.includes('noise3'), 'fragment uses shared grain noise')
ok(mat.fragmentShader.includes('float dayFade'), 'day/night attenuation present')
ok(mat.fragmentShader.includes('void main() {'), 'main signature compatible with bendGeometry depth injection')
ok(/gl_FragColor\s*=\s*vec4\([^;]*,\s*0\.0\)/.test(mat.fragmentShader), 'alpha stays zero for additive premultiplied output')

// --- Screen-size LOD through onBeforeRender -------------------------------
const camera = new T.PerspectiveCamera(50, 16 / 9, 0.001, 4800)
const fakeRenderer = { getRenderTarget: () => ({ height: 1080 }), getDrawingBufferSize: v => v.set(1920, 1080) }
const testMesh = A.makeAurora(new T.Texture(), { value: new T.Vector3(1, 0, 0) }, { value: 0 })
testMesh.scale.setScalar(18)
const layerCounts = testMesh.geometry.userData.layerIndexCounts
const runLod = distance => {
  testMesh.position.set(0, 0, -distance)
  testMesh.updateMatrixWorld(true)
  testMesh.onBeforeRender(fakeRenderer, null, camera, testMesh.geometry, testMesh.material, null)
  return { count: testMesh.geometry.drawRange.count, detail: testMesh.material.uniforms.uDetail.value, px: A.AURORA_RADIUS * 18 / distance / Math.tan(25 * Math.PI / 180) * 540 }
}
const far = runLod(16000)
ok(far.px < 2.4 && far.count === 0 && far.detail === 0, 'far away: zero triangles drawn')
const small = runLod(4000)
ok(small.px >= 2.4 && small.px < 16 && small.count === layerCounts[3] && small.detail === A.LOD_DETAIL[1], 'small: first 4 layers')
const medium = runLod(1400)
ok(medium.px >= 16 && medium.px < 56 && medium.count === layerCounts[7] && medium.detail === A.LOD_DETAIL[2], 'medium: first 8 layers')
const close = runLod(300)
ok(close.px >= 56 && close.count === layerCounts[11] && close.detail === 1, 'close: all 12 layers')
const inside = runLod(5)
ok(inside.count === layerCounts[11] && inside.detail === 1, 'camera inside shell: full detail')
// Silent when off screen: Three's frustum test rejects the bounding sphere.
camera.position.set(0, 0, 0)
camera.updateMatrixWorld(true)
const frustum = new T.Frustum().setFromProjectionMatrix(new T.Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse))
testMesh.position.set(0, 0, -100); testMesh.updateMatrixWorld(true)
ok(frustum.intersectsObject(testMesh), 'visible in front of camera')
testMesh.position.set(0, 0, 200); testMesh.updateMatrixWorld(true)
ok(!frustum.intersectsObject(testMesh), 'culled behind camera')

// --- Geodesic lensing / depth integration ---------------------------------
const lens = new Lens()
lens.angle = 0.37
const group = new T.Group()
const lensMesh = A.makeAurora(new T.Texture(), { value: new T.Vector3(1, 0, 0) }, { value: 0 })
group.add(lensMesh)
const edge = bendGeometry(group, lens)
ok(edge.value === lens.angle, 'bendGeometry edge tracks lens angle')
const lm = lensMesh.material
ok(typeof lm.onBeforeCompile === 'function', 'bendGeometry hooks onBeforeCompile')
const shader = { uniforms: {}, vertexShader: lm.vertexShader, fragmentShader: lm.fragmentShader }
lm.onBeforeCompile(shader)
ok(shader.uniforms.geodesics?.value === lens.map, 'geodesic lookup table bound')
ok(shader.uniforms.edgeQ === edge && edge.value === lens.angle && shader.uniforms.geodesicScale, 'lensing uniforms bound')
ok(shader.vertexShader.includes('gl_Position=projectBody((modelMatrix*bodyPos).xyz);'), 'projection goes through projectBody')
ok(shader.vertexShader.includes('vec4 bodyPos=vec4(transformed,1.);'), 'transformed feeds projectBody')
ok(shader.fragmentShader.startsWith('varying float pathDepth;'), 'pathDepth varying injected')
ok(shader.fragmentShader.includes('void main(){gl_FragDepth=min(.99999,pathDepth*.25);'), 'fragment depth uses geodesic path')
ok(shader.fragmentShader.includes('gl_FragColor=vec4(col * intensity, 0.0);') || /gl_FragColor\s*=\s*vec4\(/.test(shader.fragmentShader), 'fragment body preserved after injection')
ok(lm.customProgramCacheKey() === 'finite-geodesic-v2', 'shares the project geodesic program key')

// --- Resource ownership ----------------------------------------------------
ok(typeof mesh.geometry.dispose === 'function' && typeof mat.dispose === 'function', 'geometry and material are disposable')
ok(mat.uniforms.grain.value === grain && !('map' in mat) && !('alphaMap' in mat), 'no private textures allocated')

console.log(`aurora: ${checks} checks passed`)
