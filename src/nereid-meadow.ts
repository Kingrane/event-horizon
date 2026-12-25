import * as T from 'three'
import type { Globe } from './globe.ts'

// Deterministic fast integer hash in [0, 1).
function hash2(x: number, y: number, s = 0) {
  let h = (Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263) + Math.imul(s | 0, 1442695041)) | 0
  h = Math.imul(h ^ (h >>> 13), 1274126177)
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296
}

// One compact clump of 4 curved, tapered meadow blades (12 triangles total).
function makeGrassGeometry() {
  const pos: number[] = []
  const uv: number[] = []
  const info: number[] = [] // x = blade phase [0..1], y = tip seedhead/flower flag [0..1]

  const blades = [
    { ox: -0.055, oz: -0.02, a: 0.3, h: 0.145, w: 0.028, lean: 0.072, flower: 0.0 },
    { ox: 0.048, oz: -0.032, a: 2.1, h: 0.122, w: 0.026, lean: 0.058, flower: 0.0 },
    { ox: 0.012, oz: 0.055, a: 4.1, h: 0.172, w: 0.024, lean: 0.076, flower: 1.0 },
  ]

  for (let i = 0; i < blades.length; i++) {
    const b = blades[i]
    const cx = Math.cos(b.a), sz = Math.sin(b.a)
    const rx = -sz, rz = cx // side vector across blade width
    const phase = i * 0.25

    const pushV = (x: number, y: number, z: number, u: number, v: number) => {
      pos.push(x, y, z)
      uv.push(u, v)
      info.push(phase, b.flower)
    }

    // Bottom edge (y = -0.012 so roots tuck into terrain slope)
    const x0l = b.ox - rx * b.w, z0l = b.oz - rz * b.w
    const x0r = b.ox + rx * b.w, z0r = b.oz + rz * b.w
    // Mid edge (curved outward)
    const mx = b.ox + cx * b.lean * 0.35, mz = b.oz + sz * b.lean * 0.35, my = b.h * 0.52
    const mw = b.w * 0.62
    const x1l = mx - rx * mw, z1l = mz - rz * mw
    const x1r = mx + rx * mw, z1r = mz + rz * mw
    // Tapered tip
    const tx = b.ox + cx * b.lean, tz = b.oz + sz * b.lean, ty = b.h

    // Lower quad (2 tris)
    pushV(x0l, -0.014, z0l, 0, 0)
    pushV(x0r, -0.014, z0r, 1, 0)
    pushV(x1l, my, z1l, 0, 0.55)

    pushV(x0r, -0.014, z0r, 1, 0)
    pushV(x1r, my, z1r, 1, 0.55)
    pushV(x1l, my, z1l, 0, 0.55)

    // Upper tapered tip (1 tri)
    pushV(x1l, my, z1l, 0, 0.55)
    pushV(x1r, my, z1r, 1, 0.55)
    pushV(tx, ty, tz, 0.5, 1)
  }

  const geo = new T.BufferGeometry()
  geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
  geo.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
  geo.setAttribute('aInfo', new T.Float32BufferAttribute(info, 2))
  geo.computeVertexNormals()
  return geo
}

