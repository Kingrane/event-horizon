import { Vector3, MathUtils, DataTexture, FloatType, RedFormat, NearestFilter } from 'three'

// Schwarzschild radius = 1. Spherical symmetry reduces a whole frame to a fan
// of planar null geodesics. Columns cluster on both sides of the separatrix.
const columns = 1536, inner = 384, steps = 128
const dPhi = Math.PI / 48
export const criticalImpact = Math.sqrt(27) / 2

export class Lens {
  data = new Float32Array(columns * (steps + 2))
  map = new DataTexture(this.data, columns, steps + 2, RedFormat, FloatType)
  angle = 0
  private radius = 0
  constructor() {
    this.map.minFilter = this.map.magFilter = NearestFilter
  }
  // Match projection.ts for the single active navigation marker. The
  // autopilot still steers to the physical position of the moving body.
  apparent(eye:Vector3,target:Vector3,rs:number){
    const axis=eye.clone().normalize(),ray=target.clone().sub(eye)
    const side=ray.clone().addScaledVector(axis,-axis.dot(ray))
    const span=side.length()
    if(span<1e-6)return ray.normalize()
    const phi=Math.atan2(span,axis.dot(target))
    let q=Math.atan2(span,-axis.dot(ray))
    if(phi>.001){
      const onRow=phi/dPhi,j=Math.floor(onRow), invR=rs/target.length()
      const residual=(i:number)=>{
        const stop=this.data[(steps+1)*columns+i]
        if(Math.abs(stop)<=phi)return stop<0?1:-invR
        return MathUtils.lerp(this.data[j*columns+i],this.data[(j+1)*columns+i],onRow-j)-invR
      }
      let lo=0,hi=columns-1
      while(hi-lo>1){
        const mid=(lo+hi)>>1
        if(residual(mid)>0)lo=mid
        else hi=mid
      }
      const a=residual(lo),b=residual(hi)
      const x=lo+.5+MathUtils.clamp(a/Math.max(a-b,1e-9),0,1)
      const t=(x-inner)/(x<inner?inner:columns-inner)
      const angle=this.angle*(x<inner?1-t*t:Math.exp(Math.log(Math.PI/this.angle)*t*t))
      q=MathUtils.lerp(q,angle,MathUtils.smoothstep(phi,.001,.012))
    }
    const factor=1+.53*(1-MathUtils.smoothstep(this.radius,2.4,6.8))+2.6*(1-MathUtils.smoothstep(this.radius,1.04,3.05))
    q=2*Math.atan2(Math.sin(q/2),Math.cos(q/2)*factor)
    return side.multiplyScalar(Math.sin(q)/span).addScaledVector(axis,-Math.cos(q))
  }
  update(radius: number) {
    const r = Math.max(1.0001, radius)
    if (r === this.radius) return
    this.radius = r
    const f = Math.sqrt(1 - 1/r)
    const a = Math.asin(Math.min(1, criticalImpact * f/r))
    const crit = this.angle = r < 1.5 ? Math.PI - a : a
    const extent = Math.log(Math.PI/crit)
    for (let i=0; i<columns; i++) {
      const t = (i+.5-inner)/(i<inner ? inner : columns-inner)
      const q = i<inner ? crit*(1-t*t) : crit*Math.exp(extent*t*t)
      const b = r*Math.sin(q)/f
      // u = 1/r, u'' + u = 3u^2/2. Advance in polar angle by RK4.
      let u = 1/r, v = Math.cos(q)/b, exit = -dPhi*steps, j = 0
      for (; j<=steps; j++) {
        this.data[j*columns+i] = u
        const k1 = dPhi*(1.5*u-1)*u
        const u2 = u + .5*dPhi*v
        const k2 = dPhi*(1.5*u2-1)*u2
        const u3 = u + .5*dPhi*(v+.5*k1)
        const k3 = dPhi*(1.5*u3-1)*u3
        const u4 = u + dPhi*(v+.5*k2)
        const k4 = dPhi*(1.5*u4-1)*u4
        const next = u + dPhi*(v+(k1+k2+k3)/6)
        v += (k1+2*k2+2*k3+k4)/6
        if(next<=0 || next>=1) {
          exit = next<=0 ? dPhi*(j+u/(u-next)) : -dPhi*(j+(1-u)/(next-u))
          this.data[++j*columns+i] = next
          break
        }
        u=next
      }
      this.data[(steps+1)*columns+i] = exit
    }
    this.map.needsUpdate = true
  }
}
