import * as T from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'

import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

const plasmaVertex = `
varying vec2 v;
void main(){
  v=uv;
  gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.);
}`
const plasmaFragment = `
varying vec2 v;
uniform float time, power, boost;
void main(){
  float t=v.y;
  float turbulence=.88+.12*sin(40.*t-time*19.+sin(t*23.-time*8.)*3.);
  float radial=abs(v.x*2.-1.)*(1.+t*1.6)/turbulence;
  float jet=exp(-radial*radial*4.)*pow(1.-t,2.);
  jet*=.75+.25*cos(t*34.-time*5.);
  gl_FragColor=vec4(mix(vec3(.09,.32,1.),vec3(.52,.87,1.),jet)*jet*(1.+power*1.55+boost*2.7),1.);
}`

export async function makeShip() {
  const loader=new GLTFLoader()
  const models=await Promise.all(['kepler.glb','kepler-far.glb'].map(url=>loader.loadAsync(url)))
  const ship=new T.Group()
  const lod=new T.LOD()
  const left:T.Object3D[]=[], right:T.Object3D[]=[]
  const beacons=new Set<T.MeshStandardMaterial>()
  for(const [index,{scene}] of models.entries()){
    // Batch the rigid parts by finish. The two radiators keep their own pivots.
    const groups=new Map<T.Material,T.BufferGeometry[]>()
    scene.updateMatrixWorld(true)
    const rigid:T.Mesh[]=[]
    const l=scene.getObjectByName('Radiator_Left')!,r=scene.getObjectByName('Radiator_Right')!
    left.push(l);right.push(r)
    scene.traverse(node=>{
      if(!(node instanceof T.Mesh))return
      if(['Port','Starboard'].includes(node.material.name))beacons.add(node.material)
      if(node===l||node===r||node.parent===l||node.parent===r)return
      const list=groups.get(node.material)??[]
      list.push(node.geometry.applyMatrix4(node.matrixWorld))
      groups.set(node.material,list)
      rigid.push(node)
    })
    for(const node of rigid)node.removeFromParent()
    for(const [material,parts] of groups){
      const combined=mergeGeometries(parts)
      scene.add(new T.Mesh(combined,material))
      parts.forEach(g=>g.dispose())
    }
    lod.addLevel(scene,index?58:0,.08)
  }
  ship.add(lod)
  const surface=new Uint8Array(256*256)
  for(let i=0;i<surface.length;i++) surface[i]=95+Math.random()*152
  const patina=new T.DataTexture(surface,256,256,T.RedFormat)
  patina.wrapS=patina.wrapT=T.RepeatWrapping
  patina.minFilter=T.LinearMipmapLinearFilter
  patina.magFilter=T.LinearFilter
  patina.generateMipmaps=true
  patina.needsUpdate=true
  const hullLight={
    hullSky:{value:null as T.Texture|null},hullPlane:{value:new T.Vector2()},hullGain:{value:0},
    hullDiskDir:{value:new T.Vector3(0,-1,0)},hullDiskCol:{value:new T.Color(0,0,0)},
    hullPlanetDir:{value:new T.Vector3(0,0,1)},hullPlanetCol:{value:new T.Color(0,0,0)}
  }
  ship.traverse(node=>{
    if(!(node instanceof T.Mesh))return
    node.castShadow=node.receiveShadow=true
    const mat=node.material as T.MeshStandardMaterial
    mat.onBeforeCompile=shader=>{
      shader.uniforms.patina={value:patina}
      Object.assign(shader.uniforms,hullLight)
      shader.fragmentShader='uniform sampler2D hullSky;uniform vec2 hullPlane;uniform float hullGain;uniform vec3 hullDiskDir,hullDiskCol,hullPlanetDir,hullPlanetCol;\n'+shader.fragmentShader.replace('#include <opaque_fragment>',`
        // Project a reflected view ray into the pre-ship HDR image, plus zero-fetch
        // hemisphere wrap reflections from the accretion disk and nearest planet.
        vec3 eyeDir=normalize(vViewPosition);
        float ndotv=clamp(dot(eyeDir,normal),0.,1.);
        float grazing=pow(1.-ndotv,4.2);
        vec3 fresnel=mix(vec3(.055),diffuseColor.rgb,metalnessFactor);
        float specMask=1.-.68*roughnessFactor;
        if(hullGain>0.0){
          vec3 ray=reflect(-eyeDir,normal);
          vec2 uv=ray.xy/(max(.001,-ray.z)*hullPlane);
          float coverage=1.-smoothstep(.58,1.,max(abs(uv.x),abs(uv.y)));
          vec3 reflected=min(textureLod(hullSky,.5+.5*uv,roughnessFactor*4.2).rgb,vec3(2.8));
          outgoingLight+=reflected*mix(fresnel,vec3(1.),grazing)*coverage*hullGain*specMask;
        }
        // Off-screen warm disk & tinted planet bounce (always smooth, zero extra samples).
        float dWrap=smoothstep(-.25,.92,dot(normal,hullDiskDir));
        float pWrap=smoothstep(-.15,.95,dot(normal,hullPlanetDir));
        float coat=mix(.22,1.0,grazing)*specMask;
        outgoingLight+=hullDiskCol*(diffuseColor.rgb*dWrap*.44+mix(fresnel,vec3(1.),grazing)*pow(max(0.,dot(normal,hullDiskDir)),1.8)*coat*1.05);
        outgoingLight+=hullPlanetCol*(diffuseColor.rgb*pWrap*.56+mix(fresnel,vec3(1.),grazing)*pow(max(0.,dot(normal,hullPlanetDir)),1.6)*coat*1.25);
        #include <opaque_fragment>
      `)
      shader.vertexShader='varying vec3 localPos;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nlocalPos=position;')
      shader.fragmentShader='varying vec3 localPos; uniform sampler2D patina;\n'+shader.fragmentShader.replace('#include <roughnessmap_fragment>',`
        #include <roughnessmap_fragment>
        float wear=texture2D(patina,(localPos.xz+localPos.y*.5)*.44).r;
        roughnessFactor+=.18*(wear-.65);
        diffuseColor.rgb*=.79+.27*wear;
      `)
    }
  })
  const uniforms={time:{value:0},power:{value:0},boost:{value:0}}
  const shader=new T.ShaderMaterial({uniforms,vertexShader:plasmaVertex,fragmentShader:plasmaFragment,
    transparent:true,blending:T.AdditiveBlending,depthWrite:false,side:T.DoubleSide})
  const coreMat=new T.MeshBasicMaterial({color:new T.Color(.75,2.4,6)})
  const glowMat=new T.ShaderMaterial({
    vertexShader:plasmaVertex, uniforms, transparent:true, blending:T.AdditiveBlending,depthWrite:false,
    fragmentShader:`varying vec2 v;uniform float power,boost;
    void main(){vec2 p=v-.5;
      float r=length(p);
      float halo=exp(-r*13.)+.055*exp(-abs(p.y)*155.-abs(p.x)*6.);
      gl_FragColor=vec4(vec3(.17,.4,1.)*halo*(1.55+power*1.8+boost*2.2),1.);
    }`})
  const engines:[[number,number,number],[number,number,number],[number,number,number]]=[
    [-1.59,-.05,3.8],[1.59,-.05,3.8],[0,.69,4.03]]
  const jets=new T.InstancedMesh(new T.PlaneGeometry(1.14,1).translate(0,.5,0).rotateX(Math.PI/2),shader,9)
  const cores=new T.InstancedMesh(new T.SphereGeometry(.362,24,16),coreMat,3)
  const glows=new T.InstancedMesh(new T.PlaneGeometry(3.9,3.9),glowMat,3)
  const transform=new T.Object3D()
  for(const [i,p] of engines.entries()){
    transform.rotation.set(0,0,0)
    transform.position.set(...p)
    transform.scale.set(1,1,.35);transform.updateMatrix()
    cores.setMatrixAt(i,transform.matrix)
    transform.position.z+=.14
    transform.updateMatrix()
    glows.setMatrixAt(i,transform.matrix)
  }
  ship.add(cores,glows,jets)
  jets.instanceMatrix.setUsage(T.DynamicDrawUsage)
  jets.boundingSphere=new T.Sphere(new T.Vector3(0,0,11),15)
  const lamp=new T.PointLight(0x4894ff,2,6)
  lamp.position.set(0,.4,4.9);ship.add(lamp)
  return {ship,patina,hullLight, animate:(time:number,power:number,boost:number)=>{
    uniforms.time.value=time; uniforms.power.value=power; uniforms.boost.value=boost
    for(let i=0;i<9;i++){
      transform.position.set(...engines[Math.floor(i/3)])
      transform.rotation.z=i*Math.PI/3
      transform.scale.set(1,1,3.7+power*4.8+boost*9)
      transform.updateMatrix()
      jets.setMatrixAt(i,transform.matrix)
    }
    jets.instanceMatrix.needsUpdate=true
    for(const blade of left)blade.rotation.x=-power*.12-boost*.29
    for(const blade of right)blade.rotation.x=-power*.12-boost*.29
    for(const mat of beacons)mat.emissiveIntensity=2+7*Math.pow(Math.max(0,Math.sin(time*4)),10)
    coreMat.color.setRGB(1+power*3,2.8+power*3,6+boost*5)
    lamp.intensity=.52+power*2+boost*3
  }}
}