// One sculpted soft bush/tree cluster (4 overlapping smooth domes = natural foliage silhouette).
function makeShrubGeometry() {
  const pos: number[] = []
  const nor: number[] = []
  const puffs = [
    { cx: 0, cy: 0.44, cz: 0, rx: 0.68, ry: 0.56, rz: 0.64 },
    { cx: -0.46, cy: 0.28, cz: 0.22, rx: 0.48, ry: 0.36, rz: 0.46 },
    { cx: 0.44, cy: 0.30, cz: -0.20, rx: 0.46, ry: 0.38, rz: 0.48 },
    { cx: 0.08, cy: 0.66, cz: 0.14, rx: 0.40, ry: 0.38, rz: 0.38 },
  ]
  const tmp = new T.IcosahedronGeometry(1, 1)
  const pAttr = tmp.getAttribute('position')
  const v = new T.Vector3()
  for (const puff of puffs) {
    for (let i = 0; i < pAttr.count; i++) {
      v.fromBufferAttribute(pAttr, i)
      // Organic slight canopy wobble + flattened underside so bushes nestle into hills
      const wob = 0.88 + 0.16 * Math.sin(v.x * 4.7 + puff.cx * 5.) * Math.cos(v.z * 5.1 - v.y * 3.2)
      const vy = v.y < 0 ? v.y * 0.38 : v.y
      const x = puff.cx + v.x * puff.rx * wob
      const y = puff.cy + vy * puff.ry * wob
      const z = puff.cz + v.z * puff.rz * wob
      pos.push(x, y, z)
      const nx = x * 0.65, ny = Math.max(0.22, y * 1.1), nz = z * 0.65
      const l = Math.hypot(nx, ny, nz) || 1
      nor.push(nx / l, ny / l, nz / l)
    }
  }
  tmp.dispose()
  const geo = new T.BufferGeometry()
  geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
  geo.setAttribute('normal', new T.Float32BufferAttribute(nor, 3))
  return geo
}

const MAX_GRASS = 6400
const MAX_SHRUBS = 520
const GRASS_CELL = 4.1 // metres between grass clumps near the ship
const GRASS_RADIUS = 205 // metres max visible grass radius
const SHRUB_CELL = 64 // metres between candidate shrub/tree sites
const SHRUB_RADIUS = 1520 // metres max visible shrub radius

