// Positions in ship units (10 metres). Each 16 km tile shares its border
// vertices with its neighbours. Only the launch area needs metre spacing.
export const segments=96, tileSize=1600, stride=segments+1
export const tileIndex=(x:number)=>Math.floor(x/tileSize+.5)
export function coordinate(tile:number,i:number){
  const n=tile*segments+i-segments/2
  if(Math.abs(n)>=segments/2)return n*tileSize/segments
  const t=Math.abs(n)/(segments/2)
  return Math.fround(Math.sign(n)*tileSize*.5*(.035*t+.965*t*t*(2-t)))
}
export const axis=Float32Array.from({length:stride},(_,i)=>coordinate(0,i))
function smooth(t:number){
  const u=Math.min(1,Math.max(0,t))
  return u*u*(3-2*u)
}

// Identical noise in the worker and the synchronous contact fallback.
export function noiseField(pixels:Uint8Array){
  const at=(x:number,y:number,c:number)=>pixels[2*((x&255)+256*(y&255))+c]
  function noise(x:number,y:number,z:number){
    const i=Math.floor(x),j=Math.floor(y),k=Math.floor(z)
    const a=smooth(x-i),b=smooth(y-j),c=smooth(z-k)
    const u=i+37*k,v=j+17*k
    function slice(channel:number){
      return (at(u,v,channel)*(1-a)+at(u+1,v,channel)*a)*(1-b)
        +(at(u,v+1,channel)*(1-a)+at(u+1,v+1,channel)*a)*b
    }
    return (slice(0)*(1-c)+slice(1)*c)/255
  }
  function fbm(x:number,y:number,z:number,octaves=6){
    let value=0,amp=.54
    for(let i=0;i<octaves;i++){
      value+=amp*noise(x,y,z)
      const prev=x
      x=y*2.08+3.1;y=z*2.08-1.7;z=prev*2.08+5.3
      amp*=.49
    }
    return value
  }
  return {noise,fbm}
}

// Terraced canyon wall: a smooth fall from the rim (t=0) to the flat floor
// (t=1) broken into `steps` broad benches so the mesh dips gently into each
// tread. Three or four benches read as stacked evaporite beds without the
// explicit step being lost to interpolation.
function bench(t:number,steps:number){
  const u=Math.min(1,Math.max(0,t))*steps,i=Math.floor(u),f=u-i
  return (i+smooth(f))/steps
}
function band(r:number,lo:number,hi:number){
  if(r<=lo)return 0
  const t=Math.min(1,(r-lo)/(hi-lo))
  return bench(t,4)
}

// Winding canyon with a flat floor and benches; returns 0..1 depth.
function canyon(across:number,along:number,centre:number,slope:number,floorHalf:number,wall:number,steps:number){
  const dist=Math.abs(across-centre)/Math.sqrt(1+slope*slope)
  const reach=floorHalf+wall
  if(dist>=reach)return 0
  if(dist<=floorHalf)return 1
  const t=Math.min(1,Math.max(0,(dist-floorHalf)/wall))
  return bench(1-t,steps)
}

