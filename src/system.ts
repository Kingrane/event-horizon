import { Vector3 as V } from 'three'

import {GRAVITY,TRANSFER} from './scale.ts'
import {getLang} from './i18n.ts'
import {fractalReturn,fractalCore,fractalEcho,resolveFractalContact} from './fractal.ts'
import {manifoldReturn,manifoldNode,manifoldEcho,resolveManifoldContact} from './manifold.ts'
import {quasarReturn,quasarCoreTarget,quasarJetNorth,quasarTorusRim} from './quasar.ts'
import {supernovaReturn,supernovaCore,supernovaRingPoint,supernovaFilament,supernovaBlastWave} from './supernova.ts'
import {tesseractToContinuum,tesseractToVesper,tesseractToWhite,tesseractToFractal,tesseractToQuasar,tesseractToSupernova,tesseractToManifold,tesseractReturn} from './tesseract4d.ts'

export type Site={
  id:string; name:string; nameEn:string; log:string; logEn:string; p:V; radius:number; stop:number; w:number
}
function site(id:string,name:string,nameEn:string,p:V,radius:number,stop:number,log:string,logEn:string,w=0):Site{
  return {id,name,nameEn,log,logEn,p,radius,stop,w}
}
export const siteName=(s:Site)=>getLang()==='en'?s.nameEn:s.name
export const siteLog=(s:Site)=>getLang()==='en'?s.logEn:s.log
export const giant=new V(-655,126,-795), ember=new V(558,-111,-82), station=new V(241,91,633)
export const exit=new V(6,2,-23), ice=new V(9,-1.7,3), prism=new V(-9.6,2.6,-11.2), vesperReturn=new V(10,4.5,16)
export const whiteExit=new V(-11,-1.5,-18), returnGate=new V(-9.5,2.2,-12), relicShard=new V(11,2.8,9)
export const fractalExit=new V(11.5,-1.5,-17.5)
export const quasarExit=new V(0.0,4.8,-22.0)
export const tesseractExit=new V(-4,-4,-14)
export const supernovaExit=new V(-9.2,4.4,-16.0)
export const manifoldExit=new V(5.8,-4.8,-14.2)
export const WHITE_W=-0.5, FRACTAL_W=0.5
export const sol=new V(-1260,-261,595)
export const sites:Site[][]=[
 [
  site('relay','Kestrel  ·  Тихая станция','Kestrel  ·  Silent station',station,.53,1.48,
    'Последняя передача, день 143. «Мы потеряли Orpheus в тени. Его часы всё ещё идут».',
    'Last transmission, day 143. “We lost Orpheus inside the shadow. Her clock is still ticking.”'),
  site('giant','Lyra  ·  Система колец','Lyra  ·  Ring system',giant,20,61,
    'Повторяющийся импульс в тени колец. Интервалы совпадают с пропавшим бортовым самописцем Orpheus.',
    'A repeating pulse in the ring shadows. The intervals match Orpheus’ missing flight recorder.'),
  site('ember','Cinder  ·  Приливный разлом','Cinder  ·  Tidal fracture',ember,2.4,6.9,
    'Планета распадается. Обломки исследовательского зонда передают сигнал из потока магмы.',
    'The planet is coming apart. Fragments of a survey probe are transmitting from inside the magma stream.'),
  site('belt','The Drift  ·  Пояс обломков','The Drift  ·  Debris belt',new V(489,-121,646),0,1.4,
    'Самописец застрял в никелевом камне. «Сигнал приходит раньше, чем мы его отправляем. Следуй за золотой нитью».',
    'A recorder lodged in a nickel boulder. “The signal returns before we send it. Follow the gold thread.”'),
  site('sable','Sable  ·  Захваченная луна','Sable  ·  Captured moon',new V(-215,87,-258),5.8,17.2,
    'Радиотень движется вдоль края. Девять секунд эхо несёт голос твоего собственного штурмана.',
    'A radio shadow moves along the rim. For nine seconds the echo carries the voice of your own navigator.'),
  site('sol','Эос  ·  Янтарная звезда','Eos  ·  Amber star',sol,22,78,
    'В спектре Эос — след автоматической передачи. Две планеты, один позывной Orpheus.',
    'A carrier hides in the spectrum of Eos. Two planets, one Orpheus call sign.'),
  site('nereid','Нереида  ·  Океан','Nereid  ·  Ocean world',sol.clone(),8,26,
    'Кислород и метан сосуществуют в атмосфере. На мелководье меняется спектр отражения. Возможная биосфера.',
    'Oxygen and methane coexist. Reflectance shifts in the shallows. Possible biosphere.'),
  site('cirrus','Циррус  ·  Ледяной гигант','Cirrus  ·  Ice giant',sol.clone(),18,57,
    'Радиошум полярных бурь прерывается каждые 143 секунды. В паузах слышен маяк Нереиды.',
    'Polar static cuts out every 143 seconds. In the gaps, a beacon from Nereid.'),
  site('comet','Валькирия  ·  Комета','Valkyrie  ·  Comet',new V(-340,142,315),0.55,5.4,
    'Долгопериодическая комета теряет лёд под излучением ядра. Внутри голубого ионного хвоста фиксируется слабая несущая.',
    'A long-period comet sheds ice under the core’s radiation. A faint carrier rides inside its blue ion tail.'),
  site('rime','Иней  ·  Соляные разломы','Rime  ·  Salt fractures',sol.clone(),5.6,17,
    'Под белой коркой движется рассол. Окислы железа обводят края древних разломов.',
    'Brine moves beneath the white crust. Iron oxides trace the edges of ancient fractures.'),
  site('ochre','Охра  ·  Газовый гигант','Ochre  ·  Gas giant',sol.clone(),23,69,
    'Два вихря на границе медного пояса движутся навстречу друг другу. Верхние облака отбрасывают тени на нижнюю деку.',
    'Two vortices converge at the copper belt. High clouds cast shadows across the lower deck.'),
  site('lyraMoon1','Веста  ·  Спутник Лиры','Vesta  ·  Lyra moon',giant.clone(),1.36,4.2,
    'Ледяная луна в расчищенной щели колец Лиры. При взгляде с поверхности кольца встают дугой через всё небо.',
    'An icy moon orbiting inside Lyra’s cleared ring lane. From the ground, the rings arch across the entire sky.'),
  site('lyraMoon2','Талло  ·  Спутник Лиры','Thallo  ·  Lyra moon',giant.clone(),.92,3.1,
    'Пыльный бронзовый спутник внешней кромки. На обветренных хребтах оседает мелкий лёд из колец.',
    'A dusty bronze outer moon. Fine frost swept from the rings settles along its weathered ridges.'),
  site('lyraMoon3','Эйра  ·  Спутник Лиры','Eira  ·  Lyra moon',giant.clone(),.57,2.2,
    'Крошечный тёмный осколок на дальней орбите Лиры. Слабая гравитация и резкие тени от диска.',
    'A tiny dark slate shard on Lyra’s outer orbit. Low gravity and razor-sharp shadows from the disk.'),
  site('nereidMoon','Селен  ·  Луна Нереиды','Selen  ·  Nereid moon',sol.clone(),1.9,5.8,
    'Светлый кратерный спутник над бирюзовыми океанами Нереиды. С его плато видны обе — океанский мир и звезда Эос.',
    'A pale cratered moon circling Nereid’s turquoise oceans. Both the ocean world and Eos rise cleanly above its plateaus.'),
  site('vela','Вела  ·  Живая дельта','Vela  ·  Living delta',sol.clone(),6.7,21,
    'Ночью устья рек светятся в такт сигналу Orpheus. Садись на L и передай позывной на R.',
    'At night the estuaries pulse in time with Orpheus. Land with L and transmit the call sign with R.')
 ],
 [
  site('tessGate','Обратный разлом  ·  Тессеракт','Return fold  ·  Tesseract',tesseractExit,0,0,
    'Чёрная дыра возврата обратно в Тессеракт. Пролети внутрь, чтобы выйти к порталам.',
    'Black hole return fold back to the Tesseract hub. Fly inside to return to the portals.'),
  site('memory','Orpheus  ·  Эхо','Orpheus  ·  Echo',new V(-5,1,-9),0,2.4,
    '«Мы шли не за маяком. Мы шли за тобой». Отметка времени — завтра.',
    '“We were not following a beacon. We were following you.” The timestamp is tomorrow.',-.45)
 ],
 [
  site('ice','Nix  ·  Ледяная луна','Nix  ·  Ice moon',ice,2.23,6,
    'Двойное эхо подо льдом. Один разлом вспыхивает раньше импульса Веспера. L — спуск.',
    'A double echo under the ice. One fracture lights up before Vesper pulses. L to descend.'),
  site('beacon','Orpheus  ·  Спасательный маяк','Orpheus  ·  Rescue beacon',new V(-6,2.2,8),.24,.92,
    '«Kepler, мы принимаем ваш сигнал. Мы ждём девять лет». Далее идёт список экипажа. Все живы.',
    '“Kepler, we have your signal. We have been waiting nine years.” A crew manifest follows. Everyone is alive.'),
  site('star','Vesper  ·  Пульсар','Vesper  ·  Pulsar',new V(),.97,4.7,
    'Маяк заимствует ритм у этого пульсара. Сообщение прошло обе системы за один удар.',
    'The beacon borrows its cadence from this pulsar. The message has crossed both systems in a single beat.'),
  site('vesperReturn','Обратный разлом  ·  Чёрная дыра','Return fold  ·  Black hole',vesperReturn,0,0,
    'Обратная петля из системы Vesper к горизонту событий первой системы.',
    'A fold from the Vesper system back to the primary system event horizon.'),
  site('prism','Опал  ·  Призматический мир','Opal  ·  Prismatic world',prism,2.15,6.2,
    'Тёмные обсидиановые террасы, прорезанные изумрудно-медными минеральными жилами. Свет пульсара зажигает грани кристаллов.',
    'Dark obsidian terraces veined with emerald-copper minerals. Pulsar light catches every crystalline facet.')
 ],
 [
  site('returnFold','Обратный разлом  ·  Чёрная дыра','Return fold  ·  Black hole',returnGate,0,0,
    'Петля обратно к горизонту событий. Пролети внутрь, чтобы вернуться в первую систему.',
    'A fold back to the event horizon. Fly inside to return to the primary system.'),
  site('whiteCore','Белый горизонт  ·  Выброс','White horizon  ·  Outflow',new V(),1.5,6.2,
    'Время здесь течёт наружу. Антигравитация отталкивает материю — ничего не способно упасть внутрь.',
    'Time flows outward here. Repulsive curvature pushes matter away — nothing can fall inside.'),
  site('relic','Осколок  ·  След инверсии','Relic shard  ·  Inverted trace',relicShard,.8,2.6,
    'Обломок корпуса без даты. Пломбы целы, но металл помнит нагрев из будущего.',
    'A hull fragment without a timestamp. The seals are intact, yet the alloy remembers heat from tomorrow.')
 ],
 [
  site('fractalReturn','Обратный разлом  ·  Чёрная дыра','Return fold  ·  Black hole',fractalReturn,0,0,
    'Выход из фрактального чертога обратно к горизонту событий. Пролети внутрь, чтобы вернуться.',
    'Exit from the fractal vault back to the event horizon. Fly inside to return.'),
  site('fractalCore','Ядро решётки  ·  Узел','Lattice core  ·  Node',fractalCore,.7,2.4,
    'Геометрия повторяет саму себя до масштаба пыли. Стены твёрдые — каждый свод существует физически.',
    'The geometry repeats itself down to dust. The walls are solid — every vault exists physically.'),
  site('fractalEcho','Эхо Hoskins  ·  Реликвия','Hoskins echo  ·  Relic',fractalEcho,.7,2.4,
    'След старой картографии за краем времени. Сигнал отражается от колонн, не теряя формы.',
    'A trace of old cartography beyond the edge of time. The signal bounces between pillars without losing shape.')
 ],
 [
  site('quasarReturn','Обратный разлом  ·  Чёрная дыра','Return fold  ·  Black hole',quasarReturn,0,0,
    'Обратная петля к горизонту событий первой системы. Пролети внутрь, чтобы вернуться.',
    'A fold back to the primary system event horizon. Fly inside to return.'),
  site('quasarCore','Квазар  ·  Сингулярность','Quasar  ·  Core',quasarCoreTarget,1.6,14,
    'Сверхмассивная чёрная дыра питает безграничный океан плазмы. Энергия ядра превышает свечение целой галактики.',
    'A supermassive black hole feeds an endless ocean of plasma. The core outshines an entire galaxy.'),
  site('quasarJetNorth','Северный джет  ·  Ударный фронт','North jet  ·  Shock front',quasarJetNorth,0,10,
    'Магнитные жгуты плазмы разгоняются вдоль оси вращения. Ударные уплотнения уходят на десятки тысяч световых лет.',
    'Braided magnetic filaments accelerate along the spin axis. Shock knots race outward for tens of thousands of light-years.'),
  site('quasarTorus','Пылевой тор  ·  Внешняя стена','Dusty torus  ·  Outer wall',quasarTorusRim,0,18,
    'Колоссальное кольцо межзвёздной пыли поглощает звёздный свет, вспыхивая золотом на обращённой к ядру кромке.',
    'A colossal ring of interstellar dust swallows starlight while blazing molten gold along its inner rim.')
 ],
 [
  site('supernovaReturn','Обратный разлом  ·  Чёрная дыра','Return fold  ·  Black hole',supernovaReturn,0,0,
    'Обратная петля к горизонту событий первой системы. Пролети внутрь, чтобы вернуться.',
    'A fold back to the primary system event horizon. Fly inside to return.'),
  site('supernovaCore','Остаток  ·  Нейтронная звезда','Remnant  ·  Neutron star',supernovaCore,1.5,14,
    'Молодой компактный остаток подсвечивает изнутри бирюзовую полость пульсарного ветра.',
    'A young compact remnant lights the electric cyan pulsar wind cavity from within.'),
  site('supernovaRing','Кольцо  ·  Ударный фронт','Shock ring  ·  Knots',supernovaRingPoint,0,12,
    'Экваториальное кольцо с яркими узелками плазмы напоминает остаток сверхновой SN 1987A.',
    'An equatorial ring dotted with glowing shock knots echoes the remnant of SN 1987A.'),
  site('supernovaFilament','Волокна  ·  H-альфа / O-III','Filaments  ·  H-alpha / O-III',supernovaFilament,0,12,
    'Переплетённые нити ионизированного водорода, кислорода и серы можно пересекать насквозь.',
    'Tangled tendrils of ionized hydrogen, oxygen and sulfur open to free flight.'),
  site('supernovaBlast','Фронт взрыва  ·  Внешняя дуга','Blast wave  ·  Outer Veil',supernovaBlastWave,0,14,
    'Тонкая прозрачная ударная волна уходит в глубокий космос, подобно туманности Вуаль.',
    'A razor-thin translucent shock arc expands into deep space like the Veil Nebula.')
 ],
 [
  site('continuumGate','Континуум  ·  Срезы времени','Continuum  ·  Time slices',tesseractToContinuum,0,0,
    'Бывший мир за горизонтом событий с записью траектории корабля и сдвигом времени Z / X.',
    'The former realm beyond the event horizon holding your flight recording and W-time shifts.'),
  site('tessVesper','Апертура  ·  Веспер','Aperture  ·  Vesper',tesseractToVesper,0,0,
    'Переход к пульсару Веспер, ледяной луне Nix и спасательному маяку Orpheus.',
    'Portal leading to pulsar Vesper, icy moon Nix and the Orpheus rescue beacon.'),
  site('tessWhite','Выворот  ·  Белая дыра','Inversion  ·  White hole',tesseractToWhite,0,0,
    'Переход в инверсию времени с отталкивающим белым горизонтом.',
    'Portal opening onto the time-inverted repulsive white horizon.'),
  site('tessFractal','Чертог  ·  Фрактал','Vault  ·  Fractal',tesseractToFractal,0,0,
    'Трёхмерный фрактальный чертог со свободным полётом среди колонн и сводов.',
    'Three-dimensional fractal vault open to free flight among arches and pillars.'),
  site('tessQuasar','Квазар  ·  Корона','Quasar  ·  Corona',tesseractToQuasar,0,0,
    'Сверхмассивное ядро с релятивистскими джетами и объёмным пылевым тором.',
    'Supermassive core with relativistic jets and a volumetric dusty torus.'),
  site('tessSupernova','Сверхновая  ·  Остаток','Supernova  ·  Remnant',tesseractToSupernova,0,0,
    'Расширяющиеся оболочки и ударные волокна взорвавшейся звезды.',
    'Expanding ionized shells and shock filaments of a shattered star.'),
  site('tessManifold','Аполлоний  ·  Калейдоскоп','Apollonian  ·  Kaleidoscope',tesseractToManifold,0,0,
    'Физический 3D-каньон из кружевных Аполлониевых сфер с объёмным светом и свободным полётом.',
    'Physical 3D canyon of Apollonian lace spheres with volumetric light and free flight.'),
  site('tessReturn','Обратный разлом  ·  Чёрная дыра','Return fold  ·  Black hole',tesseractReturn,0,0,
    'Чёрная дыра возврата обратно в первую систему.',
    'Black hole return fold back to the primary system.')
 ],
 [
  site('manifoldReturn','Обратный разлом  ·  Чёрная дыра','Return fold  ·  Black hole',manifoldReturn,0,0,
    'Выход из Аполлониева каньона обратно к горизонту событий первой системы.',
    'Exit from the Apollonian canyon back to the primary event horizon.'),
  site('manifoldNode','Нефритовый грот  ·  Узел','Jade grotto  ·  Node',manifoldNode,.65,2.2,
    'Стены кружевные и физически твёрдые — пролетай сквозь изгибы извилистого тоннеля.',
    'Every lace arch is physically solid — weave through the winding tunnel bends.'),
  site('manifoldEcho','Опаловая глубина  ·  Эхо','Opal depth  ·  Echo',manifoldEcho,.65,2.2,
    'Сияющие слои Аполлониева пространства меняют спектр от нефрита к сливовому и золоту.',
    'Luminous Apollonian layers shift from jade and mint through plum into molten gold.')
 ]
]
export function random(seed:number){
  return ()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
}
type Rock={p:V;radius:number;seed:number;heat:number}
const rng=random(3819)
export const rocks:Rock[]=[]
for(let i=0;i<610;i++){
  const arc=i<190
  const angle=arc?.6482+(rng()-.5)*.0075:rng()*Math.PI*2
  const r=810.2+(rng()-.5)*(arc?7.2:4.6)
  const p=new V(Math.sin(angle)*r,-121+(rng()-.5)*(arc?2.45:1.55),Math.cos(angle)*r)
  if(p.distanceTo(sites[0][3].p)<.65)continue
  rocks.push({p,radius:.024+Math.pow(rng(),4)*.31,seed:rng(),heat:0})
}
for(let i=0;i<190;i++){
  const t=rng(), q=t*3.1
  const p=ember.clone().multiplyScalar(.997-t*.22)
  p.x-=17.*Math.sin(q)+.4*(rng()-.5)
  p.z+=t*t*4.7+.49*(rng()-.5)
  p.y+=.5*(rng()-.5)
  rocks.push({p,radius:.014+rng()**4*.155*(1.-t),seed:rng(),heat:1.-t*.8})
}
export const moons=[{r:1.36,d:34.25,t:.55},{r:.92,d:46.8,t:3.74},{r:.57,d:51.35,t:1.2}]
const moonX=new V(1,.28,0).normalize()
const moonZ=moonX.clone().cross(new V(-.28,1,-.21)).normalize()
export function moonPosition(m:typeof moons[number],time:number,to:V,center=giant){
  const a=m.t+time*.032*(24/m.d)**1.5
  return to.copy(center).addScaledVector(moonX,m.d*Math.cos(a)).addScaledVector(moonZ,m.d*Math.sin(a))
}
const nMoonX=new V(.94,.18,.29).normalize()
const nMoonZ=nMoonX.clone().cross(new V(-.12,1,.21)).normalize()
export function nereidMoonPos(time:number,to:V,center:V){
  const a=1.15+time*.018
  return to.copy(center).addScaledVector(nMoonX,28*Math.cos(a)).addScaledVector(nMoonZ,28*Math.sin(a))
}
const north=new V(0,1,0)
const speeds=sites[0].map(site=>Math.sqrt(GRAVITY/site.p.length()**3))
export class Orrery {
  readonly bodies=sites[0].map(site=>({...site,p:site.p.clone(),velocity:new V()}))
  readonly rocks=rocks.map(r=>r.p.clone())
  constructor(){this.at(0)}
  time=0
  at(t:number){
    this.time=t
    for(let i=0;i<this.bodies.length;i++){
      const body=this.bodies[i]
      // Local circular orbits in an inclined plane, carried by Eos.
      // Use the analytic derivative for station keeping and rendezvous.
      if(i===6||i===7||i===9||i===10||i===15){
        const star=this.bodies[5],r=i===6?156:i===7?286:i===9?396:i===15?226:536,rate=Math.sqrt(1620/r**3)
        const a=t*rate+(i===6?2.36:i===7?4.09:i===9?.51:i===15?5.38:2.81),x=r*Math.cos(a),z=r*Math.sin(a)
        body.p.set(x,.28*z,.96*z).add(star.p)
        body.velocity.set(-z,.28*x,.96*x).multiplyScalar(rate).add(star.velocity)
        continue
      }
      if(i>=11&&i<=13){
        const m=moons[i-11],parent=this.bodies[1]
        const rate=.032*(24/m.d)**1.5,a=m.t+t*rate
        moonPosition(m,t,body.p,parent.p)
        body.velocity.copy(parent.velocity)
          .addScaledVector(moonX,-m.d*rate*Math.sin(a))
          .addScaledVector(moonZ,m.d*rate*Math.cos(a))
        continue
      }
      if(i===14){
        const parent=this.bodies[6],rate=.018,a=1.15+t*rate
        nereidMoonPos(t,body.p,parent.p)
        body.velocity.copy(parent.velocity)
          .addScaledVector(nMoonX,-28*rate*Math.sin(a))
          .addScaledVector(nMoonZ,28*rate*Math.cos(a))
        continue
      }
      body.p.copy(sites[0][i].p).applyAxisAngle(north,t*speeds[i])
      body.velocity.crossVectors(north,body.p).multiplyScalar(speeds[i])
    }
  }
  get streamAngle(){return speeds[2]*this.time}
  moveRocks(){
    const a=this.streamAngle,b=this.time*speeds[3]
    const ca=Math.cos(a),sa=Math.sin(a),cb=Math.cos(b),sb=Math.sin(b)
    for(let i=0;i<rocks.length;i++){
      const {p,heat}=rocks[i], c=heat?ca:cb,s=heat?sa:sb
      this.rocks[i].set(p.x*c+p.z*s,p.y,p.z*c-p.x*s)
    }
  }
}
const delta=new V(),moon=new V()
export function resolveContacts(p:V,v:V,world:number,time:number,system?:Orrery){
  // Check the swept segment even at automatic transfer speed
  // so a small rock cannot be skipped at boost speed.
  const speed=v.lengthSq()
  function hit(at:V,r:number){
    delta.subVectors(p,at)
    const limit=r+(world===0?.002:.016)
    if(delta.lengthSq()>(limit+(TRANSFER+6)/120)**2)return
    if(speed>0){
      const dot=delta.dot(v)
      const discriminant=dot*dot-speed*(delta.lengthSq()-limit*limit)
      if(discriminant<0)return
      const entry=(dot+Math.sqrt(discriminant))/speed
      if(entry>=0&&entry<=1/120)delta.addScaledVector(v,-entry)
    }
    if(delta.lengthSq()>limit*limit+1e-8)return
    if(delta.lengthSq()<1e-10)delta.copy(v).negate()
    if(delta.lengthSq()<1e-10)delta.set(0,1,0)
    delta.normalize()
    p.copy(at).addScaledVector(delta,limit+.0002)
    v.addScaledVector(delta,-1.14*Math.min(0,v.dot(delta)))
    v.multiplyScalar(.62)
  }
  const targets=world===0&&system?system.bodies:sites[world]
  for(const body of targets)if(body.radius)hit(body.p,body.radius)
  if(world===4){resolveFractalContact(p,v);return}
  if(world===8){resolveManifoldContact(p,v,time);return}
  if(world!==0)return
  if(!system&&p.distanceToSquared(targets[1].p)<3100)for(const m of moons)hit(moonPosition(m,time,moon,targets[1].p),m.r)
  if(p.y< -61&&p.y> -125){
    system?.moveRocks()
    for(let i=0;i<rocks.length;i++)hit(system?.rocks[i]??rocks[i].p,rocks[i].radius)
  }
}
