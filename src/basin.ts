import * as T from 'three'
import {makeGrove} from './vela.ts'
import {bakeTile,segments,tileSize} from './rime-height.ts'
import {makeRegion,makeSurfaceElevation,surfaceKindForId} from './surface-profiles.ts'
import {Globe,nearby,tileAt,project} from './globe.ts'
import {patchData,ridgeSegments,ridgeSize,ridgePitch,type PatchData} from './globe-mesh.ts'
import noise from './noise.glsl?raw'
import surfaceRime from './surface-rime.glsl?raw'
import surfaceOchre from './surface-ochre.glsl?raw'
import surfacePrism from './surface-prism.glsl?raw'
import surfaceNix from './surface-nix.glsl?raw'
import surfaceSelen from './surface-selen.glsl?raw'

function indexGrid(n:number){
  const indices=new Uint16Array(n*n*6)
  for(let z=0,k=0;z<n;z++)for(let x=0;x<n;x++){
    const a=z*(n+1)+x,b=a+n+1
    indices[k++]=a;indices[k++]=b;indices[k++]=a+1
    indices[k++]=b;indices[k++]=b+1;indices[k++]=a+1
  }
  return indices
}
const closeIndices=indexGrid(segments),ridgeIndices=indexGrid(ridgeSegments)
function geometry(data:PatchData,regional=false){
  const grid=new T.BufferGeometry()
  grid.setAttribute('position',new T.BufferAttribute(data.positions,3))
  grid.setAttribute('normal',new T.BufferAttribute(data.normals,3))
  grid.setAttribute('pattern',new T.BufferAttribute(data.pattern,3))
  grid.setIndex(new T.BufferAttribute(regional?ridgeIndices:closeIndices,1))
  return grid
}

