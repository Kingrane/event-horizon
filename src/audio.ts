import {Vector3} from 'three'
import type { Flight } from './flight.ts'
import { MASS } from './scale.ts'

type SampleLayer={src:AudioBufferSourceNode;gain:GainNode;rate:AudioParam}

const SYNTH=0

export class Sound {
  context?:AudioContext
  active=false
  private master!:GainNode
  private reverb!:ConvolverNode
  private wet!:GainNode
  private pan!:StereoPannerNode
  private sampleBus!:GainNode
  private sEngine?:SampleLayer
  private sBoost?:SampleLayer
  private sWarp?:SampleLayer
  private sCabin?:SampleLayer
  private thrustBuffer?:AudioBuffer
  private thrustOn=false
  // Engine
  private bass!:OscillatorNode
  private bassGain!:GainNode
  private motor!:OscillatorNode
  private motorHi!:OscillatorNode
  private motorGain!:GainNode
  private motorFilter!:BiquadFilterNode
  private rumbleNoise!:GainNode
  private rumbleFilter!:BiquadFilterNode
  private jetFilter!:BiquadFilterNode
  private jetGain!:GainNode
  private hissFilter!:BiquadFilterNode
  private hissGain!:GainNode
  // Horizon / worlds
  private sub!:OscillatorNode
  private subGain!:GainNode
  private padGain!:GainNode
  private padFilter!:BiquadFilterNode
  private padA!:OscillatorNode
  private padB!:OscillatorNode
  private voidGain!:GainNode
  private voidFilter!:BiquadFilterNode
  private pulsar!:OscillatorNode
  private pulsarGain!:GainNode
  // Navigation beacon
  private beacon!:OscillatorNode
  private beaconHi!:OscillatorNode
  private beaconMix!:GainNode
  private beaconFilter!:BiquadFilterNode
  private signal!:GainNode
  private bearing!:StereoPannerNode
  private beaconSend!:GainNode
  private side=new Vector3()
  private line=new Vector3()

  private noise(a:AudioContext,color:'white'|'brown') {
    const len=a.sampleRate*4
    const buffer=a.createBuffer(1,len,a.sampleRate)
    const data=buffer.getChannelData(0)
    let last=0
    for(let i=0;i<len;i++){
      const w=Math.random()*2-1
      if(color==='white')data[i]=w
      else{
        last=(last+.02*w)/1.02
        data[i]=last*3.2
      }
    }
    const src=a.createBufferSource()
    src.buffer=buffer
    src.loop=true
    src.start()
    return src
  }

