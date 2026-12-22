import {Color,Vector3,MathUtils} from 'three'
import type {Orrery} from './system.ts'

const albedo:Record<string,Color>=Object.fromEntries(Object.entries({
  giant:0x98caff,ember:0xff6a32,sable:0xd9c9b9,nereid:0x67baff,
  cirrus:0x86e5e3,rime:0xffe6d4,ochre:0xffb779,vela:0x65d49e
}).map(([id,value])=>[id,new Color(value)]))

// Flux of a Lambert sphere in the observer's sky. The hemisphere facing
// the ship can still be lit when the direct light at the ship is eclipsed.
export class PlanetLight {
  direction=new Vector3()
  color=new Color()
  strength=0
  private offset=new Vector3()
  private source=new Vector3()
  update(p:Vector3,system:Orrery){
    this.direction.setScalar(0)
    this.color.setRGB(0,0,0)
    this.strength=0
    for(const body of system.bodies){
      const tint=albedo[body.id]
      if(!tint)continue
      const d=this.offset.subVectors(p,body.p).length()
      if(!d||d>body.radius*24)continue
      this.offset.divideScalar(d)
      if(['giant','ember','sable'].includes(body.id))this.source.copy(body.p).negate()
      else this.source.subVectors(system.bodies[5].p,body.p)
      const phase=Math.acos(MathUtils.clamp(this.source.normalize().dot(this.offset),-1,1))
      const lit=(Math.sin(phase)+(Math.PI-phase)*Math.cos(phase))/Math.PI
      const flux=(body.id==='ember'?4+lit:.035+4.4*lit)*Math.min(1,body.radius/d)**2
        *(1-MathUtils.smoothstep(d/body.radius,16,24))
      this.direction.addScaledVector(this.offset,-flux)
      this.color.r+=tint.r*flux;this.color.g+=tint.g*flux;this.color.b+=tint.b*flux
      this.strength+=flux
    }
    if(this.strength>0)this.color.multiplyScalar(1/this.strength)
    this.direction.normalize()
    return this
  }
}
