import {MathUtils as M,Quaternion,Vector3 as V} from 'three'
import {t} from './i18n.ts'

type Phase='idle'|'quiet'|'pass'|'charge'|'incoming'|'returning'|'break'|'hit'|'saved'|'offline'|'away'
const count=3
const up=new V(0,1,0)
const forward=new V(0,0,1)

// All positions are relative to the transmitter. Only the initial approach
// sets the attack plane. Turning Kepler never rotates the formation.
export class BeaconDefense {
  phase:Phase='idle'
  time=0
  age=0
  hull=3
  down=0
  pulseAge=10
  readonly frame=new Quaternion()
  readonly ships=Array.from({length:count},()=>new V())
  readonly bolt=new V()
  readonly origin=new V()
  readonly impact=new V()
  private passStart=new V()
  private axis=new V()
  get active(){return this.phase!=='idle'&&this.phase!=='offline'&&this.phase!=='saved'&&this.phase!=='away'}
  get visible(){return (this.active&&this.phase!=='quiet')||(this.phase==='saved'&&this.time<2)}
  get duration(){return [1.95,1.66,1.43][this.down]??1}
  get shield(){return this.pulseAge<.96?.265+.175*M.smoothstep(this.pulseAge,0,.62):0}
  get ready(){return this.pulseAge>=2.15}
  // Signal the counter only when the expanding shield can still catch this shot.
  get warn(){
    if(this.phase!=='incoming')return false
    const speed=(this.origin.length()-.19)/this.duration
    return this.bolt.length()-.44<=speed*.90
  }
  private set(p:Phase){this.phase=p;this.time=0}

  scan(position:V,beacon:V,rotation:Quaternion){
    if(this.phase==='saved'||this.active)return
    const retry=this.phase!=='idle'
    this.hull=count
    this.down=0
    this.age=0
    this.pulseAge=10
    this.set(retry?'pass':'quiet')
    this.axis.subVectors(position,beacon).normalize()
    this.frame.setFromUnitVectors(forward,this.axis)
    // Align the flyby with the pilot's local horizon, even after a roll.
    const top=up.clone().applyQuaternion(rotation).applyQuaternion(this.frame.clone().invert())
    this.frame.multiply(new Quaternion().setFromAxisAngle(forward,Math.atan2(-top.x,top.y)))
    this.passStart.subVectors(position,beacon).applyQuaternion(this.frame.clone().invert())
    this.place()
  }
  pulse(){
    if(!this.active||this.phase==='quiet'||!this.ready)return false
    this.pulseAge=0
    return true
  }
  private place(){
    for(let i=this.down;i<count;i++){
      const side=i===1?1:-1
      const a=this.age*.57+i*2.7
      const p=this.ships[i]
      if(i===2)p.set(.26*Math.sin(a),.255+.045*Math.cos(a),-.59+.08*Math.sin(a))
      else p.set(side*(.63+.09*Math.cos(a)),-.125+.19*Math.sin(a),-.39+.14*Math.cos(a*.81))
      const t=M.smootherstep(this.age-i*.52,0,2.55)
      if(t<1){
        // Start behind the approach point, skim the wings, then peel off.
        p.x=t*p.x+(1-t)*(i===2?.25:-side*.81)
        p.y=t*p.y+(1-t)*(i===2?.3:i===0?-.225:.11)
        p.z=t*p.z+(1-t)*(this.passStart.z+.035)
      }
      p.applyQuaternion(this.frame)
    }
  }
  step(dt:number,distance:number){
    this.time+=dt
    this.pulseAge+=dt
    if(!this.active)return
    if(distance>3.4){this.set('away');return}
    if(this.phase==='quiet'){
      if(this.time>=4.2)this.set('pass')
      return
    }
    this.age+=dt
    this.place()
    const ship=this.ships[this.down]
    switch(this.phase){
      case 'pass':
        if(this.time>=3.65)this.set('charge')
        break
      case 'charge':
        if(this.time>=1.55-this.down*.16){
          this.origin.copy(ship)
          this.bolt.copy(ship)
          this.set('incoming')
        }
        break
      case 'incoming':{
        const r=this.origin.length()
        this.bolt.copy(this.origin).multiplyScalar(M.lerp(1,.19/r,Math.min(1,this.time/this.duration)))
        if(this.bolt.length()<=this.shield){
          this.origin.copy(this.bolt)
          this.set('returning')
        }else if(this.time>=this.duration){
          this.hull--
          this.impact.copy(this.bolt)
          this.set('hit')
        }
        break
      }
      case 'returning':
        this.bolt.lerpVectors(this.origin,ship,Math.min(1,this.time/.48))
        if(this.time>=.48){
          this.impact.copy(ship)
          this.down++
          this.set('break')
        }
        break
      case 'hit':
      case 'break':
        if(this.time>=1.25)this.set(!this.hull?'offline':this.down===count?'saved':'charge')
    }
  }
  hint(){
    const status=t('Маяк ','Beacon ')+this.hull+'/3  ·  '+t('Отбито ','Repelled ')+this.down+'/3  ·  '
    if(this.phase==='hit')return status+t('Пробой щита','Shield breached')
    if(this.phase==='returning'||this.phase==='break')return status+t('Заряд отражён','Shot reflected')
    if(!this.ready)return status+(this.shield?t('Щит активен','Shield active'):t('Перезарядка','Recharging'))
    if(this.warn)return status+t('R  ◇  Отразить сейчас','R  ◇  Reflect now')
    return status+t('Дождись заряда · R щит','Wait for the shot · R shield')
  }
  log(){
    if(this.phase==='saved')return t('Маяк спасён. Среди голосов экипажа слышен четвёртый передатчик. Он всё ещё зовёт перехватчиков.',
      'Beacon secure. A fourth transmitter is buried in the crew channel. It is still calling the interceptors.')
    if(this.phase==='offline'||this.phase==='away')return t('Связь прервана. Подлети к маяку у Веспера и нажми R для перезапуска.',
      'Link lost. Approach the Vesper beacon and press R to reconnect.')
    return ''
  }
}