  init(){
    const a=this.context=new AudioContext()
    const comp=a.createDynamicsCompressor()
    comp.threshold.value=-18
    comp.knee.value=22
    comp.ratio.value=4
    comp.attack.value=.006
    comp.release.value=.22
    comp.connect(a.destination)
    const master=this.master=a.createGain()
    master.gain.value=0
    master.connect(comp)

    // Small convolution room for depth without external assets.
    const impulse=a.createBuffer(2,a.sampleRate*1.7,a.sampleRate)
    for(let ch=0;ch<2;ch++){
      const d=impulse.getChannelData(ch)
      for(let i=0;i<d.length;i++){
        const t=i/d.length
        d[i]=(Math.random()*2-1)*Math.pow(1-t,2.6)*(1-t)
      }
    }
    this.reverb=a.createConvolver()
    this.reverb.buffer=impulse
    this.wet=a.createGain()
    this.wet.gain.value=.42
    this.reverb.connect(this.wet).connect(master)

    const pan=this.pan=a.createStereoPanner()
    pan.connect(master)

    this.sampleBus=a.createGain()
    this.sampleBus.gain.value=1
    this.sampleBus.connect(pan)
    const sampleSend=a.createGain();sampleSend.gain.value=.2
    this.sampleBus.connect(sampleSend).connect(this.reverb)

    // --- Engine: bass + low motor + filtered noise
    const engine=a.createGain()
    engine.gain.value=1
    engine.connect(pan)
    this.bass=a.createOscillator();this.bass.type='sine'
    this.bassGain=a.createGain();this.bassGain.gain.value=.18
    this.bass.connect(this.bassGain).connect(engine)
    this.motor=a.createOscillator();this.motor.type='triangle'
    this.motorHi=a.createOscillator();this.motorHi.type='sawtooth';this.motorHi.detune.value=9
    this.motorFilter=a.createBiquadFilter();this.motorFilter.type='lowpass';this.motorFilter.frequency.value=220;this.motorFilter.Q.value=.7
    this.motorGain=a.createGain();this.motorGain.gain.value=.1
    this.motor.connect(this.motorFilter);this.motorHi.connect(this.motorFilter)
    this.motorFilter.connect(this.motorGain).connect(engine)
    this.bass.start();this.motor.start();this.motorHi.start()

    // Brown rumble noise
    const brown=this.noise(a,'brown')
    this.rumbleFilter=a.createBiquadFilter();this.rumbleFilter.type='lowpass';this.rumbleFilter.frequency.value=95;this.rumbleFilter.Q.value=.4
    this.rumbleNoise=a.createGain();this.rumbleNoise.gain.value=.12
    brown.connect(this.rumbleFilter).connect(this.rumbleNoise).connect(engine)

    // Jet / air noise
    const jet=this.noise(a,'white')
    this.jetFilter=a.createBiquadFilter();this.jetFilter.type='bandpass';this.jetFilter.frequency.value=380;this.jetFilter.Q.value=.7
    this.jetGain=a.createGain();this.jetGain.gain.value=.02
    jet.connect(this.jetFilter).connect(this.jetGain).connect(master)

    // High hiss
    const hiss=this.noise(a,'white')
    this.hissFilter=a.createBiquadFilter();this.hissFilter.type='lowpass';this.hissFilter.frequency.value=1800;this.hissFilter.Q.value=.4
    this.hissGain=a.createGain();this.hissGain.gain.value=.015
    hiss.connect(this.hissFilter).connect(this.hissGain).connect(master)

    // --- Deep horizon sub and pad
    this.sub=a.createOscillator();this.sub.type='sine';this.sub.frequency.value=34
    this.subGain=a.createGain();this.subGain.gain.value=0
    this.sub.connect(this.subGain).connect(master)
    this.sub.start()

    this.padFilter=a.createBiquadFilter();this.padFilter.type='lowpass';this.padFilter.frequency.value=520;this.padFilter.Q.value=.6
    this.padGain=a.createGain();this.padGain.gain.value=0
    this.padA=a.createOscillator();this.padA.type='sawtooth';this.padA.frequency.value=55
    this.padB=a.createOscillator();this.padB.type='sine';this.padB.frequency.value=82.4
    this.padA.connect(this.padFilter);this.padB.connect(this.padFilter)
    this.padFilter.connect(this.padGain).connect(master)
    const padSend=a.createGain();padSend.gain.value=.5
    this.padGain.connect(padSend).connect(this.reverb)
    this.padA.start();this.padB.start()

    // Continuum / pause floor noise
    const voidNoise=this.noise(a,'brown')
    this.voidFilter=a.createBiquadFilter();this.voidFilter.type='bandpass';this.voidFilter.frequency.value=240;this.voidFilter.Q.value=.5
    this.voidGain=a.createGain();this.voidGain.gain.value=0
    voidNoise.connect(this.voidFilter).connect(this.voidGain).connect(master)
    const voidSend=a.createGain();voidSend.gain.value=.6
    this.voidGain.connect(voidSend).connect(this.reverb)

    // Pulsar tick
    this.pulsar=a.createOscillator();this.pulsar.type='triangle';this.pulsar.frequency.value=148
    this.pulsarGain=a.createGain();this.pulsarGain.gain.value=0
    this.pulsar.connect(this.pulsarGain).connect(master)
    const pulsarSend=a.createGain();pulsarSend.gain.value=.6
    this.pulsarGain.connect(pulsarSend).connect(this.reverb)
    this.pulsar.start()

    // --- Navigation beacon
    this.beacon=a.createOscillator();this.beacon.type='triangle'
    this.beaconHi=a.createOscillator();this.beaconHi.type='sine'
    this.beaconFilter=a.createBiquadFilter();this.beaconFilter.type='bandpass';this.beaconFilter.frequency.value=860;this.beaconFilter.Q.value=6
    this.beaconMix=a.createGain();this.beaconMix.gain.value=.4
    this.signal=a.createGain();this.signal.gain.value=0
    this.bearing=a.createStereoPanner()
    this.beacon.connect(this.beaconMix);this.beaconHi.connect(this.beaconMix)
    this.beaconMix.connect(this.beaconFilter).connect(this.signal).connect(this.bearing).connect(master)
    this.beaconSend=a.createGain();this.beaconSend.gain.value=.18
    this.bearing.connect(this.beaconSend).connect(this.reverb)
    this.beacon.start();this.beaconHi.start()

    this.loadSamples(a)
  }

