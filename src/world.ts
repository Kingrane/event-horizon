import * as T from 'three'
import { normal } from './flight.ts'

export async function makeWorld(){
  const worker=new Worker(new URL('./sky.worker.ts',import.meta.url),{type:'module'})
  const result=await new Promise<{pixels:Uint8Array,env:Float32Array}>((resolve,reject)=>{
    worker.onmessage=e=>resolve(e.data)
    worker.onerror=e=>reject(new Error(e.message||'World worker failed'))
    worker.onmessageerror=()=>reject(new Error('Invalid world worker message'))
  }).catch(error=>{
    worker.terminate()
    throw error
  })
  function dispose(){worker.terminate()}
  const grain=new T.DataTexture(result.pixels,256,256,T.RGFormat)
  grain.magFilter=grain.minFilter=T.LinearFilter
  grain.wrapS=grain.wrapT=T.RepeatWrapping
  grain.needsUpdate=true
  const environment=new T.DataTexture(result.env,512,256,T.RGBAFormat,T.FloatType)
  environment.mapping=T.EquirectangularReflectionMapping
  environment.needsUpdate=true
  const tilt=new T.Euler().setFromQuaternion(new T.Quaternion().setFromUnitVectors(new T.Vector3(0,1,0),normal))
  return {grain,environment,tilt,worker,dispose}
}

// One low-resolution sky for the first frame, then eight full-detail sectors.
// The material only switches once the last sector and its mipmaps are ready.
export class StarField {
  readonly sectors=8
  complete=0
  low:T.WebGLRenderTarget
  full:T.WebGLRenderTarget
  constructor(create:(w:number,h:number)=>T.WebGLRenderTarget){
    this.low=create(1024,512)
    this.full=create(4096,2048)
    this.low.texture.wrapS=this.full.texture.wrapS=T.RepeatWrapping
  }
  advance(draw:(rt:T.WebGLRenderTarget)=>void) {
    if(this.complete===this.sectors)return
    const width=this.full.width/this.sectors
    this.full.scissor.set(this.complete*width,0,width,this.full.height)
    this.full.scissorTest=true
    if(++this.complete===this.sectors){
      this.full.texture.generateMipmaps=true
      this.full.texture.minFilter=T.LinearMipmapLinearFilter
      this.low.dispose()
    }
    draw(this.full)
  }
  get texture(){return this.complete===this.sectors?this.full.texture:this.low.texture}
  dispose(){this.low.dispose();this.full.dispose()}
}
