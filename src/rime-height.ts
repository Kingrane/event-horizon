// Local grid in ship units (10 metres). Row zero lies north (-Z).
export const segments=336
const stride=segments+1
export const axis=Float32Array.from({length:stride},(_,i)=>{
  const u=i/segments*2-1
  return Math.sign(u)*12*Math.expm1(Math.abs(u)*6.45)
})
function smooth(t:number){
  const u=Math.min(1,Math.max(0,t))
  return u*u*(3-2*u)
}

// Same lattice, channel packing and octave rotation as noise.glsl. Bake
// once in the sky worker so collisions and the GPU use identical vertices.
export function bakeBasin(pixels:Uint8Array){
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
  function fbm(x:number,y:number,z:number){
    let value=0,amp=.54
    for(let i=0;i<6;i++){
      value+=amp*noise(x,y,z)
      const prev=x
      x=y*2.08+3.1;y=z*2.08-1.7;z=prev*2.08+5.3
      amp*=.49
    }
    return value
  }
  return Float32Array.from({length:stride*stride},(_,i)=>{
    const east=axis[i%stride],south=axis[Math.floor(i/stride)]
    const d=Math.hypot(east,south),x=east*.00175,y=south*.00175
    const bed=fbm(x,y,9),offset=bed*.57
    const cliff=1-Math.abs(2*fbm(x*.78+offset,y*.78+offset,9*.78+offset)-1)
    const ridge=smooth((bed-.39)/.37)*cliff*cliff
    const rough=fbm(x*26+bed*3,y*26+bed*3,234+bed*3)
    return (ridge*324+(rough-.48)*22)*smooth((d-80)/1310)
      +(rough-.45)*4*smooth((d-8)/87)
      +(noise(x*153,y*153,1377)-.5)*.49*smooth((d-4)/20)
  })
}

function cell(x:number){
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
export function groundAt(heights:Float32Array,eastMetres:number,northMetres:number){
  const x=eastMetres/10,z=-northMetres/10
  if(!Number.isFinite(x+z)||Math.hypot(x,z)>=7400)return null
  const i=cell(x),j=cell(z),k=i+j*stride
  const dx=axis[i+1]-axis[i],dz=axis[j+1]-axis[j]
  const u=(x-axis[i])/dx,v=(z-axis[j])/dz
  const a=heights[k],b=heights[k+1],c=heights[k+stride],d=heights[k+stride+1]
  const first=u+v<=1
  const h=first?a+(b-a)*u+(c-a)*v:d+(c-d)*(1-u)+(b-d)*(1-v)
  const east=(first?a-b:c-d)/dx,north=(first?c-a:d-b)/dz
  const n=Math.hypot(east,north,1)
  return {metres:h*10,normal:{east:east/n,north:north/n,up:1/n}}
}
