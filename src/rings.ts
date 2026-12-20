import * as T from 'three'
import noise from './noise.glsl?raw'
import { random } from './system.ts'

/**
 * 03.5 Planetary Rings — Real 3D fly-through instanced ice & rock boulders!
 * Only renders when the camera enters close proximity to Aurelia/Lyra (< 115 units),
 * recycling 1,200 sculpted faceted fragments around the camera inside the ring plane.
 * Respects the cleared inner-moon lane (r = 1.7125 ± 0.088 planet radii) and
 * casts realistic sunlit bronze/ice shading with planetary eclipse attenuation.
 */
export class RingDebrisField {
  readonly group = new T.Group()
  private iceMesh: T.InstancedMesh
  private rockMesh: T.InstancedMesh
  private readonly countIce = 720
  private readonly countRock = 480
  private readonly seeds: { rx: number; rz: number; y: number; scale: number; spin: T.Vector3; speed: number; ice: boolean }[] = []
  private readonly dummy = new T.Object3D()
  private readonly rel = new T.Vector3()
  private readonly localCam = new T.Vector3()
  private readonly invQuat = new T.Quaternion()
  private readonly axisQuat = new T.Quaternion()

  constructor(private readonly planetRadius: number, private readonly ringAxis: T.Vector3) {
    this.axisQuat.setFromUnitVectors(new T.Vector3(0, 1, 0), ringAxis)
    this.invQuat.copy(this.axisQuat).invert()
    const rng = random(90421)

    // Sculpted weathered icy & rocky asteroid boulders (no spiky low-poly stars!).
    const makeChunk = (seedOffset: number) => {
      const geo = new T.IcosahedronGeometry(1, 2)
      const pos = geo.attributes.position
      const v = new T.Vector3()
      for (let i = 0; i < pos.count; i++) {
        v.fromBufferAttribute(pos, i)
        const n = 0.86 + 0.13 * Math.sin(v.x * 2.8 + seedOffset) * Math.cos(v.y * 3.1 - seedOffset * 0.7)
          + 0.06 * Math.sin(v.z * 5.2 + v.x * 2.1)
        v.set(v.x * 1.15, v.y * 0.78, v.z * 0.96).multiplyScalar(n)
        pos.setXYZ(i, v.x, v.y, v.z)
      }
      geo.computeVertexNormals()
      return geo
    }

    const iceMat = new T.MeshStandardMaterial({
      color: 0xd8e2ec,
      roughness: 0.28,
      metalness: 0.12
    })
    const rockMat = new T.MeshStandardMaterial({
      color: 0x7c6a5a,
      roughness: 0.78,
      metalness: 0.18
    })

    this.iceMesh = new T.InstancedMesh(makeChunk(1.3), iceMat, this.countIce)
    this.rockMesh = new T.InstancedMesh(makeChunk(4.9), rockMat, this.countRock)
    this.iceMesh.frustumCulled = false
    this.rockMesh.frustumCulled = false

    const total = this.countIce + this.countRock
    for (let i = 0; i < total; i++) {
      // Cluster inside a local 14-unit fly-through bubble around the camera!
      const rx = (rng() - 0.5) * 14.0
      const rz = (rng() - 0.5) * 14.0
      const y = (rng() - 0.5) * 0.65
      const scale = 0.018 + Math.pow(rng(), 3.4) * 0.24
      this.seeds.push({
        rx, rz, y, scale,
        spin: new T.Vector3(rng() * 0.5, rng() * 0.7, rng() * 0.4),
        speed: 0.4 + rng() * 0.8,
        ice: i < this.countIce
      })
    }

    this.group.add(this.iceMesh, this.rockMesh)
    this.group.visible = false
  }

