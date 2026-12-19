import type { Flight } from './flight.ts'
export class Sound {
  context?:AudioContext
  master!:GainNode
  bass!:OscillatorNode
  motor!:OscillatorNode
  rumble!:GainNode
  hiss!:GainNode
  filter!:BiquadFilterNode
  pan!:StereoPannerNode
  active=false
  init(){
    const a=this.context=new AudioContext()
    const master=this.master=a.createGain()
    master.gain.value=0
    master.connect(a.destination)
    const pan=this.pan=a.createStereoPanner()
    pan.connect(master)
    const rumble=this.rumble=a.createGain()
    rumble.connect(pan)
    this.bass=a.createOscillator();this.bass.type='sine'
    this.motor=a.createOscillator();this.motor.type='triangle'
    this.bass.connect(rumble);this.motor.connect(rumble)
    this.motor.start();this.bass.start()
    const buf=a.createBuffer(1,a.sampleRate*3,a.sampleRate)
    const wave=buf.getChannelData(0)
    for(let i=0;i<wave.length;i++)wave[i]=Math.random()*2-1
    const noise=a.createBufferSource()
    noise.buffer=buf;noise.loop=true;noise.start()
    this.hiss=a.createGain()
    this.filter=a.createBiquadFilter()
    this.filter.type='lowpass'
    noise.connect(this.filter).connect(this.hiss).connect(master)
  }
  toggle(){
    if(!this.context)this.init()
    void this.context!.resume()
    this.active=!this.active
  }
  update(f:Flight,paused:boolean){
    if(!this.context)return
    const t=this.context.currentTime, p=f.engine, b=f.boost
    const g=Math.min(1,Math.sqrt(f.gravity)*.92)
    const dive=Math.sin(f.transit*.314)
    const set=(param:AudioParam,value:number)=>param.setTargetAtTime(value,t,.09)
    set(this.master.gain,this.active&&!paused?.33:0)
    set(this.pan.pan,Math.sin(t*1.6)*dive*.6+f.bank*.45)
    set(this.motor.frequency,47+29*p+b*47+dive*115+g*Math.sin(t*22))
    set(this.bass.frequency,33+g*26+b*8+Math.sin(t*2)*.48)
    set(this.rumble.gain,.08+.08*p+.18*g+.065*g*Math.sin(t*(5+g*14)))
    set(this.filter.frequency,155+170*p+690*b+g*290+2300*dive)
    set(this.hiss.gain,.075+.24*p+.35*b+.31*dive)
  }
}
