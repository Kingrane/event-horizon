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
    uniforms:{shipXZ:{value:new T.Vector2()},grain:{value:grain},lightDir:{value:new T.Vector3()},blend:{value:0},height:{value:0},kind:{value:0},time:{value:0}},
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
      uniform float blend,height,kind,time;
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
        }else if(kind<4.5){
          // Lyra: deep cobalt-sapphire & silver drifting gas-giant cloud ocean
          vec2 wind=vec2(time*3.6,time*.55);
          vec3 cp=local+vec3(wind.x,0.,wind.y);
          float swirl=fbm(cp*vec3(.0065,.018,.0034)+salt*.45);
          float wisp=fbm(cp*vec3(.022,.028,.013)-vec3(time*.09,0.,swirl*1.2));
          float bands=.5+.5*sin(cp.z*.0052+swirl*3.8);
          float ridge=smoothstep(.28,.86,wisp*.52+bands*.48+local.y*.014);
          vec3 cloudDeep=vec3(.025,.065,.145);
          vec3 cloudMid=vec3(.11,.24,.42);
          vec3 cloudPeak=vec3(.42,.58,.76);
          vec3 cloudBase=mix(cloudDeep,cloudMid,clamp(bands*.55+swirl*.45,0.,1.));
          cloudBase=mix(cloudBase,cloudPeak,ridge*ridge);
          float wrap=clamp((dot(n,lightDir)+.35)/1.35,0.,1.);
          float mist=smoothstep(0.,1.,1.-exp(-length(groundOffset)*.00034));
          col=cloudBase*(vec3(.12,.20,.34)+vec3(1.15,1.08,1.02)*wrap*(.78+.22*shadow));
          col+=vec3(.32,.48,.72)*pow(max(0.,dot(-normalize(vec3(groundOffset.x,max(8.,height),groundOffset.y)),lightDir)),3.)*.18;
          col=mix(col,vec3(.08,.18,.34),mist*.80);
          gl_FragColor=vec4(col,blend*(1.-smoothstep(2350.,3120.,d)));
          return;
        }else if(kind>5.5){
          // Cirrus. Sheared ice clouds and high silver crests over teal troughs.
          vec2 uv=local.xz*vec2(.0022,.0052);
          float drift=time*.016;
          float curl=fbm(vec3(uv*.54+vec2(drift,.0),48.));
          float jet=sin(uv.y+curl*3.1+uv.x*.27);
          vec3 q=vec3(uv.x*1.12+jet*.72+drift,uv.y*2.+curl,local.y*.021);
          float field=fbm(q);
          float wisps=noise3(q*vec3(3.,7.,2.)+field*2.);
          float frost=smoothstep(.35,.91,.49*field+.24*wisps+.0038*local.y+.09*jet);
          vec3 cloud=mix(vec3(.012,.065,.132),vec3(.066,.36,.435),field+.25*jet);
          cloud=mix(cloud,vec3(.79,.91,.93),frost);
          float wrap=max(0.,dot(n,lightDir)*.62+.38);
          vec3 scatter=vec3(.75,.89,.92)*wrap*wrap;
          col=cloud*(vec3(.19,.32,.49)+scatter*1.75)*(.74+.26*shadow);
          col=mix(col,vec3(.19,.36,.47),haze*.7);
        }else{
          // Ochre: deep bronze, copper & amber converging storm decks
          vec2 wind=vec2(-time*4.2,time*.75);
          vec3 cp=local+vec3(wind.x,0.,wind.y);
          float swirl=fbm(cp*vec3(.006,.018,.0036)+salt*.48);
          float eddy=fbm(cp*vec3(.020,.026,.013)+vec3(time*.10,0.,-swirl*1.3));
          float bands=.5+.5*sin(cp.z*.0058+swirl*4.1);
          float ridge=smoothstep(.28,.86,eddy*.52+bands*.48+local.y*.014);
          vec3 deepRust=vec3(.075,.028,.012);
          vec3 copper=vec3(.28,.125,.048);
          vec3 cream=vec3(.68,.46,.26);
          vec3 cloudBase=mix(deepRust,copper,clamp(bands*.55+swirl*.45,0.,1.));
          cloudBase=mix(cloudBase,cream,ridge*ridge);
          float wrap=clamp((dot(n,lightDir)+.35)/1.35,0.,1.);
          float mist=smoothstep(0.,1.,1.-exp(-length(groundOffset)*.00034));
          col=cloudBase*(vec3(.14,.08,.045)+vec3(1.22,.98,.72)*wrap*(.78+.22*shadow));
          col+=vec3(.78,.46,.22)*pow(max(0.,dot(-normalize(vec3(groundOffset.x,max(8.,height),groundOffset.y)),lightDir)),3.)*.18;
          col=mix(col,vec3(.26,.13,.065),mist*.80);
          gl_FragColor=vec4(col,blend*(1.-smoothstep(2350.,3120.,d)));
          return;
        }
        gl_FragColor=vec4(col,blend*(1.-smoothstep(2400.,3150.,d)));
      }`
  })
  const group=new T.Group()
  group.visible=false
  // Single lightweight drifting mist veil rendered above gas-giant cloud decks (kind >= 4).
  const mistMat=new T.ShaderMaterial({
    uniforms:{shipXZ:material.uniforms.shipXZ,grain:{value:grain},blend:material.uniforms.blend,kind:material.uniforms.kind,time:material.uniforms.time},
    transparent:true,depthWrite:false,side:T.DoubleSide,
    vertexShader:`varying vec3 worldP;uniform vec2 shipXZ;
      void main(){
        vec3 p=vec3(shipXZ.x+position.x,16.5,shipXZ.y+position.z);
        worldP=p;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
      }`,
    fragmentShader:noise+`varying vec3 worldP;uniform vec2 shipXZ;uniform float blend,kind,time;
      void main(){
        if(kind<3.5)discard;
        float d=length(worldP.xz-shipXZ);
        vec2 drift=kind<4.5?vec2(time*7.2,time*.9):vec2(-time*8.4,time*1.3);
        vec2 uv=(worldP.xz+drift)*.0042;
        float n1=fbm(vec3(uv,time*.018));
        float n2=noise3(vec3(uv*2.9+n1*.9,time*.03));
        float wisp=smoothstep(.40,.84,n1*.66+n2*.34);
        vec3 tint=kind<4.5?mix(vec3(.18,.34,.56),vec3(.58,.74,.92),n2):mix(vec3(.42,.20,.085),vec3(.78,.54,.30),n2);
        if(kind>5.5)tint=mix(vec3(.085,.34,.42),vec3(.71,.95,1.),n2);
        float edge=1.-smoothstep(650.,1950.,d);
        float nearHole=smoothstep(10.,48.,d);
        gl_FragColor=vec4(tint,wisp*edge*nearHole*blend*.26);
      }`
  })
  const mistVeil=new T.Mesh(new T.PlaneGeometry(5800,5800).rotateX(-Math.PI/2),mistMat)
  mistVeil.renderOrder=-4
  mistVeil.frustumCulled=false
  mistVeil.visible=false
  group.add(mistVeil)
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
    mistVeil.visible=visible&&activeKind>=4
    const current=tiles.get(key(x,z))!
    if(visible&&!current.mesh)attach(current)
    // Bound the main-thread upload cost even after a tab resumes.
    for(const tile of tiles.values()){
      if(!tile.mesh&&(tile.heights||failed)){attach(tile);break}
    }
  }
  return {group,material,update,clear,ground,get count(){return tiles.size}}
}