export async function makeCockpit(patina:T.DataTexture, hullLight:{
  hullSky:{value:T.Texture|null},hullPlane:{value:T.Vector2},hullGain:{value:number},
  hullDiskDir:{value:T.Vector3},hullDiskCol:{value:T.Color},
  hullPlanetDir:{value:T.Vector3},hullPlanetCol:{value:T.Color}
}) {
  const loader=new GLTFLoader()
  const {scene}=await loader.loadAsync('kepler-cockpit.glb')
  const cockpit=new T.Group()
  cockpit.visible=false
  const groups=new Map<T.Material,T.BufferGeometry[]>()
  scene.updateMatrixWorld(true)
  scene.traverse(node=>{
    if(!(node instanceof T.Mesh))return
    const g=node.geometry.clone().applyMatrix4(node.matrixWorld)
    if(!g.attributes.normal)g.computeVertexNormals()
    const list=groups.get(node.material)??[]
    list.push(g)
    groups.set(node.material,list)
  })
  for(const [material,parts] of groups){
    const combined=mergeGeometries(parts)
    if(!combined){parts.forEach(g=>g.dispose());continue}
    const mat=(material as T.MeshStandardMaterial).clone()
    const isLit=['Marker','AmberPip','WarnPip'].includes(mat.name)
    if(!isLit){
      mat.onBeforeCompile=shader=>{
        shader.uniforms.patina={value:patina}
        Object.assign(shader.uniforms,hullLight)
        shader.fragmentShader='uniform sampler2D hullSky;uniform vec2 hullPlane;uniform float hullGain;uniform vec3 hullDiskDir,hullDiskCol,hullPlanetDir,hullPlanetCol;\n'+shader.fragmentShader.replace('#include <opaque_fragment>',`
          vec3 eyeDir=normalize(vViewPosition);
          float ndotv=clamp(dot(eyeDir,normal),0.,1.);
          float grazing=pow(1.-ndotv,4.2);
          vec3 fresnel=mix(vec3(.055),diffuseColor.rgb,metalnessFactor);
          float specMask=1.-.68*roughnessFactor;
          if(hullGain>0.0){
            vec3 ray=reflect(-eyeDir,normal);
            vec2 uv=ray.xy/(max(.001,-ray.z)*hullPlane);
            float coverage=1.-smoothstep(.58,1.,max(abs(uv.x),abs(uv.y)));
            vec3 reflected=min(textureLod(hullSky,.5+.5*uv,roughnessFactor*4.2).rgb,vec3(2.4));
            float matte=mix(.18,1.,smoothstep(.76,.28,roughnessFactor));
            outgoingLight+=reflected*mix(fresnel,vec3(1.),grazing)*coverage*hullGain*specMask*matte*.42;
          }
          float dWrap=smoothstep(-.25,.92,dot(normal,hullDiskDir));
          float pWrap=smoothstep(-.15,.95,dot(normal,hullPlanetDir));
          float coat=mix(.20,1.0,grazing)*specMask;
          outgoingLight+=hullDiskCol*(diffuseColor.rgb*dWrap*.36+mix(fresnel,vec3(1.),grazing)*pow(max(0.,dot(normal,hullDiskDir)),1.8)*coat*.85);
          outgoingLight+=hullPlanetCol*(diffuseColor.rgb*pWrap*.48+mix(fresnel,vec3(1.),grazing)*pow(max(0.,dot(normal,hullPlanetDir)),1.6)*coat*.95);
          #include <opaque_fragment>
        `)
        shader.vertexShader='varying vec3 localPos;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nlocalPos=position;')
        shader.fragmentShader='varying vec3 localPos; uniform sampler2D patina;\n'+shader.fragmentShader.replace('#include <roughnessmap_fragment>',`
          #include <roughnessmap_fragment>
          float wear=texture2D(patina,(localPos.xz+localPos.y*.5)*.92).r;
          roughnessFactor+=.12*(wear-.62);
          diffuseColor.rgb*=.86+.20*wear;
        `)
      }
    }
    const mesh=new T.Mesh(combined,mat)
    mesh.frustumCulled=false
    mesh.castShadow=false
    mesh.receiveShadow=false
    cockpit.add(mesh)
    parts.forEach(g=>g.dispose())
  }
  return cockpit
}
