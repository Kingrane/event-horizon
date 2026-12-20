import assert from 'node:assert/strict'
import {chromium} from 'playwright-core'
// Replay the same ray with a foreground body, a body behind the optically
// thick disk and an unoccluded background. All changes live in this tab.
const browser=await chromium.launch({channel:'chrome'})
try{
  const page=await browser.newPage({viewport:{width:1280,height:720}})
  await page.goto('http://127.0.0.1:5173/')
  await page.waitForFunction(()=>window.sim)
  await page.waitForTimeout(1000)
  const result=await page.evaluate(async()=>{
    const {Lens}=await import('/src/lens.ts')
    const {view,flight:f}=window.sim
    const canvas=document.querySelector('canvas'), gl=canvas.getContext('webgl2')
    const camera=view.rig.camera
    view.setQuality(3)
    const p=f.system.bodies[1].p
    function frame(){
      view.render(f,2,0,new Set())
      const data=new Uint8Array(canvas.width*canvas.height*4)
      gl.readPixels(0,0,canvas.width,canvas.height,gl.RGBA,gl.UNSIGNED_BYTE,data)
      return data
    }
    const empty=frame()
    const lens=new Lens()
    lens.update(f.p.length()/f.radiusUnit)
    function point(phi,q,tilt=0){
      const x=384+1152*Math.sqrt(Math.log(q/lens.angle)/Math.log(Math.PI/lens.angle))-.5
      const row=phi*48/Math.PI
      const col=Math.floor(x),i=Math.floor(row)
      const pair=j=>lens.data[j*1536+col]*(1+col-x)+lens.data[j*1536+col+1]*(x-col)
      const inverseRadius=pair(i)*(1+i-row)+pair(i+1)*(row-i)
      p.set(Math.sin(phi)*Math.cos(tilt),Math.sin(phi)*Math.sin(tilt),Math.cos(phi)).multiplyScalar(f.radiusUnit/inverseRadius)
      const pp=view.apparent(p).applyQuaternion(camera.quaternion.clone().invert()).applyMatrix4(camera.projectionMatrix)
      const u=Math.round(canvas.width*(1+pp.x)*.5),v=Math.round(canvas.height*(1+pp.y)*.5)
      if(!(u>=2&&v>=2&&u+2<canvas.width&&v+2<canvas.height))throw Error('Outside framebuffer '+[u,v])
      const img=frame()
      let diff=0,luma=0
      for(let j=v-2;j<=v+2;j++)for(let i=u-2;i<=u+2;i++){
        const ix=(j*canvas.width+i)*4
        for(let k=0;k<3;k++){
          diff+=Math.abs(img[ix+k]-empty[ix+k])
          luma+=empty[ix+k]
        }
      }
      return {pixel:[u,v],diff:diff/75,sky:luma/75}
    }
    return {foreground:point(.083,.36),behind:point(.88,.36),clear:point(.88,.42,.55),below:point(.88,.42,-.55)}
  })
  console.log(result)
  assert.deepEqual(result.foreground.pixel,result.behind.pixel)
  assert.ok(result.foreground.diff>20)
  assert.ok(result.behind.diff<result.foreground.diff*.25)
  assert.ok(result.clear.diff>5 && result.below.diff>5)
}finally{await browser.close()}