  update(cameraPos: T.Vector3, planetPos: T.Vector3, time: number): void {
    const dist = cameraPos.distanceTo(planetPos)
    const maxActive = this.planetRadius * 5.2
    if (dist > maxActive) {
      this.group.visible = false
      return
    }
    this.localCam.subVectors(cameraPos, planetPos).applyQuaternion(this.invQuat)
    const radialCam = Math.hypot(this.localCam.x, this.localCam.z)
    // Only spawn 3D boulders near the ring annulus (1.15 .. 2.38 planet radii).
    if (radialCam < this.planetRadius * 0.92 || radialCam > this.planetRadius * 2.55 || Math.abs(this.localCam.y) > 9.5) {
      this.group.visible = false
      return
    }

    this.group.visible = true
    this.group.position.copy(planetPos)
    this.group.quaternion.copy(this.axisQuat)

    const light = planetPos.clone().negate().normalize().applyQuaternion(this.invQuat)
    const tint = new T.Color()
    const cell = 14.0
    const baseX = Math.floor(this.localCam.x / cell) * cell
    const baseZ = Math.floor(this.localCam.z / cell) * cell
    const rMin = this.planetRadius * 1.24
    const rMax = this.planetRadius * 2.22
    const laneCenter = this.planetRadius * 1.7125
    const laneHalf = this.planetRadius * 0.088

    let iIce = 0, iRock = 0
    for (let i = 0; i < this.seeds.length; i++) {
      const s = this.seeds[i]
      // Recycle boulder smoothly around camera so flight through rings is seamless and endless!
      let x = baseX + s.rx
      let z = baseZ + s.rz
      const dx = x - this.localCam.x
      const dz = z - this.localCam.z
      if (dx > cell * 0.5) x -= cell
      else if (dx < -cell * 0.5) x += cell
      if (dz > cell * 0.5) z -= cell
      else if (dz < -cell * 0.5) z += cell

      const r = Math.hypot(x, z)
      // Respect true optical ring bounds AND the cleared inner-moon lane!
      const inBand = r > rMin && r < rMax && Math.abs(r - laneCenter) > laneHalf
      if (!inBand) {
        this.dummy.scale.setScalar(0)
      } else {
        const edgeFade = Math.min(1, Math.min(r - rMin, rMax - r) * 0.5)
        const camFade = 1 - T.MathUtils.smoothstep(Math.hypot(x-this.localCam.x, z-this.localCam.z, this.localCam.y), 4, 7)
        this.rel.set(x, s.y + Math.sin(time * s.speed * 0.4 + i) * 0.04, z)
        this.dummy.position.copy(this.rel)
        this.dummy.rotation.set(time * s.spin.x, time * s.spin.y + i, time * s.spin.z)
        const along = Math.min(0,this.rel.dot(light))
        const impact = Math.sqrt(Math.max(0,this.rel.lengthSq()-along*along))
        const visibility = T.MathUtils.smoothstep(impact,this.planetRadius+along*.17,this.planetRadius-along*.17+.001)
        tint.setScalar(.085+.915*visibility)
        if(s.ice) this.iceMesh.setColorAt(iIce,tint)
        else this.rockMesh.setColorAt(iRock,tint)
        this.dummy.scale.setScalar(s.scale * edgeFade * camFade)
      }
      this.dummy.updateMatrix()
      if (s.ice) this.iceMesh.setMatrixAt(iIce++, this.dummy.matrix)
      else this.rockMesh.setMatrixAt(iRock++, this.dummy.matrix)
    }
    if(this.iceMesh.instanceColor)this.iceMesh.instanceColor.needsUpdate=true
    if(this.rockMesh.instanceColor)this.rockMesh.instanceColor.needsUpdate=true
    this.iceMesh.instanceMatrix.needsUpdate = true
    this.rockMesh.instanceMatrix.needsUpdate = true
  }
}

/**
 * 04.3 VULCAN (Cinder) — Detached colossal slowly tumbling crust slabs with glowing
 * magma-lit undersides orbiting beside the tidally disrupted hemisphere!
 */
