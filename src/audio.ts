import {Vector3} from 'three'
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
  private beacon!:OscillatorNode
  private signal!:GainNode
  private bearing!:StereoPannerNode
  private side=new Vector3()
  private line=new Vector3()
  active=false
  init(){
    const a=this.context=new AudioContext()
    const master=this.master=a.createGain()
    master.gain.value=0
    master.connect(a.destination)
    const pan=this.pan=a.createStereoPanner()
    pan.connect(master)
    this.beacon=a.createOscillator()
    this.signal=a.createGain()
    this.signal.gain.value=0
    this.bearing=a.createStereoPanner()
    this.beacon.connect(this.signal).connect(this.bearing).connect(master)
    this.beacon.start()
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
    const dive=Math.sin(f.transit*Math.PI/f.crossing)
    const echo=f.world===1?.26+.18*f.w:f.world===2?.3+.19*Math.sin(t*5.7):0
    const set=(param:AudioParam,value:number)=>param.setTargetAtTime(value,t,.09)
    set(this.master.gain,this.active&&!paused?.33:0)
    if(f.target&&!f.transit){
      const offset=this.line.copy(f.target.p).sub(f.p)
      const dist=offset.length()
      const stereo=offset.normalize().dot(this.side.set(1,0,0).applyQuaternion(f.rot))
      const q=t%4
      const pulse=q<.13||q>.36&&q<.46||q>.62&&q<.9
      const tune=1-Math.min(1,Math.abs(f.w-f.target.w))
      set(this.beacon.frequency,(q<.21?365:q<.59?486:548)+f.selected*19+tune*16)
      set(this.signal.gain,pulse?(.011+.04/(1.+dist*.18))*(.48+.52*tune):0)
      set(this.bearing.pan,stereo)
    }else set(this.signal.gain,0)
    set(this.pan.pan,Math.sin(t*1.6)*dive*.6+f.bank*.45)
    set(this.motor.frequency,47+29*p+b*47+dive*115+echo*68+g*Math.sin(t*22))
    set(this.bass.frequency,33+g*26+b*8+echo*22+Math.sin(t*2)*.48)
    set(this.rumble.gain,.08+.08*p+.18*g+.065*g*Math.sin(t*(5+g*14)))
    set(this.filter.frequency,155+170*p+690*b+g*290+2300*dive)
    set(this.hiss.gain,.075+.24*p+.35*b+.31*dive)
  }
}
