import * as T from 'three'
import {MASS} from './scale.ts'
import noise from './noise.glsl?raw'
import stream from './disruption.glsl?raw'

// A precessing orbit intersects its next winding where cos(k*a) =
// cos(k*(a+2π)). The first returning branch arrives there at ~43 s.
export const precession=.82
export const crossingAngle=Math.PI/precession-Math.PI
export const eventDuration=73
export function discFraction(age:number){
  return 1-.97*T.MathUtils.smoothstep(age,0,4)*(1-T.MathUtils.smoothstep(age,43,69))
}

export function makeDisruption(grain:T.Texture){
  const group=new T.Group()
  const age={value:0}
  const geometry=new T.PlaneGeometry(1,1,288,36)
  for(const layer of ['core','corona','filaments']){
    const envelope=layer!=='core', threads=layer==='filaments'
    const material=new T.ShaderMaterial({
      uniforms:{age,grain:{value:grain},rs:{value:MASS},k:{value:precession},impact:{value:crossingAngle}},
      defines:threads?{THREADS:1,CORONA:1}:envelope?{CORONA:1}:{},
      side:T.DoubleSide,transparent:envelope,depthWrite:!envelope,
      blending:envelope?T.AdditiveBlending:T.NormalBlending,
      vertexShader:'#define TRAJECTORY\n'+stream,fragmentShader:noise+stream
    })
    material.forceSinglePass=true
    const mesh=threads?new T.InstancedMesh(new T.PlaneGeometry(1,1,160,6),material,9):new T.Mesh(geometry,material)
    mesh.frustumCulled=false
    group.add(mesh)
  }
  return {group,update(t:number){
    age.value=t
    group.visible=t>=0&&t<eventDuration
  }}
}
