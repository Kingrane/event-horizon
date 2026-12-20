import type {Vector3,Quaternion} from 'three'
import {METRES_PER_UNIT} from './scale.ts'

// Local vector in metres, +X east, +Y up, -Z north. Use the landing
// site's attitude, never the pilot's yaw. The origin tracks Rime's orbit.
export function toBasin(p:Vector3,center:Vector3,radius:number,attitude:Quaternion){
  const local=p.clone().sub(center).applyQuaternion(attitude.clone().invert())
  local.y-=radius
  return local.multiplyScalar(METRES_PER_UNIT)
}
export function fromBasin(local:Vector3,center:Vector3,radius:number,attitude:Quaternion){
  const p=local.clone().divideScalar(METRES_PER_UNIT)
  p.y+=radius
  return p.applyQuaternion(attitude).add(center)
}
