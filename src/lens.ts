import { DataTexture, FloatType, RedFormat, NearestFilter } from 'three'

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