  private async loadSample(a:AudioContext,url:string):Promise<SampleLayer|undefined>{
    try{
      const res=await fetch(url)
      if(!res.ok)return undefined
      const buffer=await a.decodeAudioData(await res.arrayBuffer())
      if(this.context!==a)return undefined
      const src=a.createBufferSource()
      src.buffer=buffer
      src.loop=true
      const gain=a.createGain()
      gain.gain.value=0
      src.connect(gain).connect(this.sampleBus)
      src.start()
      return {src,gain,rate:src.playbackRate}
    }catch{
      return undefined
    }
  }

  private async loadSamples(a:AudioContext){
    const [sEngine,sBoost,sWarp,sCabin]=await Promise.all([
      this.loadSample(a,'audio/engine-idle.mp3'),
      this.loadSample(a,'audio/engine-boost.ogg'),
      this.loadSample(a,'audio/warp-core.mp3'),
      this.loadSample(a,'audio/cabin-hum.mp3'),
    ])
    if(this.context!==a)return
    this.sEngine=sEngine
    this.sBoost=sBoost
    this.sWarp=sWarp
    this.sCabin=sCabin
    try{
      const res=await fetch('audio/thruster-ignite.ogg')
      if(!res.ok)return
      const buffer=await a.decodeAudioData(await res.arrayBuffer())
      if(this.context===a)this.thrustBuffer=buffer
    }catch{}
  }

  private thrust(a:AudioContext){
    if(!this.thrustBuffer)return
    const t=a.currentTime
    const src=a.createBufferSource()
    src.buffer=this.thrustBuffer
    const gain=a.createGain()
    gain.gain.setValueAtTime(0,t)
    gain.gain.linearRampToValueAtTime(.22,t+.012)
    gain.gain.exponentialRampToValueAtTime(.0001,t+1.6)
    const p=a.createStereoPanner()
    src.connect(gain).connect(p).connect(this.sampleBus)
    src.start(t)
    src.stop(t+1.7)
  }

  toggle(){
    if(!this.context)this.init()
    void this.context!.resume()
    this.active=!this.active
  }

  private at(t:number,target:AudioParam,v:number,tau=.09){
    target.setTargetAtTime(v,t,tau)
  }

