import * as T from 'three'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'
import type {BeaconDefense} from './defense.ts'

// Cross-sections of a hooked blade, from the buried root to the spear tip.
// Each row gives radius, rise, sweep, half thickness and chord.
function blade(rows:number[][],angle:number){
  const pos:number[]=[],tri:number[]=[]
  for(const [x,y,z,h,w] of rows){
    const base=pos.length/3
    for(const [dy,dz] of [[0,1],[.75,.52],[1,-.28],[.4,-1],[-.65,-.91],[-1,-.2],[-.58,.53]]){
      pos.push(x,y+h*dy,z+w*dz)
    }
    for(let i=0;base&&i<7;i++){
      const a=base+i,b=base+(i+1)%7
      tri.push(a-7,b-7,a,b-7,b,a)
    }
  }
  const geo=new T.BufferGeometry()
  geo.setAttribute('position',new T.Float32BufferAttribute(pos,3))
  geo.setIndex(tri)
  const flat=geo.toNonIndexed().rotateZ(angle)
  flat.computeVertexNormals()
  return flat
}

function hunter(id:number){
  const root=new T.Group()
  const armor:T.BufferGeometry[]=[],gold:T.BufferGeometry[]=[],lines:T.BufferGeometry[]=[]
  const crown=id===2,blades=crown?5:id===0?2:3
  const iris=new T.MeshBasicMaterial({color:new T.Color(4,.13,.025)})
  const shell=new T.MeshStandardMaterial({color:0x51637a,metalness:.42,roughness:.29,side:T.DoubleSide})
  const trim=new T.MeshStandardMaterial({color:0xcb8753,metalness:.36,roughness:.4,side:T.DoubleSide})
  const core=new T.Mesh(new T.IcosahedronGeometry(.088,2),iris)
  core.position.z=.408
  core.scale.y=.42
  root.add(core)
  const socket=new T.SphereGeometry(.21,24,16).scale(1,.92,.72).translate(0,0,.24)
  armor.push(socket.toNonIndexed())
  gold.push(new T.TorusGeometry(.142,.017,6,32).toNonIndexed().translate(0,0,.356))
  // Segmented intake shutters around the central lens.
  for(let i=0;i<14;i++){
    const a=2*Math.PI*i/14
    armor.push(new T.BoxGeometry(.128,.051,.041).toNonIndexed()
      .rotateY(.31).rotateZ(.33).translate(.193,0,.37).rotateZ(a))
    if(i%2===0)lines.push(new T.BoxGeometry(.052,.012,.014).toNonIndexed()
      .translate(.203,0,.402).rotateZ(a))
  }
  for(let i=0;i<blades;i++){
    const a=2*Math.PI*i/blades
    const y=crown?.38:id===1?-.22:.28
    const tip=crown?.18:id===1?-.48:.86
    armor.push(blade([[.19,0,-.06,.107,.39],[.37,-.14,-.26,.072,.46],
      [.59,-.34,-.53,.036,.31],[.73,-.49,-.91,.006,.02]],a))
    if(crown){
      gold.push(new T.TorusGeometry(.73,.022,6,21,.74).toNonIndexed()
        .translate(0,0,-.12).rotateZ(a+.14))
    }
    armor.push(blade([[.07,0,0,.17,.34],[.32,.03,-.05,.14,.46],[.54,y*.38,-.2,.09,.38],
      [.86,y*.84,tip*.44,.054,.25],[1,y,tip,.008,.01]],a))
    // Paired scissor prongs ahead of the intake, with copper ridges inset
    // between segments. The three silhouettes use different radial symmetry.
    armor.push(blade([[.16,0,.15,.09,.26],[.36,-.09,.24,.055,.25],[.5,-.19,.69,.005,.01]],a))
    gold.push(blade([[.2,0,.38,.05,.035],[.33,.03,.43,.048,.045],
      [.54,y*.38,.195,.026,.043],[.83,y*.83,tip*.4+.24,.009,.01]],a))
    const path=new T.CatmullRomCurve3([new T.Vector3(.26,0,.446),new T.Vector3(.34,.03,.483),
      new T.Vector3(.54,y*.38,.25),new T.Vector3(.82,y*.81,tip*.4+.29)])
    lines.push(new T.TubeGeometry(path,15,.013,5,false).toNonIndexed().rotateZ(a))
    for(let j=0;j<5;j++){
      const fin=new T.BoxGeometry(.034,.12,.19-j*.017).toNonIndexed()
      fin.rotateY(-.32).translate(.27+j*.053,.047+j*y*.071,.29-.057*j).rotateZ(a)
      gold.push(fin)
    }
    lines.push(new T.ConeGeometry(.047,.69,8).toNonIndexed().rotateX(-Math.PI/2).translate(.31,0,-.8).rotateZ(a))
  }
  for(const [parts,mat] of [[armor,shell],[gold,trim],[lines,iris]] as const){
    // Use identical vertex streams for the faceted blades and box inserts.
    parts.forEach(g=>g.deleteAttribute('uv'))
    root.add(new T.Mesh(mergeGeometries(parts),mat))
  }
  const collar=new T.Mesh(new T.TorusGeometry(.23,.042,6,36),trim)
  collar.position.z=.31
  root.add(collar)
  root.scale.setScalar(crown?.193:.16)
  return {root,core,iris}
}

