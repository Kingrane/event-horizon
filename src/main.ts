import './style.css'
import {eventDuration} from './disruption.ts'
import {surfaceBoost} from './surface-flight.ts'
import {SURFACE_IDS} from './surface-profiles.ts'
import {openCatalog} from './catalog.ts'
import { MathUtils as M, Vector3 } from 'three'
import { sites, siteName, siteLog, WHITE_W, FRACTAL_W } from './system.ts'
import { Flight, forward, modes } from './flight.ts'
import { createRenderer } from './renderer.ts'
import { Sound } from './audio.ts'
import { MASS,LIGHT_SPEED,BOOST,METRES_PER_UNIT } from './scale.ts'
import { t, getLang, toggleLang, onLang } from './i18n.ts'

const el=<T extends HTMLElement=HTMLElement>(id:string)=>document.getElementById(id) as T
const canvas=el<HTMLCanvasElement>('flight'), panel=el<HTMLDialogElement>('panel'), guidePanel=el<HTMLDialogElement>('guidePanel')
const catalog=el<HTMLDialogElement>('catalog')
const loading=el('loading')
const keys=new Set<string>(), empty=new Set<string>()
const cameraNamesRu=['Погоня','Орбитальная','Пролёт','Масштаб','Свободная','Кокпит']
const touchDevice=matchMedia('(pointer: coarse)').matches||matchMedia('(hover: none)').matches
if(touchDevice)document.body.classList.add('touch')
let flight=new Flight()
function loadingStage(ru:string,en:string){
  const text=document.getElementById('loadingText')
  if(text)text.textContent=t(ru,en)
}
async function start(){
  loadingStage('Инициализация полёта','Initializing flight')
  const view=await createRenderer(canvas)
  flight.site=view.site
  const {rig}=view, sound=new Sound()
  let bhView=view.view
  const bhBtn=el<HTMLButtonElement>('bhView'), langBtn=el<HTMLButtonElement>('lang')
  const setView=(n:number)=>{
    bhView=n===2?2:1
    view.setView(bhView)
    bhBtn.textContent=t('Вид '+bhView,'View '+bhView)
    sound.event('view')
    tell(t('Вид чёрной дыры '+bhView,'Black hole view '+bhView))
  }
  bhBtn.textContent=t('Вид '+bhView,'View '+bhView)
  bhBtn.onclick=()=>setView(bhView===1?2:1)
  langBtn.textContent=getLang().toUpperCase()
  langBtn.onclick=()=>toggleLang()
  const ticks=el('ticks')
  // Minimal HUD labels floating directly above each of the 6 Tesseract portals.
  const portalLayer=document.createElement('div')
  portalLayer.id='portalLabels'
  Object.assign(portalLayer.style,{position:'fixed',inset:'0',pointerEvents:'none',zIndex:'4'})
  el('interface').appendChild(portalLayer)
  const portalTags=sites[7].map(()=>{
    const tag=document.createElement('span')
    Object.assign(tag.style,{
      position:'absolute',transform:'translate(-50%,-100%)',whiteSpace:'nowrap',
      font:'600 10px/1 "Inter",system-ui,sans-serif',letterSpacing:'.16em',textTransform:'uppercase',
      color:'rgba(246,232,206,.92)',padding:'4px 8px',borderRadius:'999px',
      background:'rgba(10,12,16,.62)',border:'1px solid rgba(255,216,156,.34)',
      textShadow:'0 1px 4px rgba(0,0,0,.85)',display:'none'
    })
    portalLayer.appendChild(tag)
    return tag
  })
  for(let i=-12;i<=12;i++){
    const tick=document.createElement('i')
    tick.textContent=String((i*30+360)%360).padStart(3,'0')
    tick.style.left=i*60+720+'px'
    ticks.append(tick)
  }
  let lastWorld=0,recordUntil=0,received=false
  function report(message:string){
    el('record').textContent=message
    recordUntil=flight.clock+7
  }
  let hud=true, notice=0,time=0,muted=false
  const touchUI=el('touch'), stickEl=el('stick'), knob=el('knob'), rotateEl=el('rotate')
  const coarse=matchMedia('(pointer: coarse)').matches||matchMedia('(hover: none)').matches
  const stick={x:0,y:0,id:null as number|null}
  function scan(){
    const target=flight.target
    const ready=!!target&&flight.p.distanceTo(target.p)<=Math.max(3,target.stop*1.5)
    const combat=flight.shieldControl
    const text=flight.scan()
    if(combat){
      if(!flight.defense.pulseAge)sound.event('pulse')
    }else{
      sound.event(ready?'scan':'deny')
      report(text)
    }
  }
  const touchAction=(code:string)=>{
    if(modalOpen()||flight.transit)return
    if(!sound.context&&!muted)toggleSound()
    if(code==='KeyN'){sound.event('signal');flight.cycleSite();recordUntil=0;if(!flight.target)tell(t('Навигация отключена','Navigation off'))}
    if(code==='KeyR')scan()
    if(code==='KeyJ'){flight.autopilot();sound.event(flight.auto?'approach':'signal');if(flight.auto){rig.change(0);recordUntil=0}}
    if(code==='KeyC'){sound.event('camera');rig.change((rig.mode+1)%modes.length);tell(t('Камера: '+cameraNamesRu[rig.mode],modes[rig.mode]+' camera'))}
  }
  function refreshTouch(){
    const landscape=innerWidth>innerHeight
    const coarseNow=matchMedia('(pointer: coarse)').matches||matchMedia('(hover: none)').matches
    const show=coarseNow||touchUI.classList.contains('active')
    const portrait=show&&!landscape
    touchUI.classList.toggle('active',show)
    touchUI.classList.toggle('portrait',portrait)
    rotateEl.classList.toggle('active',portrait)
    if(portrait)releaseStick()
  }
  function releaseStick(e?:PointerEvent){
    if(stick.id===null||(e&&e.pointerId!==stick.id))return
    stick.id=null;stick.x=stick.y=0
    knob.style.transform=''
    stickEl.classList.remove('held')
  }
  matchMedia('(orientation: portrait)').addEventListener('change',refreshTouch)
  matchMedia('(pointer: coarse)').addEventListener('change',refreshTouch)
  window.addEventListener('resize',refreshTouch)
  window.addEventListener('touchstart',()=>{
    if(document.body.classList.contains('touch'))return
    document.body.classList.add('touch')
    touchUI.classList.add('active')
    refreshTouch()
  },{once:true,passive:true})
  refreshTouch()
  const moveStick=(e:PointerEvent)=>{
    if(e.pointerId!==stick.id)return
    const r=stickEl.getBoundingClientRect()
    const cx=r.left+r.width/2, cy=r.top+r.height/2
    const max=r.width*.36
    let dx=e.clientX-cx, dy=e.clientY-cy
    const len=Math.hypot(dx,dy)
    if(len>max){dx*=max/len;dy*=max/len}
    stick.x=dx/max;stick.y=dy/max
    knob.style.transform='translate(calc(-50% + '+dx+'px),calc(-50% + '+dy+'px))'
  }
  stickEl.addEventListener('pointerdown',e=>{
    if(stick.id!==null)return
    stick.id=e.pointerId
    stickEl.setPointerCapture?.(e.pointerId)
    stickEl.classList.add('held')
    e.preventDefault()
    if(!sound.context&&!muted)toggleSound()
    moveStick(e)
  })
  stickEl.addEventListener('pointermove',moveStick)
  stickEl.addEventListener('pointerup',releaseStick)
  stickEl.addEventListener('pointercancel',releaseStick)
  stickEl.addEventListener('lostpointercapture',releaseStick)
  const bindTouch=(id:string,code:string)=>{
    const btn=el(id)
    const down=(e:PointerEvent)=>{
      e.preventDefault()
      if(btn.setPointerCapture)btn.setPointerCapture(e.pointerId)
      if(code==='KeyN'||code==='KeyR'||code==='KeyJ'||code==='KeyC'){touchAction(code);return}
if(flight.transit||modalOpen())return
      if(!sound.context&&!muted)toggleSound()
      keys.add(code)
      btn.classList.add('held')
    }
    const up=()=>{keys.delete(code);btn.classList.remove('held')}
    btn.addEventListener('pointerdown',down)
    btn.addEventListener('pointerup',up)
    btn.addEventListener('pointercancel',up)
    btn.addEventListener('lostpointercapture',up)
  }
  bindTouch('tBrake','KeyS');bindTouch('tThrust','KeyW');bindTouch('tBoost','ShiftLeft')
  bindTouch('tSignal','KeyN');bindTouch('tScan','KeyR');bindTouch('tApproach','KeyJ');bindTouch('tCamera','KeyC')
  rotateEl.addEventListener('click',refreshTouch)
  const tell=(text:string)=>{
    el('notice').textContent=text
    notice=2.2
  }
  function toggleSound(){
    sound.toggle();muted=!sound.active
    el('sound').setAttribute('aria-label',muted?t('Включить звук','Enable sound'):t('Выключить звук','Mute sound'))
    document.getElementById('waves')!.setAttribute('d',sound.active?'M16 9q3 3 0 6m3-9q6 6 0 12':'m16 10 5 5m0-5-5 5')
  }
  function renderEntries(){
    const entries=sites.flat().filter(s=>flight.discoveries.has(s.id))
    const logs=entries.map(s=>siteName(s)+'\n'+siteLog(s))
    const contact=flight.contact.log(flight.discoveries)
    const beacon=flight.defense.log()
    if(beacon)logs.unshift(t('Веспер · SOS','Vesper · SOS')+'\n'+beacon)
    if(contact)logs.unshift(t('Вела · Первый контакт','Vela · First contact')+'\n'+contact)
    const nix=flight.nix.log(flight.defense.phase==='saved')
    if(nix)logs.unshift(nix)
    el('entries').textContent=logs.join('\n\n')||t('Записей нет. Выберите сигнал клавишей N и подлетите с J. Нажмите R для сканирования ближайших объектов.','No recordings. Select a signal with N and approach with J. Press R to scan nearby objects.')
  }
  function updateRouteStatus(){
    const f=flight
    const rows=guidePanel.querySelectorAll('.routeTable li')
    rows.forEach(li=>li.classList.toggle('here',Number((li as HTMLElement).dataset.world)===f.world))
    const status=f.world===0
      ?t('Чёрная дыра, дистанция '+((f.p.length()/f.radiusUnit).toFixed(2))+' Rₛ','Black hole, distance '+((f.p.length()/f.radiusUnit).toFixed(2))+' Rₛ')
      :f.world===1
      ?t('Континуум, W '+(f.w>=0?'+':'')+f.w.toFixed(2)+(f.w<=WHITE_W?' — Выворот открыт':f.w>=FRACTAL_W?' — Чертог открыт':''),
         'Continuum, W '+(f.w>=0?'+':'')+f.w.toFixed(2)+(f.w<=WHITE_W?' — Inversion open':f.w>=FRACTAL_W?' — Vault open':''))
      :f.world===2
      ?t('Пульсар Веспер, дистанция '+(f.p.length().toFixed(2)),'Vesper pulsar, distance '+(f.p.length().toFixed(2)))
      :f.world===3
      ?t('Белая дыра, дистанция '+(f.p.length().toFixed(2)),'White hole, distance '+(f.p.length().toFixed(2)))
      :f.world===4
      ?t('Фрактальный чертог, координата '+f.p.length().toFixed(1),'Fractal vault, coordinate '+f.p.length().toFixed(1))
      :f.world===5
      ?t('Квазар, дистанция '+f.p.length().toFixed(1)+' Rₛ','Quasar, distance '+f.p.length().toFixed(1)+' Rₛ')
      :f.world===7?t('Тессеракт, W '+f.w.toFixed(2),'Tesseract, W '+f.w.toFixed(2))
      :f.world===8?t('Аполлоний, координата '+f.p.length().toFixed(1),'Apollonian, coordinate '+f.p.length().toFixed(1))
      :t('Сверхновая, дистанция '+f.p.length().toFixed(1),'Supernova, distance '+f.p.length().toFixed(1))
    el('routeNow').textContent=status
  }
  onLang(()=>{
    langBtn.textContent=getLang().toUpperCase()
    bhBtn.textContent=t('Вид '+bhView,'View '+bhView)
    el('sound').setAttribute('aria-label',muted?t('Включить звук','Enable sound'):t('Выключить звук','Mute sound'))
    if(journal.open)renderEntries()
    if(guidePanel.open)updateRouteStatus()
  })
  const journal=el<HTMLDialogElement>('journal')
  const modalOpen=()=>panel.open||guidePanel.open||journal.open||catalog.open
  function pause(){
    keys.clear()
    if(guidePanel.open)guidePanel.close()
    if(journal.open)journal.close()
    if(panel.open)panel.close()
    else {
      document.exitPointerLock?.()
      panel.showModal()
    }
  }
  function toggleJournal(){
    if(catalog.open||flight.transit)return
    keys.clear()
    if(guidePanel.open)guidePanel.close()
    if(panel.open)panel.close()
    if(journal.open){
      journal.close()
      return
    }
    document.exitPointerLock?.()
    renderEntries()
    journal.showModal()
  }
  function toggleGuide(){
    keys.clear()
    if(panel.open)panel.close()
    if(journal.open)journal.close()
    if(guidePanel.open)guidePanel.close()
    else {
      document.exitPointerLock?.()
      updateRouteStatus()
      guidePanel.showModal()
    }
  }
  let recapture=false
  function showSignals(){
    if(modalOpen()||flight.transit)return
    if(flight.landing){tell(t('Сначала завершите взлёт','Finish takeoff first'));return}
    keys.clear();releaseStick();rig.drag=false
    recapture=document.pointerLockElement===canvas
    if(recapture)document.exitPointerLock()
    openCatalog(catalog,flight,(index,fly)=>{
      if(!flight.selectSite(index))return
      recordUntil=0
      if(fly){flight.autopilot();rig.change(0)}
      sound.event(fly?'approach':'signal')
      closeCatalog()
    })
  }
  el('signals').onclick=showSignals
  // The dialog close event runs later and can swallow a fresh steering key.
  function closeCatalog(){
    catalog.close()
    if(recapture&&!modalOpen())canvas.requestPointerLock?.()?.catch(()=>{})
    recapture=false
  }
  el('catalogClose').onclick=closeCatalog
  catalog.oncancel=e=>{e.preventDefault();closeCatalog()}
  function reset(){
    if(catalog.open){recapture=false;catalog.close()}
    flight=new Flight()
    flight.site=view.site
    rig.change(0);rig.follow.identity()
    lastWorld=0;recordUntil=0;notice=0;received=false
    hud=true;time=0
    if(panel.open)panel.close()
    if(journal.open)journal.close()
    if(guidePanel.open)guidePanel.close()
  }
  function fullscreen(){
    if(document.fullscreenElement)void document.exitFullscreen()
    else void document.documentElement.requestFullscreen().catch(()=>tell(t('Полноэкранный режим недоступен','Fullscreen unavailable')))
  }
  el('controls').onclick=pause;el('close').onclick=pause;el('resume').onclick=pause
  el('journalBtn').onclick=toggleJournal;el('journalClose').onclick=()=>journal.close();el('journalResume').onclick=()=>journal.close()
  el('routes').onclick=toggleGuide;el('guideClose').onclick=toggleGuide;el('guideResume').onclick=toggleGuide
  el('sound').onclick=toggleSound;el('fullscreen').onclick=fullscreen
  el('reset').onclick=reset
  const reduced=el<HTMLInputElement>('reduced')
  reduced.checked=rig.reduced
  reduced.onchange=()=>rig.reduced=reduced.checked
  const quality=el<HTMLSelectElement>('quality')
  quality.onchange=()=>view.setQuality(quality.selectedIndex)
  window.addEventListener('keydown',e=>{
    if(catalog.open||e.defaultPrevented)return
    if(e.code==='Tab'&&!modalOpen()&&!e.altKey&&!e.ctrlKey&&!e.metaKey){
      e.preventDefault()
      if(!e.repeat)showSignals()
      return
    }
    if(e.code==='KeyP'&&!e.repeat){pause();return}
    if(e.code==='KeyK'&&!e.repeat){toggleJournal();return}
    if(e.code==='KeyU'&&!e.repeat){toggleGuide();return}
    if(modalOpen()||e.altKey||e.metaKey)return
    if(['Space','ControlLeft','ControlRight','ShiftLeft','ShiftRight'].includes(e.code))e.preventDefault()
    if(e.ctrlKey&&['KeyW','KeyS','KeyA','KeyD','KeyQ','KeyE'].includes(e.code))e.preventDefault()
    if(e.repeat)return
    keys.add(e.code)
    if(!muted&&!sound.context&&['KeyB','KeyW','ShiftLeft','ShiftRight','KeyA','KeyD','KeyN','KeyJ','KeyR'].includes(e.code))toggleSound()
    if(e.code==='KeyG')view.diagnostics.toggle()
    if(e.code==='F9'){e.preventDefault();view.diagnostics.toggleQuick()}
    if(e.code==='KeyV')setView(bhView===1?2:1)
    if(e.code==='KeyM')toggleSound()
    if(e.code==='KeyF')fullscreen()
    if(e.code==='KeyH')hud=!hud
    if(flight.transit)return
    if(e.code==='KeyY'&&!flight.world&&!flight.landing){
      const on=flight.eventAge()<0||flight.eventAge()>=eventDuration
      flight.disruptionStart=on?flight.clock:null
      tell(on?t('Приливное разрушение  ·  Y — завершить','Tidal disruption  ·  Y to end'):t('Обычный полёт','Normal flight'))
    }
    if(e.code==='KeyL'){
      if(flight.site?.ready===false){tell(t('Рельеф пока недоступен','Terrain not ready'));return}
      if(flight.toggleLanding()){
        rig.change(0)
        sound.event('approach')
        recordUntil=0
      }else tell(t('Выберите цель с отметкой «посадка» и подлетите на J','Choose a landing destination in Tab and approach with J'))
    }
    if(flight.landing&&['KeyN','KeyJ','KeyT','KeyO','KeyI'].includes(e.code))return
    if(e.code==='KeyN'){
      sound.event('signal')
      flight.cycleSite()
      recordUntil=0
      if(!flight.target)tell(t('Навигация отключена','Navigation off'))
    }
    if(e.code==='KeyR')scan()
    if(e.code==='KeyJ'){
      flight.autopilot()
      sound.event(flight.auto?'approach':'signal')
      if(flight.auto){rig.change(0);recordUntil=0}
    }
    if(e.code==='KeyC'){
      sound.event('camera')
      rig.change((rig.mode+1)%modes.length)
      tell(t('Камера: '+cameraNamesRu[rig.mode],modes[rig.mode]+' camera'))
    }
    if(e.code==='KeyI'){
      flight.auto=false;flight.stabilised=!flight.stabilised;flight.orbit=false;flight.tracking=false
      sound.event('toggle')
      tell(flight.stabilised?t('Стабилизатор включён','Stabilizer on'):t('Инерционный полёт','Inertial flight'))
    }
    if(e.code==='KeyT'){
      if(flight.world===7){tell(t('Tab — выбор портала · J — подлёт','Tab selects a portal · J approaches it'));return}
      flight.auto=false
      if(flight.world===1||flight.world===7){flight.selected=0}
      else flight.selected=-1
      flight.tracking=!flight.tracking
      sound.event('toggle')
      if(flight.tracking)rig.change(0)
      tell(flight.tracking?(flight.world===1||flight.world===7?t('Курс на выход','Tracking exit'):t('Слежение за центральным телом','Tracking central body')):t('Ручное управление','Manual steering'))
    }
    if(e.code==='KeyO'){
      if(flight.world===1||flight.world===3||flight.world===4||flight.world===7){tell(t(flight.world===3?'Антигравитация: орбита невозможна':'Здесь нет орбитального центра',flight.world===3?'Repulsive core: orbit unavailable':'No orbital center'));return}
      flight.selected=-1
      flight.toggleOrbit()
      sound.event(flight.orbit?'orbit':'toggle')
      tell(flight.orbit?t('Помощь орбите включена','Orbit assist engaged'):t('Помощь орбите выключена','Orbit assist off'))
    }
  })
  window.addEventListener('keyup',e=>keys.delete(e.code))
  window.addEventListener('blur',()=>{keys.clear();rig.drag=false})
  canvas.oncontextmenu=e=>e.preventDefault()
  canvas.addEventListener('pointerdown',e=>{
    if(e.pointerType==='touch'&&!sound.context&&!muted)toggleSound()
  },{passive:true})
  canvas.onmousedown=e=>{
    if(e.button===2)rig.drag=true
    if(e.button===0&&!document.pointerLockElement){
      if(matchMedia('(pointer: coarse)').matches||matchMedia('(hover: none)').matches)return
      canvas.requestPointerLock?.()?.catch(()=>tell(t('Потяните мышью для поворота','Drag to steer')))
      if(!sound.context&&!muted)toggleSound()
    }
  }
  window.addEventListener('mouseup',e=>{if(e.button===2)rig.drag=false})
  window.addEventListener('mousemove',e=>{
    if(stick.id===null&&!modalOpen()&&!flight.transit&&(document.pointerLockElement===canvas||rig.drag||e.buttons===1))
      rig.mouse(e.movementX,e.movementY,flight)
  })
  let wheel=0
  canvas.onwheel=e=>{
    if(flight.transit||modalOpen())return
    e.preventDefault()
    const delta=e.deltaY*(e.deltaMode===1?32:e.deltaMode===2?200:1)
    if(!flight.canAdjustSpeed||(rig.mode!==5&&(rig.drag||e.buttons===2||rig.mode===1||rig.mode===4))){
      wheel=0
      if(rig.mode!==5)rig.zoom=M.clamp(rig.zoom*Math.exp(delta*.0009),.43,3.8)
      return
    }
    wheel+=delta
    if(Math.abs(wheel)<40)return
    flight.adjustSpeed(wheel<0)
    wheel=0
    tell(t('Тяга × '+flight.throttle+'  ·  удерживай W','Thrust × '+flight.throttle+'  ·  hold W'))
  }
  let lastDefense=flight.defense.phase
  function updateHud(dt:number){
    const f=flight
    notice-=dt
    const defense=f.defense
    if(lastDefense!==defense.phase){
      lastDefense=defense.phase
      if(f.world===2){
        if(lastDefense==='pass')recordUntil=0
        if(lastDefense==='saved')report(f.nix.log(true)||defense.log()+(f.target?.id==='ice'?t(' J — на Никс.',' J to Nix.'):''))
        if(lastDefense==='offline')report(defense.log())
        if(lastDefense==='away')tell(t('Связь с маяком прервана','Beacon link lost'))
        sound.event('sos-'+lastDefense)
      }
    }
    if(!received&&f.contact.phase==='received'){
      received=true
      sound.event('scan')
      report(f.contact.log(f.discoveries))
    }
    if(lastWorld!==f.world){
      lastWorld=f.world
      if(f.world===1)report(t('Континуум. Свободно сдвигай время Z / X. Возврат к порталам Тессеракта: «Обратный разлом» (N → J).','Continuum. Shift time freely with Z / X. Return to Tesseract portals: “Return fold” (N → J).'))
      if(f.distress)report(t('Vesper · SOS … «Кеплер, вы слышите нас?»   J — подлететь к маяку · N — другой сигнал',
        'Vesper · SOS … “Kepler, do you read?”   J to approach the beacon · N for another signal'))
      else if(f.world===2)report(t('Система Vesper. Спасательный маяк повторяет сигнал Orpheus. Клавиша N выбирает сигналы.','Vesper system. A rescue beacon is repeating the Orpheus call sign. N selects signals.'))
      if(f.world===3)report(t('Белая дыра · Выворот. Гравитация отталкивает. Выбери «Обратный разлом» (N → J), чтобы вернуться.','White hole · Inversion. Gravity repels here. Select “Return fold” (N → J) to go back.'))
      if(f.world===4)report(t('Фрактал · Чертог. Стены и своды физически твёрдые — исследуй галереи. Выход: «Обратный разлом» (N → J).','Fractal · Vault. Every arch and pillar is solid — explore the galleries. Exit: “Return fold” (N → J).'))
      if(f.world===5)report(t('Квазар. Сверхмассивное ядро с релятивистскими джетами и пылевым тором. Выход: «Обратный разлом» (N → J).','Quasar. Supermassive core with relativistic jets and a dusty torus. Exit: “Return fold” (N → J).'))
      if(f.world===7)report(t('Тессеракт. 8 порталов (впереди — Континуум, позади — чёрная дыра возврата, внизу — Аполлоний). N/J — к порталу.','Tesseract. 8 portals (ahead: Continuum, behind: return black hole, below: Apollonian). N/J — to portal.'))
      if(f.world===6)report(t('Сверхновая. Расширяющиеся оболочки ионизированного газа, кольцо SN 1987A и компактный остаток. Выход: «Обратный разлом» (N → J).','Supernova remnant. Expanding ionized gas shells, SN 1987A ring and compact core. Exit: “Return fold” (N → J).'))
      if(f.world===8)report(t('Аполлоний · Калейдоскоп. Физический 3D-каньон из кружевных сфер. Выход: «Обратный разлом» (N → J).','Apollonian · Kaleidoscope. Physical 3D canyon of fractal lace spheres. Exit: “Return fold” (N → J).'))
    }
    const body=f.target
    const dist=body?f.p.distanceTo(body.p):f.world===7?f.p.length():0
    const ready=body&&dist<=Math.max(3,body.stop*1.5)
    const wLocked=f.world===1&&f.selected===2&&f.w>WHITE_W
    const xLocked=f.world===1&&f.selected===3&&f.w<FRACTAL_W
    const axis=f.world===7?'W '+f.w.toFixed(2)+'   Z / X   ·   ':f.world===1?t('W '+(f.w>=0?'+':'')+f.w.toFixed(2)+'  ·  T −'+(f.recordTime(1)-f.recordTime()).toFixed(1)+'с   Z / X   ·   ','W '+(f.w>=0?'+':'')+f.w.toFixed(2)+'  ·  T −'+(f.recordTime(1)-f.recordTime()).toFixed(1)+'s   Z / X   ·   '):''
    const landing=f.landing
    const pilot=f.surface
    const mpu=f.world===0?METRES_PER_UNIT:10/.00018
    const metres=pilot?Math.round(pilot.clearance):landing?Math.max(0,Math.round((dist-body.radius)*mpu-14.5-landing.floor)):0
    const location=pilot?pilot.position.clone().set(0,1,0).applyQuaternion(pilot.frame):null
    const coordinates=location?'  ·  '+(Math.asin(M.clamp(-location.z,-1,1))*180/Math.PI).toFixed(2)+'°  '+(Math.atan2(location.x,location.y)*180/Math.PI).toFixed(2)+'°':''
    const elevation=metres>=10000?Math.round(metres/1000)+t(' км',' km'):metres+t(' м',' m')
    const fight=f.shieldControl
    const action=fight?t('Щит','Shield'):t('Скан','Scan')
    if(el('tScan').textContent!==action)el('tScan').textContent=action
    const ice=body?.id==='ice'&&!f.nix.recovered&&!landing&&!f.auto
    const hint=f.onNix&&!pilot?.cruise?f.nix.hint():ice?(ready?t('L — к разлому · R скан','L descend to rift · R scan'):t('J — к сигналу подо льдом','J follow buried signal')):
      fight?defense.hint():f.distress&&!ready?t('SOS · J — подлететь','SOS · J approach'):f.onVela&&!pilot?.cruise?f.contact.hint(f.discoveries)+'  ·  L '+t('орбита','orbit'):pilot?(pilot.cruise?t('Отпусти B — снижение · L — орбита','Release B to descend · L orbit'):t('B — облёт · L — на орбиту','B circumnavigate · L orbit')):landing?(landing.rising?t('Взлёт · L — спуск','Ascent · L to descend'):t('W / Space — полёт · L — взлёт','W / Space to fly · L to lift off')):
      ready&&body&&SURFACE_IDS.has(body.id)?t('L — посадка · R — сканировать','L land · R scan'):wLocked?t('Удерживай Z до W ≤ −0.50','Hold Z until W ≤ −0.50'):xLocked?t('Удерживай X до W ≥ +0.50','Hold X until W ≥ +0.50'):f.auto?t('Подлёт','Approaching'):ready?t('R — сканировать','R scan'):t('J — подлёт','J approach')
    el('navReadout').style.color=fight&&defense.warn&&defense.ready?'#82f5ff':''
    el('navReadout').textContent=body?siteName(body)+'  /  '+(landing?elevation+coordinates:(dist/f.radiusUnit).toFixed(dist<30?4:2)+(f.world===1||f.world===4||f.world===7||f.world===8?'':' Rₛ'))+'\n'+axis+hint:axis
    el('record').style.opacity=String(M.clamp((recordUntil-f.clock)*2,0,1))
    el('interface').classList.toggle('hidden',!hud||!!f.transit)
    el('notice').style.opacity=String(M.clamp(notice*2,0,1))
    const localSpeed=pilot?.velocity.length()??0
    el('speed').textContent=landing?.progress===1?String(Math.round(localSpeed>9999?localSpeed/1000:localSpeed)):(f.v.length()/LIGHT_SPEED).toFixed(3)
    el('speedUnit').textContent=landing?.progress===1?(localSpeed>9999?t('км/с','km/s'):t('м/с','m/s')):'c'
    el('range').textContent=(f.world===1||f.world===4||f.world===7||f.world===8?dist:f.p.length()/f.radiusUnit).toFixed(2)
    if(el('range').nextElementSibling) (el('range').nextElementSibling as HTMLElement).style.visibility=f.world===1||f.world===4||f.world===7||f.world===8?'hidden':'visible'
    el('range').style.color=!f.world&&f.p.length()<3.5*MASS?'#ff9b6b':f.world===3?'#c7e6ff':f.world===4?'#f7c488':f.world===5?'#9ee4ff':f.world===6?'#ff9bb2':f.world===8?'#8be9df':''
    el('gravity').textContent=(f.gravity/f.radiusUnit).toPrecision(2)
    el('throttle').style.width=2+Math.min(1,pilot?localSpeed/(surfaceBoost*f.surfaceMultiplier):f.v.length()/(f.world===7?Math.max(185,72*f.throttle)/.94:f.world===8?Math.max(9.5,2.05*f.throttle*1.48)/.94:BOOST))*98+'%'
    el('pull').style.width=2+Math.min(1,Math.sqrt(Math.abs(f.gravity))*.5)*98+'%'
    el('assist').textContent=pilot?(pilot.cruise?t('Облёт','Globe cruise'):t('Над поверхностью','Surface flight'))+' ×'+f.surfaceMultiplier:landing?(landing.rising?t('Взлёт','Ascent'):landing.progress===1?t('На поверхности','Landed'):t('Снижение','Descent')):f.world===1?t('Континуум','Continuum'):f.world===3?t('Выворот','Inversion'):f.world===4?t('Фрактал','Fractal'):f.world===5?t('Квазар','Quasar'):f.world===7?t('Тессеракт','Tesseract')+' ×'+f.throttle:f.world===6?t('Сверхновая','Supernova'):f.world===8?t('Аполлоний','Apollonian')+' ×'+f.throttle:f.auto?t('Подлёт','Approach'):f.cruising?t('Крейсер','Cruise'):!f.world&&f.p.length()<3.5*MASS?t('Критично','Critical'):rig.mode===4?t('Свободная камера','Free camera'):f.orbit?t('Орбита','Orbit assist'):f.boost>.45?t('Ускорение','Boost'):(f.stabilised?t('Стабилизирован','Stabilized'):t('Инерция','Inertial'))+(f.world?'':' ×'+f.throttle)
    const dir=forward.clone().applyQuaternion(f.rot)
    ticks.style.transform='translateX('+(-720-M.radToDeg(Math.atan2(dir.x,-dir.z))*2)+'px)'
    const aim=el('aim')
    const chaseOrCockpit=rig.mode===0||rig.mode===5
    aim.style.display=!chaseOrCockpit||rig.drag?'none':'block'
    const travel=pilot&&landing?(localSpeed>1?pilot.velocity.clone().normalize().applyQuaternion(landing.attitude):dir)
      :f.v.length()>.05?f.v.clone().normalize():dir
    const relative=travel.clone().applyQuaternion(rig.camera.quaternion.clone().invert())
    const target=el('target')
    const pt=new Vector3().copy(relative).applyMatrix4(rig.camera.projectionMatrix)
    target.style.display=chaseOrCockpit&&relative.z<0&&Math.abs(pt.x)<.94&&Math.abs(pt.y)<.9&&travel.distanceTo(dir)>.045?'block':'none'
    target.style.left=(pt.x+1)*50+'%';target.style.top=(1-pt.y)*50+'%'
    target.style.transform='translate(-50%,-50%) rotate(45deg)'
    const invView=rig.camera.quaternion.clone().invert()
    const showPortals=f.world===7&&!f.transit&&hud
    portalLayer.style.display=showPortals?'block':'none'
    if(showPortals){
      const camWorld=f.p.clone().addScaledVector(rig.camera.position,.72)
      sites[7].forEach((s,i)=>{
        const tag=portalTags[i]
        const rel=s.p.clone().sub(camWorld)
        const dist=rel.length()
        rel.y+=30
        rel.applyQuaternion(invView)
        const p=rel.clone().applyMatrix4(rig.camera.projectionMatrix)
        if(rel.z>=0||Math.abs(p.x)>1.02||Math.abs(p.y)>1.02||dist>1100){
          tag.style.display='none';return
        }
        tag.textContent=s.id==='tessVesper'&&!f.discoveries.has('beacon')
          ?t('Веспер · SOS','Vesper · SOS'):siteName(s).split(/\s*·\s*/)[0]
        tag.style.display='block'
        tag.style.left=(p.x+1)*50+'%'
        tag.style.top=(1-p.y)*50+'%'
        tag.style.opacity=String(M.clamp(1.25-dist/1100,.35,1))
      })
    }
    const heading=dir.applyQuaternion(invView).applyMatrix4(rig.camera.projectionMatrix)
    aim.style.left=(1+heading.x)*50+'%'
    aim.style.top=(1-heading.y)*50+'%'
    el('guide').style.display=landing?'none':''
    if(landing){
      el('bearing').style.display=el('lock').style.display='none'
      return
    }
    const inward=(body&&!f.world&&!f.transit?view.apparent(body.p):body?body.p.clone().sub(f.p):f.p.clone().negate()).normalize().applyQuaternion(invView)
    const projected=inward.clone().applyMatrix4(rig.camera.projectionMatrix)
    const offscreen=inward.z>=0||Math.max(Math.abs(projected.x),Math.abs(projected.y))>1.08
    const bearing=el('bearing')
    const lock=el('lock')
    lock.style.display=body&&!offscreen&&chaseOrCockpit&&!rig.drag?'block':'none'
    lock.style.left=50*(1+projected.x)+'%'
    lock.style.top=50*(1-projected.y)+'%'
    bearing.style.display=offscreen&&chaseOrCockpit&&!rig.drag&&(body||f.world!==1)?'block':'none'
    bearing.querySelector('kbd')!.textContent=body?'J':'T'
    if(offscreen) {
      const angle=Math.atan2(-inward.y,inward.x||1e-8)
      const x=Math.cos(angle),y=Math.sin(angle)
      const radius=Math.min(.43*innerWidth/Math.abs(x),.31*innerHeight/Math.abs(y))
      bearing.style.left=innerWidth*.5+radius*x+'px'
      bearing.style.top=innerHeight*.5+radius*y+'px'
      bearing.querySelector('svg')!.style.transform='rotate('+angle+'rad)'
      const key=bearing.querySelector('kbd')!
      key.style.left=-19*x+'px';key.style.top=-19*y+'px'
    }
  }
  let last=performance.now(),acc=0,stopped=false
  window.addEventListener('pagehide',e=>{
    if(e.persisted)return
    stopped=true;view.dispose()
    void sound.context?.close()
  })
  function loop(now:number){
    if(stopped)return
    const delta=(now-last)/1000;last=now
    const dt=modalOpen()||document.hidden?0:Math.min(.1,delta)
    if(dt>0){
      time+=dt;acc+=dt
      while(acc>=1/120){
        const prev=flight.transit
        const steerKeys=rig.mode===4?empty:keys
        if(stick.id!==null&&!modalOpen()&&!flight.transit){
          const dead=.12
          const curve=(v:number)=>{
            const a=Math.abs(v)
            return a<dead?0:Math.sign(v)*Math.pow((a-dead)/(1-dead),1.35)
          }
          const scale=rig.mode===1?1.6:rig.mode===4?2.2:5.2
          rig.mouse(curve(stick.x)*scale,curve(stick.y)*scale,flight)
        }
        flight.step(1/120,steerKeys)
        if(!prev&&flight.transit){rig.beginPassage();keys.clear();sound.event('transition')}
        if(prev&&!flight.transit){keys.clear();rig.change(0);sound.event('arrival')}
        acc-=1/120
      }
      view.render(flight,time,dt,keys)
      updateHud(dt)
    }
    sound.update(flight,!dt)
    requestAnimationFrame(loop)
  }
  document.addEventListener('visibilitychange',()=>{last=performance.now();keys.clear();sound.update(flight,document.hidden)})
  if(import.meta.env.DEV)Object.assign(window,{sim:{get flight(){return flight},view,reset,sound}})
  loadingStage('Подготовка кадра','Preparing view')
  await new Promise(requestAnimationFrame)
  view.render(flight,0,.016,keys);updateHud(0)
  loading.style.opacity='0'
  setTimeout(()=>loading.remove(),550)
  requestAnimationFrame(loop)
}
start().catch(e=>{console.error(e);loading.textContent=t('Полёт недоступен','Flight unavailable')+' · '+e.message})
