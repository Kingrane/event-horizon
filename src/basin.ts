import * as T from 'three'
import {bakeTile,coordinate,groundAt,segments,stride,tileIndex,type Elevation} from './rime-height.ts'
import {makeSurfaceElevation} from './surface-profiles.ts'
import noise from './noise.glsl?raw'

function geometry(heights:Float32Array,tx:number,tz:number,sample:Elevation){
  const grid=new T.BufferGeometry()
  const normals=new T.BufferAttribute(new Float32Array(stride*stride*3),3)
  const n=new T.Vector3()
  const pos=new T.BufferAttribute(new Float32Array(stride*stride*3),3)
  const indices=new Uint16Array(segments*segments*6)
  let k=0
  for(let z=0;z<stride;z++)for(let x=0;x<stride;x++){
    const a=z*stride+x,b=a+stride
    const u=coordinate(tx,x),v=coordinate(tz,z)
    pos.setXYZ(a,u,heights[a],v)
    // Take the derivative across the boundary too, so both meshes
    // reconstruct the same normal even when the neighbour is unloaded.
    const left=coordinate(tx,x-1),right=coordinate(tx,x+1)
    const top=coordinate(tz,z-1),bottom=coordinate(tz,z+1)
    const dx=((x?heights[a-1]:sample(left,v))-(x<segments?heights[a+1]:sample(right,v)))/(right-left)
    const dz=((z?heights[a-stride]:sample(u,top))-(z<segments?heights[b]:sample(u,bottom)))/(bottom-top)
    n.set(dx,1,dz).normalize()
    normals.setXYZ(a,n.x,n.y,n.z)
    if(x===segments||z===segments)continue
    indices[k++]=a;indices[k++]=b;indices[k++]=a+1
    indices[k++]=b;indices[k++]=b+1;indices[k++]=a+1
  }
  grid.setAttribute('position',pos)
  grid.setIndex(new T.BufferAttribute(indices,1))
  grid.setAttribute('normal',normals)
  return grid
}

