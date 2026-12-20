import type { WebGLRenderer } from 'three'
type TimerExtension={TIME_ELAPSED_EXT:number,GPU_DISJOINT_EXT:number}
const preset=['Adaptive','Performance','Balanced','High','Ultra']
export class Diagnostics {
  private gl:WebGL2RenderingContext
  private ext:TimerExtension|null
  private query:WebGLQuery|null=null
  private waiting:WebGLQuery[]=[]
  private times:number[]=[]
  private last=0
  private elapsed=0
  private pane=document.createElement('pre')
  private quick=document.createElement('pre')
  active=false
  detailed=false
  snapshot={}
  constructor(renderer:WebGLRenderer){
    this.gl=renderer.getContext() as WebGL2RenderingContext
    this.ext=this.gl.getExtension('EXT_disjoint_timer_query_webgl2')
    renderer.info.autoReset=false
    this.pane.id='diagnostics'
    this.pane.hidden=true
    this.quick.id='quickdiag'
    this.quick.hidden=true
    document.getElementById('interface')!.append(this.pane,this.quick)
  }
  toggle(){
    this.active=!this.active
    this.pane.hidden=!this.active
    this.times=[]
    if(!this.active)this.clear()
  }
  toggleQuick(){
    this.detailed=!this.detailed
    this.quick.hidden=!this.detailed
    this.last=0
  }
  begin(){
    if(!this.active||!this.ext)return
    const gl=this.gl,ext=this.ext
    if(gl.getParameter(ext.GPU_DISJOINT_EXT))this.clear()
    const first=this.waiting[0]
    if(first&&gl.getQueryParameter(first,gl.QUERY_RESULT_AVAILABLE)){
      this.elapsed=gl.getQueryParameter(first,gl.QUERY_RESULT)/1e6
      gl.deleteQuery(this.waiting.shift()!)
    }
    if(this.waiting.length>=5)return
    this.query=gl.createQuery()
    if(this.query)gl.beginQuery(ext.TIME_ELAPSED_EXT,this.query)
  }
  clear(){
    for(const q of this.waiting)this.gl.deleteQuery(q)
    this.waiting=[]
  }
  end(renderer:WebGLRenderer,dt:number,w:number,h:number,level:number,chunks:number,bytes:number) {
    if(this.ext&&this.query){
      this.gl.endQuery(this.ext.TIME_ELAPSED_EXT)
      this.waiting.push(this.query);this.query=null
    }
    if(!this.active&&!this.detailed)return
    this.times.push(dt*1000)
    if(this.times.length>240)this.times.shift()
    const now=performance.now()
    if(now-this.last<250)return
    this.last=now
    const sorted=this.times.slice().sort((a,b)=>a-b)
    const p=(n:number)=>sorted[Math.floor((sorted.length-1)*n)].toFixed(2)
    const mean=this.times.reduce((a,b)=>a+b)/this.times.length
    const {calls,triangles}=renderer.info.render
    const gpu=this.elapsed?this.elapsed.toFixed(2)+' ms':'n/a'
    const memory=(bytes/1048576).toFixed(1)
    this.snapshot={mean,calls,triangles,gpu,memory,w,h,chunks,level}
    if(this.detailed){
      this.quick.textContent=[
        'QUICK DIAGNOSTICS   /   F9',
        'FPS   '+(1000/mean).toFixed(1),
        'Frame '+mean.toFixed(2)+' ms',
        'Render '+w+' × '+h+'   '+preset[level],
        'Draw calls   '+calls,
        'Polygons   '+triangles.toLocaleString('en-US')
      ].join('\n')
    }
    if(!this.active)return
    this.pane.textContent=[
      'FLIGHT DIAGNOSTICS   /   G',
      (1000/mean).toFixed(1)+' fps   '+mean.toFixed(2)+' ms',
      'P50  '+p(.5)+'   P95  '+p(.95)+'   P99  '+p(.99)+' ms',
      calls+' calls    '+triangles.toLocaleString('en-US')+' triangles',
      w+' × '+h+'   '+preset[level],
      'Sky sectors   '+chunks+'/8',
      'GPU   '+gpu+'    Targets ~'+memory+' MiB'
    ].join('\n')
  }
  dispose(){this.clear();this.pane.remove();this.quick.remove()}
}