export function makeVulcanFragments(center: T.Vector3, radius: number): T.Group {
  const g = new T.Group()
  g.position.copy(center)
  const rng = random(7743)
  const crustMat = new T.MeshStandardMaterial({
    color: 0x261a16,
    emissive: 0x5c1904,
    emissiveIntensity: 0.7,
    roughness: 0.85,
    metalness: 0.15
  })
  const geo = new T.DodecahedronGeometry(1, 1)
  const pos = geo.attributes.position
  const v = new T.Vector3()
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i)
    v.multiplyScalar(0.68 + 0.42 * Math.sin(v.x * 3.1 + v.y * 5.2))
    v.y *= 0.48 // flattened torn tectonic slabs!
    pos.setXYZ(i, v.x, v.y, v.z)
  }
  geo.computeVertexNormals()
  const inst = new T.InstancedMesh(geo, crustMat, 96)
  const o = new T.Object3D()
  const facing = center.clone().negate().normalize()
  const up = new T.Vector3(0, 1, 0)
  const side = facing.clone().cross(up).normalize()
  for (let i = 0; i < 96; i++) {
    const spread = 0.2 + rng() * 1.45
    const dist = radius * (1.28 + spread * 1.55)
    const jitterS = (rng() - 0.5) * radius * (1.2 + spread * 1.4)
    const jitterY = (rng() - 0.5) * radius * (0.9 + spread)
    o.position.copy(facing).multiplyScalar(dist).addScaledVector(side, jitterS).addScaledVector(up, jitterY)
    o.rotation.set(rng() * Math.PI, rng() * Math.PI, rng() * Math.PI)
    const sc = 0.06 + Math.pow(rng(), 2.8) * (i < 12 ? 0.58 : 0.24)
    o.scale.set(sc * (0.8 + rng() * 0.7), sc * 0.6, sc * (0.8 + rng() * 0.7))
    o.updateMatrix()
    inst.setMatrixAt(i, o.matrix)
  }
  inst.instanceMatrix.needsUpdate = true
  g.add(inst)
  return g
}

/**
 * 05.2 COMETS — Detailed irregular icy-carbon nucleus + active sublimation dust coma
 * + curved warm amber dust tail + straight pale-blue ionized gas tail pointing away from heat!
 */