export function makeAmbush(){
  const group=new T.Group()
  const hunters=[0,1,2].map(hunter)
  for(const h of hunters)group.add(h.root)
  const boltMat=new T.MeshBasicMaterial()
  const shot=new T.Mesh(new T.SphereGeometry(1,12,8),boltMat)
  const shield=new T.Mesh(new T.SphereGeometry(1,48,32),new T.ShaderMaterial({
    transparent:true,depthWrite:false,blending:T.AdditiveBlending,
    uniforms:{power:{value:0}},
    vertexShader:`varying vec3 N,E;
      void main(){vec4 p=modelViewMatrix*vec4(position,1.);N=normalMatrix*normal;
      E=-p.xyz;gl_Position=projectionMatrix*p;}`,
    fragmentShader:`varying vec3 N,E;uniform float power;
      void main(){
        float rim=1.-abs(dot(normalize(N),normalize(E)));
        float film=.013+.105*pow(rim,2.)+1.24*pow(rim,12.);
        gl_FragColor=vec4(vec3(.13,1.34,2.1)*film,power);
      }`
  }))
  const debris=new T.InstancedMesh(new T.OctahedronGeometry(1),new T.MeshBasicMaterial(),44)
  debris.frustumCulled=false
  const spark=new T.Object3D()
  group.add(shield,shot,debris)
  const axis=new T.Vector3(),front=new T.Vector3(0,0,1),aim=new T.Vector3()
  function update(d:BeaconDefense,reduced:boolean){
    group.visible=d.visible
    if(!group.visible)return
    axis.copy(front).applyQuaternion(d.frame)
    hunters.forEach(({root,core,iris},i)=>{
      root.visible=i>=d.down&&d.hull>0
      if(!root.visible)return
      root.position.copy(d.ships[i])
      aim.copy(root.position).normalize().negate().lerp(axis,.49).normalize()
      root.quaternion.setFromUnitVectors(front,aim)
      root.rotateX(.21*Math.cos(d.age*1.32+i))
      root.rotateZ((i-1)*.54+Math.sin(d.age*.92+i)*.32+(i===2?d.age*.39:0))
      const charge=i===d.down&&d.phase==='charge'?d.time/(1.55-i*.16):0
      core.scale.set(1+.85*charge,.52+charge,.74+.8*charge)
      iris.color.setRGB(1.48+charge*6,.058+charge*1.9,.016+.44*charge)
    })
    shot.visible=d.phase==='incoming'||d.phase==='returning'
    if(shot.visible){
      shot.position.copy(d.bolt)
      const back=d.phase==='returning'
      shot.lookAt(aim.copy(back?d.ships[d.down]:d.origin).add(group.position))
      shot.scale.set(.019,.019,back?.094:.061)
      if(back)boltMat.color.setRGB(.37,3,6)
      else boltMat.color.setRGB(7,.47,.06)
    }
    shield.visible=d.shield>0||d.phase==='saved'
    if(shield.visible){
      const rescue=d.phase==='saved'
      shield.scale.setScalar(rescue?.29+.12*d.time:d.shield)
      shield.material.uniforms.power.value=(reduced?.5:1)*(rescue?1-d.time*.5:1-T.MathUtils.smoothstep(d.pulseAge,.52,.96))
    }
    debris.visible=(d.phase==='break'||d.phase==='hit')&&d.time<1
    if(debris.visible){
      const k=d.time
      debris.position.copy(d.impact)
      debris.material.color.setRGB(4,1.1,.2).multiplyScalar((1-k)*(reduced?.45:1))
      for(let i=0;i<debris.count;i++){
        const a=i*2.39996,y=(i+.5)/22-1,r=Math.sqrt(1-y*y)
        spark.position.set(Math.cos(a)*r,y,Math.sin(a)*r)
        spark.quaternion.setFromUnitVectors(front,spark.position)
        spark.position.multiplyScalar((.05+.53*k)*(1-.42*Math.sin(i*18)))
        spark.scale.set(.006,.006,.034).multiplyScalar(1-k)
        spark.updateMatrix()
        debris.setMatrixAt(i,spark.matrix)
      }
      debris.instanceMatrix.needsUpdate=true
    }
  }
  return {group,update}
}
