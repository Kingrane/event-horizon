import {Quaternion,Vector3} from 'three'
import {t} from './i18n.ts'

// All offsets in metres, relative to the first touchdown, along a great circle.
export const nixDistance=4800
export const nixReach=450
export class NixReceiver {
  recovered=false
  range=Infinity
  bearing=0
  private horizontal=Infinity
  private offset=new Vector3()
  private inv=new Quaternion()
  locate(frame:Quaternion,heading:number,height:number,radius:number){
    const a=nixDistance/radius
    const to=this.offset.set(0,Math.cos(a),-Math.sin(a)).multiplyScalar(radius)
      .applyQuaternion(this.inv.copy(frame).invert())
    to.y-=radius+height
    this.horizontal=Math.hypot(to.x,to.z)
    this.range=to.length()
    const turn=Math.atan2(to.x,-to.z)+heading
    this.bearing=Math.atan2(Math.sin(turn),Math.cos(turn))
  }
  hint(){
    if(this.recovered)return t('Запись принята · P → журнал · L орбита','Recording saved · P → log · L orbit')
    if(this.range<=nixReach)return t('R · Принять запись из-подо льда','R · Receive buried recording')
    const km=(this.range/1000).toFixed(1)+t(' км',' km')
    if(this.horizontal<nixReach)return t('Сигнал внизу · Ctrl снижение','Signal below · Ctrl descend')
    const turn=Math.round(this.bearing*180/Math.PI)
    if(this.range<980&&Math.abs(turn)<10)return km+t(' · Отпусти W у огней',' · Release W at the lights')
    const course=Math.abs(turn)<6?t('W вдоль разлома','W follow the rift')
      :(turn<0?'← ':'→ ')+Math.abs(turn)+'°'
    return t('Сигнал ','Signal ')+km+' · '+course
  }
  log(saved:boolean){
    if(!this.recovered)return ''
    return t('Никс · «Kepler, не отвечай на вызов». Бортовой номер совпадает с нашим. Дата записи — через девять лет.',
      'Nix · “Kepler, do not answer the call.” Our own registry. Recorded nine years from now.')+
      (saved?t(' Четвёртый передатчик вызвал перехватчиков нашим кодом.',' The fourth transmitter summoned the interceptors with our code.'):'')
  }
}