export function makeSaltBasin(grain:T.DataTexture,worker:Worker){
  const pixels=grain.image.data as Uint8Array
  let activeKind=0,globe:Globe
  const horizonPixels=new Uint8Array(ridgeSize*ridgeSize)
  const horizonMap=new T.DataTexture(horizonPixels,ridgeSize,ridgeSize,T.RedFormat)
  horizonMap.unpackAlignment=1
  horizonMap.magFilter=horizonMap.minFilter=T.LinearFilter
  horizonMap.needsUpdate=true
  const material=new T.ShaderMaterial({
    uniforms:{nixStencil:{value:null},nixFrame:{value:new T.Matrix3()},nixOrigin:{value:new T.Vector3()},nixMotion:{value:1},nixRange:{value:0},cloudShade:{value:1},regional:{value:0},horizonMap:{value:horizonMap},
      mapFrame:{value:new T.Matrix3()},mapReady:{value:0},toLocal:{value:new T.Matrix3()},shipXZ:{value:new T.Vector2()},grain:{value:grain},lightDir:{value:new T.Vector3()},blend:{value:0},height:{value:0},kind:{value:0},time:{value:0}},
    side:T.DoubleSide,transparent:true,
    vertexShader:`
      attribute vec3 pattern;
      uniform mat3 toLocal,mapFrame;
      uniform sampler2D horizonMap;
      uniform vec3 lightDir;
      uniform float regional,mapReady;
      varying float sunVisibility,mapEdge;
      // Horizon tracing per vertex. A handful of taps spans 0.9 to 22 km.
      float visibility(vec2 uv,vec2 stepUV,float elevation){
        float shade=0.;
        float t=90.;
        for(int i=0;i<8;i++){
          vec2 probe=uv+stepUV*t;
          if(any(greaterThan(abs(probe-.5),vec2(.495))))break;
          float dh=textureLod(horizonMap,probe,0.).r*510.-90.-elevation;
          shade=max(shade,smoothstep(.018,.09,(dh-13.)/t-lightDir.y));
          t*=1.6;
        }
        return 1.-shade*.82;
      }
      varying vec3 local,slope,relative;
      void main(){
        local=pattern;
        relative=toLocal*(modelMatrix*vec4(position,1.)).xyz;
        slope=toLocal*mat3(modelMatrix)*normal;
        vec2 uv=(mapFrame*vec3(relative.xz,1.)).xy;
        mapEdge=max(abs(uv.x-.5),abs(uv.y-.5));
        sunVisibility=1.;
        if(mapReady>.5 && lightDir.y>-.08 && lightDir.y<.74){
          vec2 ray=(mapFrame*vec3(lightDir.xz,0.)).xy;
          sunVisibility=visibility(uv,ray,pattern.y);
        }
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
        // Reserve the far end of the depth interval for the coarse surface,
        // keeping higher-resolution triangles in front throughout the overlap.
        if(regional>.5)gl_Position.z=mix(gl_Position.z,gl_Position.w,.16);
      }`,
    fragmentShader:noise+`
      varying vec3 local,slope,relative;
      uniform vec3 lightDir;
      varying float sunVisibility,mapEdge;
      uniform float blend,height,kind,time,regional,cloudShade,mapReady;
      float detailMask(float d){
        return (1.-smoothstep(1450.,2960.,d))*(1.-mapReady*smoothstep(600.,3050.,-relative.y));
      }
      vec4 terrainColor(vec3 col,float d){
        float day=smoothstep(-.16,.19,lightDir.y);
        vec3 shadow=mix(vec3(.047,.094,.21),vec3(1.),day);
        // Keep molten valleys emissive through the night.
        if(abs(kind-1.)<.5)shadow=mix(vec3(1.),shadow,smoothstep(.4,6.,local.y));
        vec3 dusk=vec3(.18,.062,.015)*exp(-abs(lightDir.y)*13.)*smoothstep(100.,2300.,d);
        float opacity=detailMask(d);
        if(regional>.5){
          opacity=(1.-smoothstep(.40,.49,mapEdge))*(1.-smoothstep(6300.,8150.,d));
        }
        return vec4(col*shadow+dusk,blend*opacity);
      }
      struct SurfaceIn {
        vec3 local; vec3 relative; vec3 n; vec3 slope; vec3 lightDir; vec2 groundOffset;
        float salt; float grit; float vein; float fracture; float width; float detailWeight;
        float height; float shadow; float haze; float d;
      };
    `+surfaceRime+surfaceOchre+surfacePrism+surfaceSelen+surfaceNix+`
      uniform vec2 shipXZ;
      void main(){
        float d=length(relative.xz);
        if(regional>.5){
          if(mapEdge>=.49 || d>=8150. || detailMask(d)>.999)discard;
        }else if(d>=2960. || (mapReady>.5 && relative.y< -3050.))discard;
        vec3 n=normalize(cross(dFdx(relative),dFdy(relative)));
        if(n.y<0.)n=-n;
        n=normalize(mix(n,slope,.78));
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
        shadow*=sunVisibility*cloudShade;
        float haze=1.-exp(-d*.00021);
        SurfaceIn si;
        si.local=local; si.relative=relative; si.n=n; si.slope=slope; si.lightDir=lightDir; si.groundOffset=groundOffset;
        si.salt=salt; si.grit=grit; si.vein=vein; si.fracture=fracture; si.width=width; si.detailWeight=detailWeight;
        si.height=height; si.shadow=shadow; si.haze=haze; si.d=d;
        vec3 col;
        if(kind<.5){
          gl_FragColor=shadeRime(si);
          return;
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
        }else if(kind<3.5||kind>12.5){
          // Nereid: alpine-meadow islands, crisp scree/rock faces, patchy snow peaks,
          // wet pebble shore, low valley mist and golden sunset lagoon reflections.
          float waterMask=1.-smoothstep(.06,1.05,local.y);
          float wetRim=smoothstep(.05,.65,local.y)*(1.-smoothstep(.85,3.4,local.y));
          float sandMask=smoothstep(.35,2.6,local.y)*(1.-smoothstep(4.2,11.5,local.y));
          float steep=smoothstep(.05,.38,1.-n.y);
          vec3 landCol=mix(vec3(.026,.087,.044),vec3(.135,.22,.115),salt);
          float turfAA=1.-smoothstep(.18,1.9,length(fwidth(local)));
          vec3 microN=n;
          if(kind<3.5){
            // Multi-scale moss, alpine grass, slate rock & patchy snow breakup (matches target)
            float meadowPatch=fbm(local*vec3(.009,.02,.009)+vec3(1.7,0.,-3.1));
            float turf=noise3(local*vec3(.55,.4,.55))*.52+noise3(local*vec3(1.85,.6,1.85))*.32+noise3(local*vec3(4.6,.9,4.6))*.16;
            float pebble=noise3(local*vec3(3.1,.8,3.1)+salt*2.2);
            vec3 valley=vec3(.036,.058,.028);
            vec3 moss=vec3(.076,.106,.042);
            vec3 dryGold=vec3(.145,.132,.068);
            landCol=mix(valley,moss,smoothstep(.24,.72,meadowPatch+.28*(salt-.5)));
            landCol=mix(landCol,dryGold,smoothstep(.52,.86,meadowPatch+(turf-.5)*.45)*.46);
            landCol*=1.+.52*turfAA*(turf-.5);
            // Crisp dark-slate rocky scree & cliffs on steeper ridges and upper flanks
            vec3 rockDark=vec3(.085,.082,.088);
            vec3 rockMid=vec3(.19,.175,.162);
            float strata=noise3(vec3(local.xz*.035,local.y*.26+salt*1.4));
            vec3 rockCol=mix(rockDark,rockMid,smoothstep(.28,.78,strata*.6+salt*.4));
            rockCol*=.78+.48*turfAA*(pebble-.2);
            float rockMask=clamp(max(steep,smoothstep(68.,165.,local.y+(salt-.5)*42.)),0.,1.);
            landCol=mix(landCol,rockCol,rockMask);
            // Natural patchy snow pockets on high peaks (breakup by slope & noise)
            float snowNoise=fbm(local*vec3(.018,.04,.018)+vec3(-2.3,0.,4.1));
            float snowHeight=smoothstep(105.,195.,local.y+(snowNoise-.45)*72.);
            float snowMask=snowHeight*(1.-smoothstep(.12,.38,1.-n.y))*smoothstep(.34,.64,snowNoise+.12);
            landCol=mix(landCol,vec3(.78,.83,.89),snowMask*.92);
            // Wet dark pebble shingle rim along the lagoon shoreline
            vec3 shingle=mix(vec3(.055,.052,.048),vec3(.15,.135,.118),pebble)*(.72+.4*turfAA);
            landCol=mix(landCol,shingle,sandMask*.78);
            landCol*=1.-.42*wetRim;
            // Subtle fwidth-filtered micro-bump normal so foreground grass/pebbles catch sunlight!
            vec3 bump=vec3(turf-.5,0.,pebble-.5);
            microN=normalize(n+bump*turfAA*mix(.28,.48,rockMask));
          }else{
            landCol=mix(landCol,vec3(.19,.174,.159)*(.64+.62*salt),max(steep,smoothstep(85.,225.,local.y)));
            landCol=mix(landCol,vec3(.77,.85,.89),smoothstep(192.,265.,local.y+salt*33.)*(1.-steep));
            landCol=mix(landCol,vec3(.42,.37,.27),sandMask*.85);
          }
          if(kind>12.5){
            float wet=1.-smoothstep(7.,32.,local.y);
            vec3 moss=mix(vec3(.021,.068,.025),vec3(.21,.32,.067),smoothstep(.26,.79,salt));
            moss=mix(moss,vec3(.37,.087,.025),smoothstep(.52,.72,noise3(local*.011+salt*.4)));
            landCol=mix(moss,vec3(.18,.13,.09)*(.5+salt),steep);
            landCol*=1.-.39*wet;
          }
          vec3 crag=vec3(salt-.5,0.,grit-.5);
          float facing=max(0.,dot(normalize(microN+crag*(kind<3.5?.16:.33)),lightDir));
          landCol*=(kind<3.5?.90+.20*smoothstep(.22,.74,salt+grit*.13):.72+.56*smoothstep(.22,.74,salt+grit*.13));
          float duskLand=exp(-abs(lightDir.y+.012)*9.8);
          float dayLand=smoothstep(-.116,.23,lightDir.y);
          vec3 landAmb=kind<3.5?mix(vec3(.058,.076,.132),vec3(.145,.185,.255),dayLand)+vec3(.105,.072,.068)*duskLand:vec3(.065,.092,.13);
          vec3 sunTintL=kind<3.5?mix(vec3(1.85,.98,.48),vec3(2.4,1.95,1.45),smoothstep(.02,.30,lightDir.y)):vec3(2.4,1.95,1.45);
          vec3 viewLand=normalize(vec3(-relative.x,max(1.,-relative.y),-relative.z));
          float crestRim=kind<3.5?pow(max(0.,dot(viewLand,-lightDir)),3.5)*pow(1.-max(0.,n.y),.60)*duskLand*.42:0.;
          vec3 litLand=landCol*(.76+.48*grit)*(landAmb+sunTintL*(facing*shadow+crestRim));
          // Filter out unresolved chop, broadening the reflected stellar disc
          // instead of flashing isolated pixels along the far horizon.
          vec2 uv=local.xz;
          float footprintM=length(fwidth(uv));
          float ripples=1.-smoothstep(.5,8.,footprintM);
          float swell=1.-smoothstep(5.,58.,footprintM);
          vec2 waves=vec2(0.);
          if(swell>.001){
            waves=swell*(vec2(noise3(vec3(uv*vec2(.014,.056),time*.20)),
                              noise3(vec3(uv*vec2(.043,.018),-time*.18)))-.5)*.136;
            if(ripples>.001)
              waves+=ripples*(vec2(noise3(vec3(uv*.31,time*.52)),
                                  noise3(vec3(uv*.24,-time*.39)))-.5)*.096;
          }
          if(kind>12.5&&ripples>.001){
            vec2 flow=uv+waves*2.9;
            vec2 capillary=vec2(noise3(vec3(flow*vec2(.73,1.56),time*.84)),
                                noise3(vec3(flow*vec2(1.63,.43),-time*.62)));
            waves+=ripples*(capillary-.5)*.084;
          }
          vec3 waveN=normalize(vec3(waves.x,1.,waves.y));
          vec3 eye=normalize(vec3(-relative.x,max(1.,-relative.y),-relative.z));
          float fresnel=.035+.965*pow(1.-clamp(dot(waveN,eye),0.,1.),4.5);
          float spec=pow(max(0.,dot(reflect(-lightDir,waveN),eye)),120.+420.*swell);
          float broadGlint=pow(max(0.,dot(reflect(-lightDir,waveN),eye)),24.);
          float twilight=smoothstep(-.07,.2,lightDir.y);
          vec3 sunTint=kind<3.5?mix(vec3(1.,.64,.26),vec3(1.,.94,.76),twilight):mix(vec3(1.,.44,.14),vec3(1.,.94,.76),twilight);
          vec3 reflected=kind<3.5?
            mix(mix(vec3(.13,.11,.15),vec3(.05,.08,.16),eye.y),mix(vec3(.20,.26,.36),vec3(.08,.18,.32),eye.y),twilight)+
              sunTint*pow(max(0.,dot(normalize(vec3(relative.x,0.,relative.z)),normalize(vec3(lightDir.x,0.,lightDir.z)))),6.)*duskLand*.32:
            mix(vec3(.29,.33,.41),vec3(.105,.235,.41),eye.y)*(.4+.6*twilight);
          vec3 sea=kind<3.5?
            mix(vec3(.004,.016,.032),vec3(.014,.092,.114),smoothstep(.22,.82,salt)):
            mix(vec3(.004,.032,.069),vec3(.024,.225,.239),smoothstep(.23,.82,salt));
          vec3 litWater=mix(sea*(.20+1.35*max(.08,lightDir.y)*shadow),reflected,fresnel*.84);
          litWater+=sunTint*(spec*(3.2+4.2*swell)+broadGlint*(kind<3.5?.34:0.))*shadow*smoothstep(-.035,.065,lightDir.y);
          litWater+=vec3(.32,.40,.42)*smoothstep(.05,.22,local.y)*(1.-smoothstep(.24,.56,local.y))*(.35+.65*salt)*(kind<3.5?.42:1.);
          if(kind>12.5){
            litWater*=vec3(.47,.79,.63);
            float glimmer=pow(max(0.,dot(reflect(-lightDir,waveN),eye)),80.);
            litWater+=sunTint*glimmer*.30*shadow*smoothstep(-.04,.10,lightDir.y);
            // Tide pools and bands of phosphorescent plankton at night.
            float bloom=smoothstep(.57,.74,salt+.075*cos(1.5*time+local.x*.15+local.z*.042));
            litWater+=vec3(.012,.43,.32)*bloom*(1.-smoothstep(-.25,.12,lightDir.y));
          }
          col=mix(litLand,litWater,waterMask);
          if(kind<3.5){
            // Sync aerial haze cleanly to nereid.glsl's soft atmosphere + low misty valley fog ribbons
            float dSky=smoothstep(-.116,.23,lightDir.y);
            float dDusk=exp(-abs(lightDir.y+.012)*9.8);
            vec3 hCol=mix(mix(vec3(.052,.058,.112),vec3(.26,.19,.24),dDusk),vec3(.20,.37,.56),smoothstep(.08,.36,lightDir.y));
            float fwdGlow=pow(max(0.,dot(normalize(relative),lightDir)),5.);
            hCol+=vec3(.68,.30,.14)*dDusk*fwdGlow*.68;
            float mistNoise=.55+.45*noise3(local*vec3(.0045,.01,.0045)+vec3(time*.012,0.,0.));
            float valleyMist=exp(-max(0.,local.y-2.)*.042)*smoothstep(240.,1350.,d)*mistNoise*.42;
            vec3 mistCol=mix(vec3(.16,.17,.24),vec3(.52,.38,.36),dDusk*.7)*(.45+.55*dSky);
            col=mix(col,mistCol,clamp(valleyMist,0.,.55));
            float nHaze=1.-exp(-d*.00023);
            col=mix(col,hCol,nHaze*.84);
            float op=detailMask(d);
            if(regional>.5)op=(1.-smoothstep(.40,.49,mapEdge))*(1.-smoothstep(6300.,8150.,d));
            gl_FragColor=vec4(col,blend*op);
            return;
          }
          col=mix(col,vec3(.19,.31,.466),haze*.73);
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
          gl_FragColor=shadeNix(si);
          return;
        }else if(kind>7.5&&kind<8.5){
          gl_FragColor=shadePrism(si);
          return;
        }else if(kind>8.5&&kind<11.5){
          // Lyra moons (Vesta/Thallo/Eira)
          vec3 a=vec3(.14,.18,.24), b=vec3(.56,.62,.70), hz=vec3(.08,.11,.16);
          if(kind>9.5&&kind<10.5){a=vec3(.14,.09,.06);b=vec3(.52,.36,.23);hz=vec3(.12,.08,.05);}
          else if(kind>10.5&&kind<11.5){a=vec3(.045,.05,.06);b=vec3(.22,.25,.29);hz=vec3(.05,.06,.08);}
          vec3 rego=mix(a,b,salt*.7+grit*.3);
          float facing=max(0.,dot(n,lightDir));
          col=rego*(.72+.55*grit)*(vec3(.045,.055,.075)+vec3(2.2,1.88,1.45)*facing*shadow);
          col=mix(col,hz,haze*.32);
        }else if(kind>11.5){
          gl_FragColor=shadeSelen(si);
          return;
        }else{
          gl_FragColor=shadeOchre(si);
          return;
        }
        gl_FragColor=terrainColor(col,d);
      }`
  })
  // Reuse the compiled program and all mutable uniforms in both layers.
  const ridgeMaterial=new T.ShaderMaterial({
    vertexShader:material.vertexShader,fragmentShader:material.fragmentShader,
    uniforms:{...material.uniforms,regional:{value:1}},side:T.FrontSide,transparent:true
  })
  material.addEventListener('dispose',()=>{ridgeMaterial.dispose();horizonMap.dispose()})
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
  let ridges:Patch|undefined
  let current='',epoch=0,failed=false,requesting=false
  const key=(face:number,x:number,z:number)=>face+','+x+','+z
  const lookup=(face:number,x:number,z:number)=>tiles.get(key(face,x,z))?.heights
  const ground=(east:number,north:number)=>globe.ground(east,north,lookup)
  function request(){
    if(failed||requesting)return
    const centre=tiles.get(current)
    const solid=activeKind<4||activeKind>6
    if(centre?.heights&&solid&&(!ridges||key(ridges.face,ridges.x,ridges.z)!==current)){
      const {x,z,face}=centre
      requesting=true
      worker.postMessage({x,z,face,grid:globe.grid,epoch,kind:activeKind,regional:true})
      return
    }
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
    if(data.epoch===epoch&&data.map&&tile&&tile===tiles.get(current)){
      if(ridges)release(ridges)
      const mesh=new T.Mesh(geometry(data.patch,true),ridgeMaterial)
      mesh.userData.center=new T.Vector3().fromArray(data.patch.center)
      mesh.renderOrder=-6
      group.add(mesh)
      ridges={face:data.face,x:data.x,z:data.z,mesh}
      horizonPixels.set(data.map)
      horizonMap.needsUpdate=true
      material.uniforms.mapReady.value=1
    }else if(data.epoch===epoch&&!data.map&&tile&&!tile.heights){
      tile.heights=data.heights
      tile.data=data.patch
    }
    request()
  }
  worker.onerror=worker.onmessageerror=()=>{failed=true}
  function release(tile:Patch){
    if(tile.mesh){
      for(const child of tile.mesh.children){
        if(child instanceof T.InstancedMesh){
          child.geometry.dispose()
          child.material.dispose()
          child.dispose()
        }
      }
      group.remove(tile.mesh)
      tile.mesh.geometry.dispose()
    }
  }
  function clear(){
    if(!tiles.size)return
    epoch++
    current=''
    tiles.forEach(release)
    if(ridges)release(ridges)
    ridges=undefined
    material.uniforms.mapReady.value=0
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
    if(activeKind===13&&face===0&&x===0&&z===0)tile.mesh.add(makeGrove(tile.heights))
    tile.data=undefined
    group.add(tile.mesh)
  }
  const origin=new T.Vector3(),probe=new T.Vector3()
  // Local tangent-to-height-map Jacobian for tracing in the direction
  // of the star. Reproject around the ship, avoiding far-origin floats.
  function setHorizon(tile:Patch){
    const g=globe.grid,s=1/(ridgeSize*ridgePitch(g))
    const sample=(x:number,z:number)=>project(
      probe.set(x,g.r,z).applyQuaternion(globe.frame),tile.face,g)
    const centre=sample(0,0),east=sample(1,0),south=sample(0,1)
    material.uniforms.mapFrame.value.set(
      (east.x-centre.x)*s,(south.x-centre.x)*s,.5+(centre.x-tile.x*tileSize)*s,
      (east.z-centre.z)*s,(south.z-centre.z)*s,.5+(centre.z-tile.z*tileSize)*s,
      0,0,1)
  }
  function update(visible:boolean,stream:boolean){
    group.visible=visible
    if(!stream){
      group.visible=false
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
    mistVeil.visible=activeKind>=4&&activeKind<=6
    mistVeil.quaternion.copy(globe.frame)
    origin.copy(globe.up).multiplyScalar(globe.grid.r)
    if(ridges?.mesh){
      ridges.mesh.position.subVectors(ridges.mesh.userData.center,origin)
      setHorizon(ridges)
    }
    for(const tile of tiles.values()){
      if(tile.mesh)tile.mesh.position.subVectors(tile.mesh.userData.center,origin)
    }
    material.uniforms.shipXZ.value.set(origin.x+.41*(origin.y-globe.grid.r),origin.z-.32*(origin.y-globe.grid.r))
  }
  const orient=(frame:T.Quaternion)=>globe.orient(frame)
  return {group,material,materials:[ridgeMaterial,mistMat],update,clear,begin,orient,ground,get count(){return tiles.size}}
}