export function makeSaltBasin(grain:T.DataTexture,worker:Worker){
  const pixels=grain.image.data as Uint8Array
  const samplers=new Map<number,Elevation>()
  let activeKind=0
  const getSampler=(kind:number)=>{
    let fn=samplers.get(kind)
    if(!fn){fn=makeSurfaceElevation(kind,pixels);samplers.set(kind,fn)}
    return fn
  }
  const material=new T.ShaderMaterial({
    uniforms:{shipXZ:{value:new T.Vector2()},grain:{value:grain},lightDir:{value:new T.Vector3()},blend:{value:0},height:{value:0},kind:{value:0}},
    side:T.DoubleSide,transparent:true,
    vertexShader:`
      varying vec3 local,slope;
      void main(){
        local=position;
        slope=normal;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(local,1.);
      }`,
    fragmentShader:noise+`
      varying vec3 local,slope;
      uniform vec3 lightDir;
      uniform float blend,height,kind;
      uniform vec2 shipXZ;
      void main(){
        vec3 n=normalize(cross(dFdx(local),dFdy(local)));
        if(n.y<0.)n=-n;
        n=normalize(mix(n,slope,.78));
        float d=length(local.xz-shipXZ);
        vec3 q=local*vec3(.026,.081,.026);
        float salt=fbm(q);
        float vein=abs(noise3(q*1.6+salt*.74)-.53);
        float split=abs(noise3(q*7.+salt*.47)-.48);
        float fracture=min(vein,split*2.7);
        float width=max(.002,fwidth(fracture));
        float detailWeight=1.-smoothstep(.15,.82,length(fwidth(local)));
        float grit=.52;
        if(detailWeight>.001){
          grit+=detailWeight*(.72*noise3(local*1.65)+.28*noise3(local.yzx*3.43)-.5);
        }
        vec2 groundOffset=local.xz-shipXZ;
        vec2 footprint=(groundOffset+lightDir.xz*height/max(.45,lightDir.y))/vec2(4.,8.);
        float shadow=1.-.85*exp(-height*.025)*exp(-dot(footprint,footprint));
        float haze=1.-exp(-length(groundOffset)*.00032);
        vec3 col;
        if(kind<.5){
          // Rime (original untouched salt basin)
          float crust=smoothstep(.28,.65,salt+.23*(grit-.5));
          vec3 rock=mix(vec3(.068,.048,.045),vec3(.37,.23,.145),salt);
          float frost=smoothstep(.48,.97,n.y)*(.35+.65*crust);
          vec3 base=mix(rock,vec3(.76,.79,.78),frost);
          base=mix(base,vec3(.26,.061,.018),exp(-vein*13.)*.78);
          base*=1.-.86*exp(-fracture*80.)*.035/(width+.035);
          vec3 grainNormal=vec3(salt-.5,0.,grit-.5);
          n=normalize(n+grainNormal*.21);
          float strata=noise3(vec3(local.xz*.019,local.y*.29+salt*1.6));
          base*=.69+.52*strata;
          float facing=max(0.,dot(n,lightDir));
          col=base*(.56+.86*grit)*(vec3(.085,.112,.166)+vec3(2.9,1.93,1.05)*facing*shadow);
          col+=vec3(.35,.47,.65)*exp(-height*.14)*exp(-length(groundOffset-vec2(0.,4.))*.46)*frost;
          col=mix(col,vec3(.41,.34,.31),haze*.72);
        }else if(kind<1.5){
          // Cinder: dark fractured basalt + glowing molten magma in low valleys
          float lavaMask=1.-smoothstep(.4,3.8,local.y);
          vec3 basalt=mix(vec3(.028,.025,.026),vec3(.095,.076,.068),salt);
          basalt*=1.-.78*exp(-fracture*70.)*.035/(width+.035);
          float facing=max(0.,dot(n,lightDir));
          vec3 litRock=basalt*(.65+.7*grit)*(vec3(.12,.06,.04)+vec3(2.1,1.15,.65)*facing*shadow);
          float heat=smoothstep(.25,.88,salt+noise3(q*2.4)*.35);
          vec3 magma=mix(vec3(.65,.11,.02),vec3(2.2,.85,.18),heat);
          col=mix(litRock,magma,lavaMask);
          col+=vec3(1.1,.32,.07)*exp(-max(0.,local.y)*.08)*(.35+.65*salt)*.45;
          col=mix(col,vec3(.24,.09,.05),haze*.65);
        }else if(kind<2.5){
          // Sable: airless cratered moon in cool graphite regolith
          vec3 rego=mix(vec3(.055,.058,.066),vec3(.22,.23,.25),salt*.75+grit*.25);
          rego*=.78+.44*noise3(vec3(local.xz*.022,local.y*.22+salt));
          float facing=max(0.,dot(n,lightDir));
          col=rego*(.72+.55*grit)*(vec3(.032,.038,.052)+vec3(2.3,1.88,1.38)*facing*shadow);
          col=mix(col,vec3(.06,.065,.075),haze*.28);
        }else if(kind<3.5){
          // Nereid: serene turquoise ocean at y=0 with sandy shores and green-slate islands
          float waterMask=1.-smoothstep(.08,1.2,local.y);
          float sandMask=smoothstep(.4,2.8,local.y)*(1.-smoothstep(4.,12.,local.y));
          vec3 landCol=mix(vec3(.085,.145,.115),vec3(.20,.23,.21),smoothstep(18.,78.,local.y)+salt*.35);
          landCol=mix(landCol,vec3(.42,.37,.27),sandMask*.85);
          float facing=max(0.,dot(n,lightDir));
          vec3 litLand=landCol*(.65+.7*grit)*(vec3(.09,.13,.19)+vec3(2.4,1.95,1.45)*facing*shadow);
          vec3 deepWater=mix(vec3(.018,.085,.145),vec3(.045,.195,.255),smoothstep(.0,1.,noise3(local*vec3(.04,.04,.04))));
          float spec=pow(max(0.,dot(reflect(-lightDir,vec3(0.,1.,0.)),normalize(vec3(-groundOffset.x,max(8.,height),-groundOffset.y)))),36.);
          vec3 litWater=deepWater*(vec3(.12,.18,.26)+vec3(1.5,1.35,1.15)*max(.2,lightDir.y))+vec3(1.2,1.15,1.05)*spec*.65;
          col=mix(litLand,litWater,waterMask);
          col=mix(col,vec3(.24,.39,.52),haze*.78);
        }else{
          // Lyra: soaring sapphire & pearl upper cloud deck beneath the giant rings
          float swirl=fbm(local*vec3(.008,.02,.004)+salt*.55);
          float bands=.5+.5*sin(local.z*.0045+swirl*3.2);
          vec3 cloudBase=mix(vec3(.12,.26,.46),vec3(.46,.66,.86),clamp(bands*.55+swirl*.45,0.,1.));
          cloudBase=mix(cloudBase,vec3(.82,.89,.97),smoothstep(.55,.95,bands*swirl+.25));
          float facing=max(0.,dot(n,lightDir));
          col=cloudBase*(.82+.24*grit)*(vec3(.14,.22,.34)+vec3(1.85,1.55,1.25)*facing*shadow);
          col=mix(col,vec3(.26,.46,.70),haze*.82);
        }
        gl_FragColor=vec4(col,blend*(1.-smoothstep(2400.,3150.,d)));
      }`
  })
  const group=new T.Group()
  group.visible=false
  type Patch={x:number,z:number,heights?:Float32Array,mesh?:T.Mesh}
  const tiles=new Map<string,Patch>()
  let cx=NaN,cz=NaN,epoch=0,failed=false
  const key=(x:number,z:number)=>x+','+z
  const ground=(east:number,north:number)=>{
    const tile=tiles.get(key(tileIndex(east/10),tileIndex(-north/10)))
    return groundAt(tile?.heights,east,north,getSampler(activeKind))?.metres??0
  }
  worker.onmessage=({data})=>{
    if(data.epoch!==epoch)return
    const tile=tiles.get(key(data.x,data.z))
    if(tile&&!tile.heights)tile.heights=data.heights
  }
  worker.onerror=()=>{failed=true}
  worker.onmessageerror=()=>{failed=true}
  function release(tile:Patch){
    if(tile.mesh){
      group.remove(tile.mesh)
      tile.mesh.geometry.dispose()
    }
    tiles.delete(key(tile.x,tile.z))
  }
  function clear(){
    if(!tiles.size)return
    epoch++
    cx=cz=NaN
    tiles.forEach(release)
    group.visible=false
  }
  function attach(tile:Patch){
    const s=getSampler(activeKind)
    tile.heights??=bakeTile(s,tile.x,tile.z)
    tile.mesh=new T.Mesh(geometry(tile.heights,tile.x,tile.z,s),material)
    tile.mesh.renderOrder=-5
    group.add(tile.mesh)
  }
  function update(east:number,south:number,visible:boolean,kind=0){
    if(kind!==activeKind){
      clear()
      activeKind=kind
      material.uniforms.kind.value=kind
    }
    const x=tileIndex(east/10),z=tileIndex(south/10)
    if(x!==cx||z!==cz){
      cx=x;cz=z
      for(const tile of tiles.values()){
        if(Math.max(Math.abs(tile.x-x),Math.abs(tile.z-z))>2)release(tile)
      }
      // Send nearest tiles first. The outer ring enters behind the haze.
      for(let r=0;r<=2;r++)for(let i=-r;i<=r;i++)for(let j=-r;j<=r;j++){
        const id=key(x+i,z+j)
        if(tiles.has(id))continue
        const tile={x:x+i,z:z+j}
        tiles.set(id,tile)
        if(!failed)worker.postMessage({...tile,epoch,kind:activeKind})
      }
    }
    group.visible=visible
    const current=tiles.get(key(x,z))!
    if(visible&&!current.mesh)attach(current)
    // Bound the main-thread upload cost even after a tab resumes.
    for(const tile of tiles.values()){
      if(!tile.mesh&&(tile.heights||failed)){attach(tile);break}
    }
  }
  return {group,material,update,clear,ground,get count(){return tiles.size}}
}
