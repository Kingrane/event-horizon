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

export function makeElevation(pixels:Uint8Array){
  const {noise,fbm}=noiseField(pixels)
  return (east:number,south:number)=>{
    const d=Math.hypot(east,south),x=east*.00175,y=south*.00175
    const bed=fbm(x,y,9),offset=bed*.57
    const cliff=1-Math.abs(2*fbm(x*.78+offset,y*.78+offset,9*.78+offset)-1)
    const ridge=smooth((bed-.39)/.37)*cliff*cliff
    const rough=fbm(x*26+bed*3,y*26+bed*3,234+bed*3)
    const relief=(ridge*324+(rough-.48)*22)*smooth((d-80)/1310)
      +(rough-.45)*4*smooth((d-8)/87)
      +(noise(x*153,y*153,1377)-.5)*.49*smooth((d-4)/20)
    // A broad glacial channel cuts across the mountains north of the salt pan.
    const river=east-135*Math.sin(south*.0018)-430*Math.sin(south*.00032)
    const cut=smooth((-south-1200)/1300)*(1-smooth((Math.abs(river)-65)/290))
    return Math.fround(relief*(1-.89*cut)-cut*(18+bed*16))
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