export function makeElevation(pixels:Uint8Array){
  const {noise,fbm}=noiseField(pixels)
  // Continuous 2D noise: the shared 3D field jumps where its integer z slice
  // changes, which is harmless for broad ridges but not for cut canyon walls.
  const f2=(x:number,y:number,z:number,octaves=4)=>{
    let value=0,amp=.54
    for(let i=0;i<octaves;i++){
      value+=amp*noise(x,y,z)
      const prev=x
      x=y*2.03+3.1;y=prev*2.03-1.7
      amp*=.49
    }
    return value
  }
  return (east:number,south:number)=>{
    const d=Math.hypot(east,south),x=east*.00175,y=south*.00175
    const bed=fbm(x,y,9),offset=bed*.57
    const cliff=1-Math.abs(2*fbm(x*.78+offset,y*.78+offset,9*.78+offset)-1)
    const ridge=smooth((bed-.39)/.37)*cliff*cliff
    // Stationary slices keep the fine relief continuous (the third coordinate
    // of the shared 3D field otherwise jumps across integer boundaries).
    const rough=fbm(x*26+bed*3,y*26+bed*3,234.5)
    const relief=(ridge*324+(rough-.48)*22)*smooth((d-80)/1310)
      +(rough-.45)*4*smooth((d-8)/87)
      +(noise(x*153,y*153,1377)-.5)*.49*smooth((d-4)/20)
    // A broad glacial channel cuts across the mountains north of the salt pan.
    const river=east-135*Math.sin(south*.0018)-430*Math.sin(south*.00032)
    const cut=smooth((-south-1200)/1300)*(1-smooth((Math.abs(river)-65)/290))
    const base=relief*(1-.89*cut)-cut*(18+bed*16)
    // The launch pan stays flat and clear; canyons begin at 800 m.
    const keep=smooth((d-80)/220)
    // Two hero canyons frame the pad: one winding across the plain east of
    // it, one crossing the approach to the north. Both widen into the pan
    // rather than tapering to a point, so their floors read from the air.
    // A third runs ahead of the pad to the south so the first flight on W
    // meets a canyon after a few seconds.
    const eastLine=236+58*Math.sin(south*.0038+.6)+22*Math.sin(south*.0091-.4)
    const eastSlope=58*.0038*Math.cos(south*.0038+.6)+22*.0091*Math.cos(south*.0091-.4)
    const eastW=28+11*f2(south*.0021+4.3,7.7,19,3)
    const eastD=canyon(east,south,eastLine,eastSlope,eastW,eastW*2.3,3)
    const northLine=-330+.42*(east-140)+42*Math.sin(east*.0052+1.3)
    const northSlope=.42+42*.0052*Math.cos(east*.0052+1.3)
    const northW=26+10*f2(east*.0027-2.1,3.9,29,3)
    const northD=canyon(south,east,northLine,northSlope,northW,northW*2.3,3)
    const southLine=330-.35*(east-40)+36*Math.sin(east*.0049+.4)
    const southSlope=-.35+36*.0049*Math.cos(east*.0049+.4)
    const southW=28+11*f2(east*.0029+1.7,2.1,41,3)
    const southD=canyon(south,east,southLine,southSlope,southW,southW*2.3,3)
    // Depth varies along each floor, deepest as a broad basin near the pad.
    const eastDepth=eastD*(26+8*Math.sin(south*.0047+.9)+6*f2(south*.0023+1.1,4.4,23,3))
    const northDepth=northD*(25+8*Math.sin(east*.0047+2.1)+6*f2(east*.0031+2.7,6.2,31,3))
    const southDepth=southD*(26+8*Math.sin(east*.0043+.5)+6*f2(east*.0033-1.4,5.1,47,3))
    const heroAlong=Math.max(eastD,northD,southD)
    const heroDepth=Math.max(eastDepth,northDepth,southDepth)
    // The wider wash network: sinuous salt canyons cut into the crust. The
    // continuous 2D field keeps the walls smooth at the tile mesh spacing.
    const warp=bed*.55+(rough-.5)*.16
    const cx=x*.9+warp,cy=y*.9+warp
    const dMajor=Math.abs(2*f2(cx,cy,53,4)-1)
    const dBranch=Math.abs(2*f2(cx*2.2+1.7,cy*2.2-3.4,97,3)-1)*1.25
    const dRill=Math.abs(2*f2(cx*5.8-1.1,cy*5.8+2.3,131,3)-1)*1.85
    const dAny=Math.min(dMajor,dBranch,dRill)
    const net=smooth((.15-dAny)/.14)*(dAny<.15?1:0)
    const netB=bench(net,3)
    const ground=1-.36*cut
    const netDepth=netB*(22+8*f2(x*.8-2.6,y*.8+1.4,71,3))*keep*ground*(.72+.42*smooth((bed-.22)/.42))
    // Sastrugi: low wind-parallel ribs (2D so they stay continuous) shape the
    // crust outside the floors; the amplitude is small against the cliffs.
    const windX=east*.71+south*.7,windY=-east*.7+south*.71
    const sastrugi=f2(windX*.0045,windY*.024,311,2)-.5
    const depth=Math.min(1,Math.max(heroAlong,net))
    const crust=keep*(1-depth)*(sastrugi*1.8+(rough-.5)*1.3)*(.42+.58*smooth((bed-.3)/.35))
    // A few shallow dry rills break the crust of the pan around the pad.
    const groove=dRill<.035?1-smooth((dRill-.008)/.027):0
    return Math.fround(base+crust-groove*3.0*(1-depth)*keep-Math.max(heroDepth*keep,netDepth))
  }
}

export type Elevation=ReturnType<typeof makeElevation>
export function bakeTile(sample:Elevation,x:number,z:number){
  const heights=new Float32Array(stride*stride)
  for(let j=0;j<stride;j++)for(let i=0;i<stride;i++){
    heights[j*stride+i]=sample(coordinate(x,i),coordinate(z,j))
  }
  return heights
}

function cell(x:number,tile:number){
  if(tile!==0)return Math.max(0,Math.min(segments-1,Math.floor((x/tileSize-tile+.5)*segments)))

  let lo=0,hi=segments
  while(hi-lo>1){
    const mid=(lo+hi)>>1
    if(axis[mid]<=x)lo=mid
    else hi=mid
  }
  return lo
}

// PlaneGeometry splits each quad along the NE–SW diagonal. Interpolate
// the actual triangle, not a bilinear surface that can cut through ridges.
export function groundAt(heights:Float32Array|undefined,eastMetres:number,northMetres:number,sample?:Elevation){
  const x=eastMetres/10,z=-northMetres/10
  if(!Number.isFinite(x+z))return null
  const tx=tileIndex(x),tz=tileIndex(z)
  const i=cell(x,tx),j=cell(z,tz),k=i+j*stride
  const x0=coordinate(tx,i),x1=coordinate(tx,i+1),z0=coordinate(tz,j),z1=coordinate(tz,j+1)
  const dx=x1-x0,dz=z1-z0,u=(x-x0)/dx,v=(z-z0)/dz
  const a=heights?heights[k]:sample!(x0,z0),b=heights?heights[k+1]:sample!(x1,z0)
  const c=heights?heights[k+stride]:sample!(x0,z1),d=heights?heights[k+stride+1]:sample!(x1,z1)
  const first=u+v<=1
  const h=first?a+(b-a)*u+(c-a)*v:d+(c-d)*(1-u)+(b-d)*(1-v)
  const east=(first?a-b:c-d)/dx,north=(first?c-a:d-b)/dz
  const n=Math.hypot(east,north,1)
  return {metres:h*10,normal:{east:east/n,north:north/n,up:1/n}}
}