export function makeNereidMeadow(shared: {
  lightDir: T.IUniform<T.Vector3>
  toLocal: T.IUniform<T.Matrix3>
  time: T.IUniform<number>
  cloudShade: T.IUniform<number>
  blend: T.IUniform<number>
}) {
  const group = new T.Group()
  group.visible = false

  // Grass material: wind sway, twilight cool bounce, backlit wildflower seedheads, distance fade.
  const grassMat = new T.ShaderMaterial({
    uniforms: {
      lightDir: shared.lightDir,
      toLocal: shared.toLocal,
      time: shared.time,
      cloudShade: shared.cloudShade,
      blend: shared.blend,
      uMotion: { value: 1 },
    },
    side: T.DoubleSide,
    transparent: true,
    depthWrite: true,
    vertexShader: `
      attribute vec2 aInfo;
      attribute vec3 aTint;
      varying float vH, vFlower, vDist, vSeed;
      varying vec3 vLocalRel, vTint;
      uniform mat3 toLocal;
      uniform float time, uMotion;
      void main() {
        vH = uv.y;
        vFlower = aInfo.y;
        vSeed = aInfo.x;
        vTint = aTint;
        vec3 instWorld = (modelMatrix * instanceMatrix * vec4(0., 0., 0., 1.)).xyz;
        vec3 instLocal = toLocal * instWorld;
        float d = length(instLocal.xz);
        vDist = d;
        // Shrink smoothly at edge of meadow ring so zero popping or circular border!
        float distFade = 1. - smoothstep(95., 205., d * 10.);
        vec3 p = position;
        p.y *= distFade;
        // Gentle flowing meadow wind wave anchored in clump space
        float gust = sin(time * 1.45 + instWorld.x * 0.42 + instWorld.z * 0.31 + vSeed * 6.2831);
        float sway = gust * (0.042 + 0.022 * sin(time * 0.72 + instWorld.z * 0.19)) * uMotion * vH * vH;
        p.x += sway;
        p.z += sway * 0.55;
        vec4 world = modelMatrix * instanceMatrix * vec4(p, 1.);
        vLocalRel = toLocal * world.xyz;
        gl_Position = projectionMatrix * viewMatrix * world;
      }
    `,
    fragmentShader: `
      varying float vH, vFlower, vDist, vSeed;
      varying vec3 vLocalRel, vTint;
      uniform vec3 lightDir;
      uniform float cloudShade, blend;
      void main() {
        float dM = vDist * 10.;
        if (dM > 205.) discard;
        float day = smoothstep(-.16, .20, lightDir.y);
        float dusk = exp(-abs(lightDir.y + .01) * 11.);
        float elev = max(0., lightDir.y);
        // Root AO matching terrain meadow albedo -> calm olive-moss blade -> subtle pale tip
        vec3 rootCol = vec3(.024, .044, .020);
        vec3 midCol = mix(vec3(.044, .076, .030), vec3(.072, .098, .038), vTint.x);
        vec3 tipCol = mix(vec3(.078, .106, .042), vec3(.112, .118, .052), vTint.y);
        vec3 col = mix(rootCol, midCol, smoothstep(0., .55, vH));
        col = mix(col, tipCol, smoothstep(.45, 1., vH));
        // Subtle wildflower / dry pale seedhead tips catching twilight light (like reference)
        float flowerMask = step(.5, vFlower) * step(.62, vTint.z) * smoothstep(.58, .98, vH);
        vec3 flowerCol = mix(vec3(.32, .27, .34), vec3(.42, .35, .32), vTint.x);
        col = mix(col, flowerCol, flowerMask * .68);
        // Lighting matches basin.ts meadow ambient + warm dusk rim + backlit translucency
        vec3 viewDir = normalize(-vLocalRel + vec3(0., 0.001, 0.));
        float back = pow(max(0., dot(viewDir, -lightDir)), 3.) * vH;
        vec3 skyAmb = mix(vec3(.062, .076, .138), vec3(.125, .155, .215), day) + vec3(.095, .058, .072) * dusk;
        vec3 sunCol = mix(vec3(1.18, .60, .40), vec3(2.05, 1.80, 1.42), smoothstep(.02, .30, elev));
        float lit = (.46 + .54 * vH) * (.45 + .55 * clamp(elev * 3.5 + .25, 0., 1.)) * cloudShade;
        col *= skyAmb + sunCol * (lit * .62 + back * (.72 + .52 * dusk));
        // Match exact Nereid aerial haze
        vec3 hCol = mix(mix(vec3(.055, .048, .115), vec3(.28, .15, .22), dusk), vec3(.20, .38, .58), smoothstep(.08, .34, lightDir.y));
        float haze = 1. - exp(-dM * .000185);
        col = mix(col, hCol, haze * .78);
        float alpha = blend * (1. - smoothstep(115., 205., dM));
        gl_FragColor = vec4(col, alpha);
      }
    `,
  })

  // Shrub / distant hillside tree cluster material: soft wrapped foliage shading.
  const shrubMat = new T.ShaderMaterial({
    uniforms: {
      lightDir: shared.lightDir,
      toLocal: shared.toLocal,
      cloudShade: shared.cloudShade,
      blend: shared.blend,
    },
    vertexShader: `
      uniform mat3 toLocal;
      varying vec3 vN, vLocalRel;
      varying float vH;
      void main() {
        vN = normalize(toLocal * mat3(modelMatrix) * mat3(instanceMatrix) * normal);
        vH = clamp(position.y, 0., 1.);
        vec4 world = modelMatrix * instanceMatrix * vec4(position, 1.);
        vLocalRel = toLocal * world.xyz;
        gl_Position = projectionMatrix * viewMatrix * world;
      }
    `,
    fragmentShader: `
      varying vec3 vN, vLocalRel;
      varying float vH;
      uniform vec3 lightDir;
      uniform float cloudShade, blend;
      void main() {
        float day = smoothstep(-.16, .20, lightDir.y);
        float dusk = exp(-abs(lightDir.y + .01) * 11.);
        float dM = length(vLocalRel.xz) * 10.;
        vec3 deep = vec3(.012, .026, .016);
        vec3 crown = vec3(.036, .062, .028);
        vec3 base = mix(deep, crown, smoothstep(.05, .85, vH));
        float wrap = clamp((dot(vN, lightDir) + .32) / 1.32, 0., 1.);
        vec3 amb = mix(vec3(.032, .042, .082), vec3(.105, .145, .205), day);
        vec3 sun = mix(vec3(.95, .42, .26), vec3(1.85, 1.65, 1.28), smoothstep(.02, .30, max(0., lightDir.y)));
        vec3 col = base * (amb * (1.2 + .5 * dusk) + sun * wrap * cloudShade * (.48 + .52 * vH));
        vec3 hCol = mix(mix(vec3(.055, .048, .115), vec3(.28, .15, .22), dusk), vec3(.20, .38, .58), smoothstep(.08, .34, lightDir.y));
        float haze = 1. - exp(-dM * .000185);
        col = mix(col, hCol, haze * .78);
        gl_FragColor = vec4(col, blend);
      }
    `,
  })

  const grassGeo = makeGrassGeometry()
  const grassTint = new Float32Array(MAX_GRASS * 3)
  grassGeo.setAttribute('aTint', new T.InstancedBufferAttribute(grassTint, 3))
  const grassMesh = new T.InstancedMesh(grassGeo, grassMat, MAX_GRASS)
  grassMesh.count = 0
  grassMesh.frustumCulled = false
  grassMesh.renderOrder = -4

  const shrubGeo = makeShrubGeometry()
  const shrubMesh = new T.InstancedMesh(shrubGeo, shrubMat, MAX_SHRUBS)
  shrubMesh.count = 0
  shrubMesh.frustumCulled = false
  shrubMesh.renderOrder = -4

  group.add(grassMesh, shrubMesh)

  const pose = new T.Object3D()
  const anchorOrigin = new T.Vector3()
  const hasAnchor = { value: false }
  const lastShip = new T.Vector3(1e9, 0, 1e9)
  let lastTileCount = 0

  function rebuild(globe: Globe, ground: (east: number, north: number) => number) {
    const R = globe.grid.r * 10 // metres
    const shipDir = globe.up
    anchorOrigin.copy(shipDir).multiplyScalar(globe.grid.r)
    group.quaternion.copy(globe.frame)
    lastShip.copy(shipDir)

    const pTmp = new T.Vector3()
    const placeOnSphere = (eastM: number, northM: number, hM: number) => {
      // Exact spherical drop matching patchData() to sub-cm precision
      pTmp.set(eastM, R, -northM).normalize().multiplyScalar(R + hM)
      pose.position.set(pTmp.x * 0.1, (pTmp.y - R) * 0.1, pTmp.z * 0.1)
    }

    // 1. Instanced meadow grass + wildflowers on quantized lattice around ship
    let gCount = 0
    const radCells = Math.ceil(GRASS_RADIUS / GRASS_CELL)
    // Add subtle concentric sampling so near ship stays lush within MAX_GRASS
    for (let iz = -radCells; iz <= radCells && gCount < MAX_GRASS; iz++) {
      for (let ix = -radCells; ix <= radCells && gCount < MAX_GRASS; ix++) {
        const jx = (hash2(ix, iz, 11) - 0.5) * GRASS_CELL * 0.92
        const jz = (hash2(ix, iz, 29) - 0.5) * GRASS_CELL * 0.92
        const eM = ix * GRASS_CELL + jx
        const nM = iz * GRASS_CELL + jz
        const dist = Math.hypot(eM, nM)
        if (dist > GRASS_RADIUS) continue
        // Organic patchiness feathers the outer meadow naturally instead of forming a hard circle
        const organic = 0.55 + 0.45 * Math.sin(eM * 0.032 + nM * 0.025) * Math.cos(nM * 0.041 - eM * 0.028)
        const keepProb = dist < 52 ? 1.0 : dist < 105 ? 0.62 * organic : 0.34 * organic
        if (hash2(ix, iz, 47) > keepProb) continue
        const hM = ground(eM, nM)
        // Only place grass on green land above beach sand (y > 4.5 m) and below alpine rock (y < 180 m)
        if (hM < 4.5 || hM > 180) continue
        // Cheap slope filter via 2 tiny height taps (avoid steep vertical cliffs)
        const hx = ground(eM + 4, nM) - hM
        const hz = ground(eM, nM + 4) - hM
        if (hx * hx + hz * hz > 3.6 * 3.6) continue

        placeOnSphere(eM, nM, hM)
        const rScale = 0.72 + hash2(ix, iz, 71) * 0.85
        const farBoost = dist < 62 ? 1.0 : 1.0 + (dist - 62) * 0.0085
        pose.rotation.set(0, hash2(ix, iz, 83) * Math.PI * 2, 0)
        pose.scale.set(rScale * farBoost, rScale * (0.85 + hash2(ix, iz, 97) * 0.65), rScale * farBoost)
        pose.updateMatrix()
        grassMesh.setMatrixAt(gCount, pose.matrix)
        grassTint[gCount * 3] = hash2(ix, iz, 131)
        grassTint[gCount * 3 + 1] = hash2(ix, iz, 157)
        grassTint[gCount * 3 + 2] = hash2(ix, iz, 193)
        gCount++
      }
    }
    grassMesh.count = gCount
    grassMesh.instanceMatrix.needsUpdate = true
    ;(grassGeo.getAttribute('aTint') as T.InstancedBufferAttribute).needsUpdate = true

    // 2. Distant rolling-hill shrub & low tree clusters for natural skyline silhouettes
    let sCount = 0
    const sRad = Math.ceil(SHRUB_RADIUS / SHRUB_CELL)
    for (let iz = -sRad; iz <= sRad && sCount < MAX_SHRUBS; iz++) {
      for (let ix = -sRad; ix <= sRad && sCount < MAX_SHRUBS; ix++) {
        const eM = ix * SHRUB_CELL + (hash2(ix, iz, 211) - 0.5) * SHRUB_CELL * 0.88
        const nM = iz * SHRUB_CELL + (hash2(ix, iz, 233) - 0.5) * SHRUB_CELL * 0.88
        const dist = Math.hypot(eM, nM)
        if (dist < 78 || dist > SHRUB_RADIUS) continue
        // Natural grove clustering using smooth trig-wave patchiness
        const grove = 0.5 + 0.5 * Math.sin(eM * 0.0052 + nM * 0.0038) * Math.cos(nM * 0.0061 - eM * 0.0029)
        if (hash2(ix, iz, 257) > grove * 0.52) continue
        const hM = ground(eM, nM)
        if (hM < 6.5 || hM > 175) continue
        const hx = ground(eM + 10, nM) - hM
        const hz = ground(eM, nM + 10) - hM
        if (hx * hx + hz * hz > 5.5 * 5.5) continue

        placeOnSphere(eM, nM, hM)
        const s = 0.85 + hash2(ix, iz, 281) * 1.45
        pose.rotation.set(0, hash2(ix, iz, 307) * Math.PI * 2, 0)
        pose.scale.set(s * (0.95 + hash2(ix, iz, 313) * 0.55), s * (0.68 + hash2(ix, iz, 331) * 0.72), s)
        pose.updateMatrix()
        shrubMesh.setMatrixAt(sCount, pose.matrix)
        sCount++
      }
    }
    shrubMesh.count = sCount
    shrubMesh.instanceMatrix.needsUpdate = true
    hasAnchor.value = true
  }

  function update(
    visible: boolean,
    activeKind: number,
    heightM: number,
    tileCount: number,
    globe: Globe,
    origin: T.Vector3,
    ground: (east: number, north: number) => number,
  ) {
    const show = visible && activeKind === 3 && tileCount > 0 && heightM < 920
    group.visible = show
    if (!show) return

    grassMesh.visible = heightM < 320
    // Rebuild only when moving > ~16 m on sphere OR when new terrain tiles stream in
    const moved = lastShip.distanceTo(globe.up) * globe.grid.r * 10
    if (!hasAnchor.value || moved > 16 || (tileCount !== lastTileCount && lastTileCount < 5)) {
      lastTileCount = tileCount
      rebuild(globe, ground)
    }
    group.position.subVectors(anchorOrigin, origin)
  }

  function clear() {
    hasAnchor.value = false
    lastTileCount = 0
    grassMesh.count = 0
    shrubMesh.count = 0
    group.visible = false
  }

  function dispose() {
    grassGeo.dispose()
    grassMat.dispose()
    grassMesh.dispose()
    shrubGeo.dispose()
    shrubMat.dispose()
    shrubMesh.dispose()
  }

  return { group, update, clear, dispose }
}