  /** One-shot sound for interface and flight events. */
  event(name:string){
    const a=this.context
    const cue=name.startsWith('sos-')||name==='pulse'||name==='scan'||name==='deny'||name==='signal'
    if(!a||!this.active||(SYNTH===0&&!cue))return
    const t=a.currentTime
    const env=(gain:AudioParam,peak:number,attack:number,dur:number,start:number)=>{
      gain.setValueAtTime(0,start)
      gain.linearRampToValueAtTime(peak,start+attack)
      gain.exponentialRampToValueAtTime(.0001,start+attack+dur)
    }
    const blip=(freq:number,dur:number,type:OscillatorType,peak:number,delay=0,slide=0,pan=0,send=0)=>{
      const o=a.createOscillator();o.type=type;o.frequency.setValueAtTime(freq,t+delay)
      if(slide)o.frequency.exponentialRampToValueAtTime(Math.max(20,freq*slide),t+delay+dur)
      const g=a.createGain();env(g.gain,peak,.006,dur,t+delay)
      const p=a.createStereoPanner();p.pan.value=pan
      o.connect(g).connect(p).connect(this.master)
      if(send){const s=a.createGain();s.gain.value=send;p.connect(s).connect(this.reverb)}
      o.start(t+delay);o.stop(t+delay+dur+.05)
    }
    const burst=(dur:number,peak:number,freq:number,to:number,delay=0,pan=0)=>{
      const len=Math.max(1,Math.round(a.sampleRate*(dur+.06)))
      const buf=a.createBuffer(1,len,a.sampleRate)
      const data=buf.getChannelData(0)
      for(let i=0;i<len;i++)data[i]=Math.random()*2-1
      const src=a.createBufferSource()
      src.buffer=buf
      const f=a.createBiquadFilter();f.type='bandpass';f.Q.value=.9
      f.frequency.setValueAtTime(freq,t+delay)
      f.frequency.exponentialRampToValueAtTime(to,t+delay+dur)
      const g=a.createGain();env(g.gain,peak,.012,dur,t+delay)
      const p=a.createStereoPanner();p.pan.value=pan
      src.connect(f).connect(g).connect(p).connect(this.master)
      const s=a.createGain();s.gain.value=.24;p.connect(s).connect(this.reverb)
      src.start(t+delay);src.stop(t+delay+dur+.05)
    }
    switch(name){
      case 'sos-pass':
        burst(.82,.34,2200,86,.33,-.74)
        burst(.74,.28,1640,120,.82,.8)
        blip(148,.9,'triangle',.17,.23,.22)
        break
      case 'sos-charge':blip(114,.95,'triangle',.13,0,4);break
      case 'sos-incoming':burst(.55,.28,3200,350);blip(820,.5,'sine',.085,0,.24);break
      case 'pulse':blip(196,.64,'sine',.16,0,3.8,0,.4);break
      case 'sos-returning':burst(.31,.22,340,5000);break
      case 'sos-break':
      case 'sos-hit':
        burst(.68,.34,1200,64)
        blip(92,.66,'triangle',.18,0,.3)
        break
      case 'sos-saved':
      case 'scan':
        blip(740,.16,'sine',.13,0,1)
        blip(1110,.28,'sine',.11,.09,1,0,.4)
        blip(1480,.2,'sine',.05,.16,1,.2,.6)
        break
      case 'deny':
        blip(220,.12,'triangle',.09,0,.82)
        blip(175,.2,'triangle',.08,.1,.85)
        break
      case 'signal':
        blip(620,.07,'triangle',.07,0,1.04)
        break
      case 'approach':
        blip(330,.22,'sine',.085,0,1.5,0,.3)
        break
      case 'camera':
        blip(880,.045,'triangle',.055)
        burst(.04,.02,1800,900)
        break
      case 'toggle':
        blip(520,.06,'sine',.06,0,1.12)
        break
      case 'orbit':
        burst(.45,.04,380,1200)
        blip(440,.3,'sine',.05,.05,1.2,0,.5)
        break
      case 'view':
        blip(1180,.05,'triangle',.055,0,1.06)
        blip(1570,.07,'sine',.04,.04,1.04,0,.2)
        break
      case 'transition':
        burst(2.4,.12,180,1600)
        burst(1.6,.07,900,240)
        blip(48,2.3,'sine',.15,0,3.2,0,.5)
        blip(96,1.8,'triangle',.05,.2,2.1,0,.6)
        break
      case 'arrival':
        blip(261.6,1.5,'sine',.055,0,1,0,.7)
        blip(392,1.5,'sine',.045,.04,1,0,.7)
        blip(523.3,1.4,'sine',.035,.08,1,0,.7)
        burst(.6,.025,500,2000)
        break
    }
  }

