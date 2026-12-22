import {MathUtils as M,Quaternion,Vector3 as V} from 'three'
import {t} from './i18n.ts'
import {belly,type LandingSite,type SurfaceFlight} from './surface-flight.ts'

// A fixed route in the landing datum. The pilot transports their own frame
// over the sphere; odometer coordinates cannot locate another ship.
const up=new V(0,1,0)
const duration=6
export class Contact {
  phase:'silent'|'answer'|'escort'|'received'='silent'
  link=0
  elapsed=0
  departure=0
  range=Infinity
  bearing=0
  // Relative to the point on the reference sphere directly under Kepler, in metres.
  offset=new V()
  readonly origin=new Quaternion()
  private normal=new V()
  private local=new V()
  private inv=new Quaternion()
  private anchor=new V()
  private closing=false
  private inRange=false

  update(dt:number,frame:Quaternion,pilot:SurfaceFlight|null,radius:number,site:LandingSite,floor:number){
    if(this.phase==='silent')return
    if(this.phase==='received'){
      if(this.departure>=8)return
      this.departure+=dt
    }
    if(this.phase==='escort'&&this.range<700&&!pilot?.cruise){
      // Hold station if the player slows down. Restore separation when close.
      this.elapsed+=dt*(1.28-.95*M.smoothstep(this.range,275,630))
    }
    const s=this.elapsed,leave=Math.min(9,this.departure)
    // The scout waits when separated. It circles back along its own track
    // after a missed pass, avoiding an unbounded chase across the planet.
    const north=1780+3000*Math.sin(s*.08)+leave*leave*32
    const east=54*Math.sin(s*.52)
    this.anchor.set(east,radius,-north).normalize().applyQuaternion(this.origin)
    this.normal.copy(up).applyQuaternion(frame)
    this.inv.copy(frame).invert()
    this.local.copy(this.anchor).applyQuaternion(this.inv)
    this.bearing=Math.atan2(this.local.x,-this.local.z)+(pilot?.heading??0)
    this.bearing=M.radToDeg(Math.atan2(Math.sin(this.bearing),Math.cos(this.bearing)))
    this.range=this.anchor.distanceTo(this.normal)*radius
    this.inRange=false
    this.closing=false
    if(this.range>10000||pilot?.cruise)return
    const h=site.ground(this.local.x*radius/this.local.y,-this.local.z*radius/this.local.y)
    this.offset.subVectors(this.anchor,this.normal).multiplyScalar(radius)
      .addScaledVector(this.anchor,h+101+12*Math.sin(1.7*s)+leave*leave*51)
    this.local.copy(this.offset).applyQuaternion(this.inv)
    this.local.y-=pilot?.position.y??floor+belly
    this.range=this.local.length()
    this.inRange=this.range<=490
    if(this.phase!=='escort'||!pilot)return
    const along=-pilot.velocity.z*Math.cos(pilot.heading)-pilot.velocity.x*Math.sin(pilot.heading)
    this.closing=this.range<700&&Math.abs(this.bearing)<48&&along>120&&along<355
    if(this.closing)this.link=Math.min(duration,this.link+dt)
    if(this.link>=duration)this.phase='received'
  }

  transmit(frame:Quaternion,yaw:number,known:Set<string>){
    if(this.phase==='silent'||(this.phase!=='received'&&this.range>9000)){
      this.elapsed=0
      this.origin.copy(frame).multiply(new Quaternion().setFromAxisAngle(up,yaw))
      this.phase='answer'
      return t('На позывной ответил чужой корабль. Подлети ближе 490 м и нажми R.',
        'Unknown ship answering ahead. Close to 490 m and press R.')
    }
    if(this.phase==='answer'&&this.inRange){
      this.phase='escort'
      return t('Он передаёт фрагменты памяти. Держись за ним 6 с. Тяга ×0,5 и W.','Memory transfer. Follow for 6 s. Set throttle to ×0.5 and hold W.')
    }
    return this.hint(known)
  }
  hint(known:Set<string>){
    if(this.phase==='silent')return t('R · передать позывной Orpheus','R · transmit Orpheus call sign')
    if(this.phase==='received')return t('Пакет Orpheus · P — журнал','Orpheus packet · P for log')
    if(this.range>9000)return t('Вне зоны · R вызвать снова','Out of range · R to recall')
    const turn=Math.abs(this.bearing)<4?'↑':(this.bearing>0?'→':'←')+Math.round(Math.abs(this.bearing))+'°'
    const range=this.range>=1000?(this.range/1000).toFixed(1)+' km':Math.round(this.range)+' m'
    const vertical=Math.abs(this.local.y)>180?(this.local.y>0?' ↑ ':' ↓ ')+Math.round(Math.abs(this.local.y))+' m':''
    const nav=turn+'  '+range+vertical+'  ·  '
    if(this.phase==='answer')return nav+(this.inRange?t('R · установить связь','R · link'):t('Сблизиться до 490 м','Close to 490 m'))
    const cue=this.range>=700?t('Догони корабль','Catch up'):this.closing?t('Приём','Receiving'):t('За ним · колесо ×0,5 + W','Follow · wheel ×0.5 + W')
    return nav+cue+'  '+Math.floor(100*this.link/duration)+'%'
  }
  next(known:Set<string>){
    if(this.phase!=='received')return 'vela'
    return !known.has('relay')?'relay':!known.has('beacon')?'beacon':null
  }
  log(known:Set<string>){
    if(this.phase!=='received')return ''
    if(!known.has('relay'))return t('Получен ключ. Сканируй станцию Kestrel.','Key received. Scan Kestrel station.')
    if(!known.has('beacon'))return t('Kestrel · «Они вывели нас из тени». Сканируй маяк у Веспера.','Kestrel · “They led us out of the shadow.” Scan the Vesper beacon.')
    return t('Orpheus · «Это не их корабль, Кеплер. Это наш спасательный зонд. Мы отправили его за вами через девять лет».',
      'Orpheus · “That wasn’t their ship, Kepler. It was our rescue probe. We sent it back for you nine years from now.”')
  }
}
