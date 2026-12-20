import * as T from 'three'
import {bakeTile,coordinate,groundAt,makeElevation,segments,stride,tileIndex,type Elevation} from './rime-height.ts'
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
  const sample=makeElevation(grain.image.data as Uint8Array)
  const material=new T.ShaderMaterial({
    uniforms:{shipXZ:{value:new T.Vector2()},grain:{value:grain},lightDir:{value:new T.Vector3()},blend:{value:0},height:{value:0}},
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
      uniform float blend,height;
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
        // Suppress subpixel salt grains instead of evaluating six noisy octaves.
        float detailWeight=1.-smoothstep(.15,.82,length(fwidth(local)));
        float grit=.52;
        if(detailWeight>.001){
          grit+=detailWeight*(.72*noise3(local*1.65)+.28*noise3(local.yzx*3.43)-.5);
        }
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
        vec2 groundOffset=local.xz-shipXZ;
        vec2 footprint=(groundOffset+lightDir.xz*height/max(.45,lightDir.y))/vec2(4.,8.);
        float shadow=1.-.85*exp(-height*.025)*exp(-dot(footprint,footprint));
        vec3 col=base*(.56+.86*grit)*(vec3(.085,.112,.166)+vec3(2.9,1.93,1.05)*facing*shadow);
        float haze=1.-exp(-length(groundOffset)*.00032);
        col+=vec3(.35,.47,.65)*exp(-height*.14)*exp(-length(groundOffset-vec2(0.,4.))*.46)*frost;
        col=mix(col,vec3(.41,.34,.31),haze*.72);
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
    return groundAt(tile?.heights,east,north,sample)?.metres??0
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
    tile.heights??=bakeTile(sample,tile.x,tile.z)
    tile.mesh=new T.Mesh(geometry(tile.heights,tile.x,tile.z,sample),material)
    tile.mesh.renderOrder=-5
    group.add(tile.mesh)
  }
  function update(east:number,south:number,visible:boolean){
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
        if(!failed)worker.postMessage({...tile,epoch})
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