  update(f:Flight,paused:boolean){
    if(!this.context)return
    const a=this.context,t=a.currentTime,p=f.engine,b=f.boost
    const g=Math.min(1,Math.sqrt(Math.abs(f.gravity))*.92)
    const dive=f.transit?Math.sin(f.transit*Math.PI/f.crossing):0
    const unit=f.p.length()/MASS
    const near=f.world===0?Math.max(0,Math.min(1,1-(unit-1.15)/4)):0
    const echo=f.world===1?.26+.18*f.w:f.world===2?.3+.19*Math.sin(t*5.7):f.world===3?.34+.12*Math.sin(t*2.1):f.world===4?.28+.10*Math.sin(t*1.3):f.world===5?.36+.14*Math.sin(t*1.1):f.world===6?.32+.12*Math.sin(t*1.4):f.world===8?.38+.15*Math.sin(t*.85):0
    const set=(param:AudioParam,value:number,tau=.09)=>this.at(t,param,value,tau)

    set(this.master.gain,this.active&&!paused?.38:0,.12)
    if(!this.active||paused)return

    // Navigation beacon, panned to the selected target.
    if(f.target&&!f.transit){
      const offset=this.line.copy(f.target.p).sub(f.p)
      const dist=offset.length()
      const stereo=offset.normalize().dot(this.side.set(1,0,0).applyQuaternion(f.rot))
      const q=t%4
      const pulse=q<.11||q>.35&&q<.44||q>.61&&q<.88
      const tune=1-Math.min(1,Math.abs(f.w-f.target.w))
      const pitch=(q<.21?365:q<.59?486:548)+f.selected*19+tune*16
      set(this.beacon.frequency,pitch)
      set(this.beaconHi.frequency,pitch*2.006)
      set(this.beaconFilter.frequency,pitch*1.9)
      set(this.signal.gain,pulse?(.012+.042/(1.+dist*.16))*(.45+.55*tune)*SYNTH:0,.03)
      set(this.bearing.pan,stereo)
    }else set(this.signal.gain,0,.05)

    // Engine dynamics: quiet glide at low throttle, hard edge on boost.
    const motorFreq=46+30*p+b*52+dive*120+echo*64+near*44+g*Math.sin(t*21)*2.2
    set(this.bass.frequency,31+g*26+b*8+echo*22+near*16+Math.sin(t*2)*.48)
    set(this.bassGain.gain,(.13+.12*p+.08*b+.18*near)*.45*SYNTH)
    set(this.motor.frequency,motorFreq)
    set(this.motorHi.frequency,motorFreq*2.01)
    set(this.motorFilter.frequency,190+260*p+1300*b+900*dive+500*near+g*120)
    set(this.motorGain.gain,(.075+.12*p+.14*b+.06*dive+.07*near)*.35*SYNTH)
    set(this.rumbleFilter.frequency,85+70*g+55*b+90*dive+50*near)
    set(this.rumbleNoise.gain,(.10+.08*p+.14*b+.20*near+.16*dive+.06*g*Math.sin(t*(5+g*14)))*.45*SYNTH)
    set(this.jetFilter.frequency,300+520*p+1900*b+1600*dive+450*near)
    set(this.jetFilter.Q,.6+.5*p+.8*b)
    set(this.jetGain.gain,(.018+.09*p+.26*b+.30*dive+.07*near)*.35*SYNTH)
    set(this.hissFilter.frequency,1400+2500*p+5200*b+4200*dive)
    set(this.hissGain.gain,(.012+.07*p+.22*b+.24*dive+.04*near)*.35*SYNTH)

    // Mass of the black hole: sub-bass and a low breathing pad appear near it.
    const near2=near*near
    set(this.sub.frequency,30+4*near+2*b)
    set(this.subGain.gain,(near2*.42+dive*.12)*SYNTH,.18)
    set(this.padFilter.frequency,340+520*near+700*dive)
    set(this.padGain.gain,(near*.10+dive*.12)*SYNTH,.25)
    set(this.padA.frequency,52+5*near+dive*12)
    set(this.padB.frequency,78.2+7*near+dive*18)

    // Continuum: open, airy, slightly metallic.
    const continuum=f.world===1?.16+.08*f.w:0
    set(this.voidFilter.frequency,180+260*(f.world===1?1:0)+echo*420)
    set(this.voidGain.gain,(continuum+.05*(f.world===2?1:0))*SYNTH,.3)
    set(this.padGain.gain,((near*.10+dive*.12)+(f.world===1?.09:.0))*SYNTH,.25)

    // Vesper pulsar ticks.
    if(f.world===2){
      const beat=t%0.92
      const pulse=Math.exp(-beat*9)
      set(this.pulsar.frequency,148+Math.sin(t*.7)*4)
      set(this.pulsarGain.gain,pulse*.075*SYNTH,.015)
    }else set(this.pulsarGain.gain,0,.06)

    if(this.sEngine){
      set(this.sEngine.gain.gain,.60+.52*p+.48*b+.16*near,.2)
      set(this.sEngine.rate,.9+.15*p+.34*b+.06*dive,.2)
    }
    if(this.sBoost){
      set(this.sBoost.gain.gain,.17*b+.08*dive+.05*near,.22)
      set(this.sBoost.rate,.85+.25*b+.4*dive,.22)
    }
    if(this.sCabin)set(this.sCabin.gain.gain,.16+.05*g+.03*b,.5)
    if(this.sWarp){
      set(this.sWarp.gain.gain,near*.62+dive*.34+(f.world===1?.30*(.5+.5*f.w):0)+(f.world===2?.11:0)+(f.world===3?.24:0)+(f.world===4?.19:0)+(f.world===5?.31:0)+(f.world===6?.28:0)+(f.world===8?.26:0),.3)
      set(this.sWarp.rate,.8+.12*dive+.2*(f.world===1?f.w:0)+(f.world===3?.28:0)+(f.world===4?.16:0)+(f.world===5?.08:0)+(f.world===6?.14:0)+(f.world===8?.12:0),.3)
    }
    if(b>.35&&!this.thrustOn&&this.thrustBuffer){this.thrustOn=true;this.thrust(a)}
    else if(b<=.3)this.thrustOn=false

    set(this.pan.pan,Math.sin(t*1.6)*dive*.6+f.bank*.45)
  }
}
