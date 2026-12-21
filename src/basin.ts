import * as T from 'three'
import {bakeTile,segments,stride} from './rime-height.ts'
import {makeRegion,makeSurfaceElevation,surfaceKindForId} from './surface-profiles.ts'
import {Globe,nearby,tileAt} from './globe.ts'
import {patchData,type PatchData} from './globe-mesh.ts'
import noise from './noise.glsl?raw'

const indices=new Uint16Array(segments*segments*6)
for(let z=0,k=0;z<segments;z++)for(let x=0;x<segments;x++){
  const a=z*stride+x,b=a+stride
  indices[k++]=a;indices[k++]=b;indices[k++]=a+1
  indices[k++]=b;indices[k++]=b+1;indices[k++]=a+1
}
function geometry(data:PatchData){
  const grid=new T.BufferGeometry()
  grid.setAttribute('position',new T.BufferAttribute(data.positions,3))
  grid.setAttribute('normal',new T.BufferAttribute(data.normals,3))
  grid.setAttribute('pattern',new T.BufferAttribute(data.pattern,3))
  grid.setIndex(new T.BufferAttribute(indices,1))
  return grid
}

export function makeSaltBasin(grain:T.DataTexture,worker:Worker){
  const pixels=grain.image.data as Uint8Array
  let activeKind=0,globe:Globe
  const material=new T.ShaderMaterial({
    uniforms:{toLocal:{value:new T.Matrix3()},shipXZ:{value:new T.Vector2()},grain:{value:grain},lightDir:{value:new T.Vector3()},blend:{value:0},height:{value:0},kind:{value:0},time:{value:0}},
    side:T.DoubleSide,transparent:true,
    vertexShader:`
      attribute vec3 pattern;
      uniform mat3 toLocal;
      varying vec3 local,slope,relative;
      void main(){
        local=pattern;
        relative=toLocal*(modelMatrix*vec4(position,1.)).xyz;
        slope=toLocal*mat3(modelMatrix)*normal;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
    fragmentShader:noise+`
      varying vec3 local,slope,relative;
      uniform vec3 lightDir;
      uniform float blend,height,kind,time;
      vec4 terrainColor(vec3 col,float d){
        float day=smoothstep(-.16,.19,lightDir.y);
        vec3 shadow=mix(vec3(.047,.094,.21),vec3(1.),day);
        // Keep molten valleys emissive through the night.
        if(abs(kind-1.)<.5)shadow=mix(vec3(1.),shadow,smoothstep(.4,6.,local.y));
        vec3 dusk=vec3(.18,.062,.015)*exp(-abs(lightDir.y)*13.)*smoothstep(100.,2300.,d);
        return vec4(col*shadow+dusk,blend*(1.-smoothstep(1450.,2960.,d)));
      }
      uniform vec2 shipXZ;
      void main(){
        if(dot(relative.xz,relative.xz)>2960.*2960.)discard;
        vec3 n=normalize(cross(dFdx(relative),dFdy(relative)));
        if(n.y<0.)n=-n;
        n=normalize(mix(n,slope,.78));
        float d=length(relative.xz);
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
        vec2 groundOffset=relative.xz;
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
          gl_FragColor=terrainColor(col,d);
          return;
        }else if(kind>5.5&&kind<6.5){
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
        }else if(kind>6.5&&kind<7.5){
          // Nix (Vesper ice moon): crisp glacial ice plains & electric cyan pulsar crevasses.
          float iceCrack=exp(-fracture*52.)*.04/(width+.04);
          vec3 iceCol=mix(vec3(.14,.28,.42),vec3(.82,.92,.99),smoothstep(.25,.75,salt*.7+grit*.3));
          float facing=max(0.,dot(n,lightDir));
          col=iceCol*(.72+.55*grit)*(vec3(.08,.15,.26)+vec3(.85,1.08,1.55)*facing*shadow);
          col+=vec3(.12,.68,.95)*iceCrack*.85;
          col=mix(col,vec3(.12,.26,.42),haze*.52);
        }else if(kind>7.5&&kind<8.5){
          // Opal (Vesper prismatic world): terraced obsidian with emerald & copper crystal seams.
          float band=smoothstep(.15,.28,fract(local.y*.08+salt*1.4));
          vec3 obs=mix(vec3(.018,.024,.034),vec3(.042,.23,.21),salt*.65+band*.35);
          obs=mix(obs,vec3(.50,.28,.10),smoothstep(.60,.92,fract(salt*3.1+local.y*.05))*.70);
          float facing=max(0.,dot(n,lightDir));
          col=obs*(.65+.58*grit)*(vec3(.04,.08,.14)+vec3(.78,.98,1.35)*facing*shadow);
          col+=mix(vec3(.06,.62,.56),vec3(.84,.54,.19),band)*exp(-fracture*62.)*.52;
          col=mix(col,vec3(.05,.15,.20),haze*.48);
        }else if(kind>8.5){
          // Lyra moons (Vesta/Thallo/Eira) and Nereid moon (Selen)
          vec3 a=vec3(.14,.18,.24), b=vec3(.56,.62,.70), hz=vec3(.08,.11,.16);
          if(kind>9.5&&kind<10.5){a=vec3(.14,.09,.06);b=vec3(.52,.36,.23);hz=vec3(.12,.08,.05);}
          else if(kind>10.5&&kind<11.5){a=vec3(.045,.05,.06);b=vec3(.22,.25,.29);hz=vec3(.05,.06,.08);}
          else if(kind>11.5){a=vec3(.18,.20,.23);b=vec3(.72,.74,.76);hz=vec3(.10,.12,.16);}
          vec3 rego=mix(a,b,salt*.7+grit*.3);
          float facing=max(0.,dot(n,lightDir));
          col=rego*(.72+.55*grit)*(vec3(.045,.055,.075)+vec3(2.2,1.88,1.45)*facing*shadow);
          col=mix(col,hz,haze*.32);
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
          gl_FragColor=terrainColor(col,d);
          return;
        }
        gl_FragColor=terrainColor(col,d);
      }`
  })
  const group=new T.Group()
  group.visible=false
  // Single lightweight drifting mist veil rendered above gas-giant cloud decks (kind >= 4).
  const mistMat=new T.ShaderMaterial({
    uniforms:{lightDir:material.uniforms.lightDir,shipXZ:material.uniforms.shipXZ,grain:{value:grain},blend:material.uniforms.blend,kind:material.uniforms.kind,time:material.uniforms.time},
    transparent:true,depthWrite:false,side:T.DoubleSide,
    vertexShader:`varying vec3 worldP;uniform vec2 shipXZ;
      void main(){
        vec3 p=vec3(position.x,16.5,position.z);
        worldP=p;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
      }`,
    fragmentShader:noise+`varying vec3 worldP;uniform vec2 shipXZ;uniform vec3 lightDir;uniform float blend,kind,time;
      void main(){
        if(kind<3.5||kind>6.5)discard;
        float d=length(worldP.xz);
        vec2 drift=kind<4.5?vec2(time*7.2,time*.9):vec2(-time*8.4,time*1.3);
        vec2 uv=(worldP.xz+shipXZ+drift)*.0042;
        float n1=fbm(vec3(uv,time*.018));
        float n2=noise3(vec3(uv*2.9+n1*.9,time*.03));
        float wisp=smoothstep(.40,.84,n1*.66+n2*.34);
        vec3 tint=kind<4.5?mix(vec3(.18,.34,.56),vec3(.58,.74,.92),n2):mix(vec3(.42,.20,.085),vec3(.78,.54,.30),n2);
        if(kind>5.5)tint=mix(vec3(.085,.34,.42),vec3(.71,.95,1.),n2);
        float edge=1.-smoothstep(650.,1950.,d);
        float nearHole=smoothstep(10.,48.,d);
        gl_FragColor=vec4(tint*(.12+.88*smoothstep(-.16,.19,lightDir.y)),wisp*edge*nearHole*blend*.26);
      }`
  })
  const mistVeil=new T.Mesh(new T.PlaneGeometry(5800,5800).rotateX(-Math.PI/2),mistMat)
  mistVeil.renderOrder=-4
  mistVeil.frustumCulled=false
  mistVeil.visible=false
  group.add(mistVeil)
  type Patch={face:number,x:number,z:number,heights?:Float32Array,data?:PatchData,mesh?:T.Mesh}
  const tiles=new Map<string,Patch>()
  let current='',epoch=0,failed=false,requesting=false
  const key=(face:number,x:number,z:number)=>face+','+x+','+z
  const lookup=(face:number,x:number,z:number)=>tiles.get(key(face,x,z))?.heights
  const ground=(east:number,north:number)=>globe.ground(east,north,lookup)
  function request(){
    if(failed||requesting)return
    for(const {x,z,face,heights} of tiles.values()){
      if(heights)continue
      requesting=true
      worker.postMessage({x,z,face,grid:globe.grid,epoch,kind:activeKind})
      break
    }
  }
  worker.onmessage=({data})=>{
    requesting=false
    const tile=tiles.get(key(data.face,data.x,data.z))
    if(data.epoch===epoch&&tile&&!tile.heights){
      tile.heights=data.heights
      tile.data=data.patch
    }
    request()
  }
  worker.onerror=worker.onmessageerror=()=>{failed=true}
  function release(tile:Patch){
    if(tile.mesh){
      group.remove(tile.mesh)
      tile.mesh.geometry.dispose()
    }
  }
  function clear(){
    if(!tiles.size)return
    epoch++
    current=''
    tiles.forEach(release)
    tiles.clear()
    group.visible=false
  }
  function begin(id:string,radius:number,datum:T.Quaternion){
    clear()
    activeKind=surfaceKindForId(id)
    material.uniforms.kind.value=activeKind
    globe=new Globe(radius,makeSurfaceElevation(activeKind,pixels),datum,makeRegion(activeKind,pixels))
  }
  function attach(tile:Patch){
    const {x,z,face}=tile
    tile.heights??=bakeTile(globe.samples[face],x,z)
    const data=tile.data??patchData(tile.heights,face,x,z,globe.grid)
    tile.mesh=new T.Mesh(geometry(data),material)
    tile.mesh.userData.center=new T.Vector3().fromArray(data.center)
    tile.mesh.renderOrder=-5
    tile.data=undefined
    group.add(tile.mesh)
  }
  const origin=new T.Vector3()
  function update(visible:boolean,stream:boolean){
    group.visible=visible
    if(!stream){
      if(tiles.size)clear()
      return
    }
    const {face,x,z}=tileAt(globe.up,globe.grid)
    const id=key(face,x,z)
    if(id!==current){
      current=id
      const next=new Map<string,Patch>()
      for(const tile of nearby(globe.up,globe.grid).slice(0,25)){
        const k=key(tile.face,tile.x,tile.z)
        next.set(k,tiles.get(k)??tile)
        tiles.delete(k)
      }
      tiles.forEach(release)
      tiles.clear()
      next.forEach((v,k)=>tiles.set(k,v))
      request()
    }
    const center=tiles.get(id)!
    if(visible&&!center.mesh)attach(center)
    // Upload at most one neighbour per frame, even after rapid time jumps.
    for(const tile of tiles.values()){
      if(!tile.mesh&&(tile.data||failed)){attach(tile);break}
    }
    if(!visible)return
    mistVeil.visible=activeKind>=4
    mistVeil.quaternion.copy(globe.frame)
    origin.copy(globe.up).multiplyScalar(globe.grid.r)
    for(const tile of tiles.values()){
      if(tile.mesh)tile.mesh.position.subVectors(tile.mesh.userData.center,origin)
    }
    material.uniforms.shipXZ.value.set(origin.x+.41*origin.y,origin.z-.32*origin.y)
  }
  const orient=(frame:T.Quaternion)=>globe.orient(frame)
  return {group,material,update,clear,begin,orient,ground,get count(){return tiles.size}}
}