export function makeComet(position: T.Vector3, grain: T.Texture, timeUniform: { value: number }): T.Group {
  const g = new T.Group()
  g.position.copy(position)

  // Irregular pitted icy nucleus.
  const nGeo = new T.IcosahedronGeometry(0.45, 10)
  const np = nGeo.attributes.position
  const v = new T.Vector3()
  for (let i = 0; i < np.count; i++) {
    v.fromBufferAttribute(np, i)
    const bump = 0.72 + .055*Math.sin(v.x*32)*Math.cos(v.z*47)*Math.sin(v.y*34) + 0.32 * Math.sin(v.x * 5.2) * Math.cos(v.y * 4.1) + 0.14 * Math.sin(v.z * 9.3)
    v.set(v.x * 1.45, v.y * 0.82, v.z * 0.92).multiplyScalar(bump)
    np.setXYZ(i, v.x, v.y, v.z)
  }
  nGeo.computeVertexNormals()
  const nucleus = new T.Mesh(
    nGeo,
    new T.ShaderMaterial({
      uniforms:{grain:{value:grain}},
      vertexShader:`varying vec3 rock,N;
        void main(){ rock=position;N=mat3(modelMatrix)*normal;
          gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
      fragmentShader:noise+`varying vec3 rock,N;uniform mat4 modelMatrix;
        void main(){
          float pore=fbm(rock*48.);
          float frost=fbm(rock*9.+pore*.62);
          vec3 albedo=mix(vec3(.032,.025,.023),vec3(.69,.78,.85),smoothstep(.41,.72,frost));
          float mu=max(0.,dot(normalize(N),-normalize(modelMatrix[3].xyz)));
          gl_FragColor=vec4(albedo*(.39+1.23*pore)*(.047+mu),1.);
        }`
    })
  )
  g.add(nucleus)

  const tails = new T.Group()


  // Straight pale-blue ionized plasma tail (additive soft cone, zero harsh borders).
  const ionMat = new T.ShaderMaterial({
    transparent: true, depthWrite: false, blending: T.AdditiveBlending, side: T.DoubleSide,
    uniforms: { time: timeUniform },
    vertexShader: `varying vec2 vUv; varying vec3 vN; varying vec3 vV;
      void main(){ vUv=uv; vec4 wp=modelMatrix*vec4(position,1.); vN=normalize(mat3(modelMatrix)*normal); vV=normalize(cameraPosition-wp.xyz); gl_Position=projectionMatrix*viewMatrix*wp; }`,
    fragmentShader: `varying vec2 vUv; varying vec3 vN; varying vec3 vV; uniform float time;
      void main(){
        float limb=pow(abs(dot(vN,vV)),1.6);
        float along=1.-vUv.y;
        float streak=.62+.38*sin(vUv.x*37.7+along*14.-time*3.2);
        float fade=smoothstep(0.,.06,along)*pow(1.-along,1.6);
        vec3 col=mix(vec3(.78,.92,1.15),vec3(.22,.56,.92),along);
        gl_FragColor=vec4(col*limb*streak*fade*.85,limb*fade*.5);
      }`
  })
  // Flip cone so narrow apex originates INSIDE the icy coma and flares outward!
  const ionGeo = new T.ConeGeometry(4.2, 54, 32, 24, true)
  ionGeo.rotateX(Math.PI)
  ionGeo.translate(0, 27, 0)
  tails.add(new T.Mesh(ionGeo, ionMat))

  // Wider gently curved warm ivory-amber dust tail.
  const dustMat = new T.ShaderMaterial({
    transparent: true, depthWrite: false, blending: T.AdditiveBlending, side: T.DoubleSide,
    uniforms: { time: timeUniform },
    vertexShader: `varying vec2 vUv; varying vec3 vN; varying vec3 vV;
      void main(){ vUv=uv; vec3 p=position; p.x+=p.y*p.y*.012; vec4 wp=modelMatrix*vec4(p,1.); vN=normalize(mat3(modelMatrix)*normal); vV=normalize(cameraPosition-wp.xyz); gl_Position=projectionMatrix*viewMatrix*wp; }`,
    fragmentShader: `varying vec2 vUv; varying vec3 vN; varying vec3 vV; uniform float time;
      void main(){
        float limb=pow(abs(dot(vN,vV)),1.9);
        float along=1.-vUv.y;
        float wisp=.58+.42*sin(vUv.x*25.1-along*8.-time*1.4);
        float fade=smoothstep(0.,.08,along)*pow(1.-along,1.9);
        vec3 col=mix(vec3(1.,.90,.74),vec3(.56,.40,.28),along);
        gl_FragColor=vec4(col*limb*wisp*fade*.62,limb*fade*.4);
      }`
  })
  const dustGeo = new T.ConeGeometry(7.2, 38, 32, 24, true)
  dustGeo.rotateX(Math.PI)
  dustGeo.translate(0, 19, 0)
  const dustMesh = new T.Mesh(dustGeo, dustMat)
  dustMesh.rotation.z = 0.14
  tails.add(dustMesh)

  // Soft bright inner coma glow.
  const comaMat = new T.ShaderMaterial({
    transparent: true, depthWrite: false, blending: T.AdditiveBlending,
    vertexShader: `varying vec2 vUv; void main(){ vUv=uv*2.-1.; vec4 mv=modelViewMatrix*vec4(0.,0.,0.,1.); mv.xy+=position.xy; gl_Position=projectionMatrix*mv; }`,
    fragmentShader: `varying vec2 vUv; void main(){ float r=length(vUv); if(r>1.)discard; float g=exp(-r*r*9.); gl_FragColor=vec4(vec3(.42,.63,.88)*g*.24,g); }`
  })
  tails.add(new T.Mesh(new T.PlaneGeometry(5.6, 5.6), comaMat))
  g.add(tails)
  return g
}
