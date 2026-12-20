import { MathUtils as M, Vector3 as V } from 'three'
import { moons, moonPosition, type Orrery } from './system.ts'
import { MASS } from './scale.ts'

export const ringAxis=new V(-.25,1,-.32).normalize()
const ray=new V(),offset=new V(),moon=new V(),hit=new V(),u=new V(),v=new V()
const samples=Array.from({length:36},(_,i)=>{
  const a=i*2.39996323
  return {x:Math.cos(a),y:Math.sin(a),r:Math.sqrt((i+.5)/36)}
})

// Fraction of a small patch of the emitting surface eclipsed by a sphere.
function visible(p:V,center:V,radius:number,range:number,spread:number){
  offset.subVectors(center,p)
  const along=offset.dot(ray)
  if(along<=0||along>=range)return 1
  const gap=Math.sqrt(Math.max(0,offset.lengthSq()-along*along))-radius
  const blur=Math.min(radius,along*spread)
  return M.smoothstep(gap,-blur,blur)
}

// Sample the bright annulus or the projected stellar disc in world space.
// Straight shadow rays approximate the distant disc outside the lensing region.
export function illumination(p:V,system:Orrery,pole:V,stellar:boolean){
  const bodies=system.bodies,star=bodies[5],lyra=bodies[1]
  const distance=stellar?p.distanceTo(star.p):p.length()
  if(distance<(stellar?star.radius:8*MASS))return 1
  const nearLyra=!stellar&&p.distanceToSquared(lyra.p)<180**2
  const axis=stellar?offset.subVectors(star.p,p).normalize():pole
  u.set(Math.abs(axis.y)>.9?1:0,Math.abs(axis.y)>.9?0:1,0).cross(axis).normalize()
  v.crossVectors(axis,u)
  let sum=0
  for(const s of samples){
    const size=stellar?star.radius*s.r:MASS*(3+2.6*s.r*s.r)
    ray.copy(p).negate().addScaledVector(u,size*s.x).addScaledVector(v,size*s.y)
    if(stellar)ray.add(star.p)
    const range=ray.length()
    ray.divideScalar(range)
    const spread=(stellar?star.radius*.25:MASS*.94)/range
    let light=1
    for(const body of bodies){
      if(body!==star&&body.radius>0)light*=visible(p,body.p,body.radius,range,spread)
    }
    if(nearLyra&&light>0){
      for(const m of moons)light*=visible(p,moonPosition(m,system.time,moon,lyra.p),m.r,range,spread)
      const tilt=ray.dot(ringAxis)
      if(Math.abs(tilt)>.0001){
        const t=offset.subVectors(lyra.p,p).dot(ringAxis)/tilt
        if(t>0&&t<range){
          const r=hit.copy(ray).multiplyScalar(t).sub(offset).length()/lyra.radius
          const mask=M.smoothstep(r,1.23,1.43)*(1-M.smoothstep(r,2.07,2.25))*
            M.smoothstep(Math.abs(r-1.7125),.081,.09)*M.smoothstep(Math.abs(r-1.84),.014,.024)*
            M.smoothstep(Math.abs(r-1.99),.003,.009)
          light*=Math.exp(-2.8*mask*M.smoothstep(t,0,.4)/Math.abs(tilt))
        }
      }
    }
    sum+=light
  }
  return sum/samples.length
}
