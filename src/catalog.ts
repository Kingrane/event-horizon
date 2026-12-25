import type {Flight} from './flight.ts'
import {siteName,WHITE_W,FRACTAL_W} from './system.ts'
import {SURFACE_IDS} from './surface-profiles.ts'
import {t} from './i18n.ts'
import atlas from './catalog.webp?inline'

export const previews=[
  'relay','giant','ember','belt','sable','sol','nereid','cirrus','comet','rime','ochre',
  'lyraMoon1','lyraMoon2','lyraMoon3','nereidMoon',
  'gate','memory','whiteGate','fractalGate','quasarGate','supernovaGate','tessGate',
  'ice','beacon','star','vesperReturn','prism',
  'returnFold','whiteCore','relic',
  'fractalReturn','fractalCore','fractalEcho',
  'quasarReturn','quasarCore','quasarJetNorth','quasarTorus',
  'supernovaReturn','supernovaCore','supernovaRing','supernovaFilament','supernovaBlast',
  'continuumGate','tessVesper','tessWhite','tessFractal','tessQuasar','tessSupernova','vela'
]
const eos=new Set(['sol','nereid','nereidMoon','cirrus','rime','ochre','vela'])

export function openCatalog(dialog:HTMLDialogElement,f:Flight,choose:(index:number,fly:boolean)=>void){
  const list=dialog.querySelector<HTMLElement>('#signalList')!
  list.replaceChildren()
  const signals=f.signals
  dialog.querySelector('#catalogCount')!.textContent=signals.filter(s=>f.discoveries.has(s.id)).length+' / '+signals.length+t(' изучено',' scanned')
  const rows:HTMLButtonElement[]=[]
  const group=(title:string,star=false)=>{
    const label=document.createElement('div')
    label.className='signalGroup'
    label.textContent=title
    list.append(label)
    signals.forEach((s,i)=>{
      if(!f.world&&eos.has(s.id)!==star)return
      const row=document.createElement('div')
      row.className='signalRow'
      const pick=document.createElement('button'),go=document.createElement('button')
      pick.dataset.id=s.id
      pick.dataset.index=String(i)
      pick.setAttribute('aria-pressed',String(i===f.selected))
      const [name,type]=siteName(s).split(/\s*·\s*/)
      const thumb=document.createElement('i'),shot=previews.indexOf(s.id)
      if(shot>=0){
        thumb.style.backgroundImage='url('+atlas+')'
        thumb.style.backgroundPosition='center '+(-shot*36)+'px'
      }else thumb.textContent='◇'
      const identity=document.createElement('span'),desc=document.createElement('small')
      identity.textContent=name+(f.discoveries.has(s.id)?'  ✓':'')
      const hint=SURFACE_IDS.has(s.id)?t(' · посадка',' · landing')
        :s.id==='whiteGate'&&f.w>WHITE_W?' · Z → W ≤ '+WHITE_W
        :s.id==='fractalGate'&&f.w<FRACTAL_W?' · X → W ≥ '+FRACTAL_W:''
      desc.textContent=(type||'')+hint
      if((s.id==='beacon'||s.id==='gate'||s.id==='tessVesper')&&!f.discoveries.has('beacon')){
        desc.textContent+=' · SOS'
        desc.style.color='var(--amber)'
      }else if(s.id==='ice'&&!f.nix.recovered){
        desc.textContent+=t(' · эхо',' · echo')
        desc.style.color='var(--amber)'
      }else if(s.id===f.contact.next(f.discoveries)){
        desc.textContent+=' · Orpheus'
        desc.style.color='var(--amber)'
      }
      identity.append(desc)
      const range=document.createElement('span'),eta=document.createElement('small')
      const d=f.p.distanceTo(s.p)/f.radiusUnit,seconds=f.approachSeconds(i)
      range.textContent=d.toFixed(d<1?4:2)+(f.world===1||f.world===4||f.world===7||f.world===8?'':' Rₛ')
      eta.textContent=seconds===null?'—':seconds===0?t('На месте','In range'):'≈ '+seconds+t(' с',' s')
      range.append(eta)
      pick.append(thumb,identity,range)
      pick.onclick=()=>choose(i,false)
      go.textContent=t('Лететь','Fly')
      go.setAttribute('aria-label',t('Лететь к ','Approach ')+name)
      go.onclick=()=>choose(i,true)
      row.append(pick,go)
      list.append(row)
      rows.push(pick)
    })
  }
  if(f.world)group(t('Местные сигналы','Local signals'))
  else{group(t('Чёрная дыра','Black hole'));group(t('Система Эос','Eos system'),true)}
  if(!rows.length)list.textContent=t('Нет сигналов','No signals')
  const clear=dialog.querySelector<HTMLButtonElement>('#catalogClear')!
  clear.disabled=!f.target
  clear.onclick=()=>choose(-1,false)
  dialog.onkeydown=e=>{
    const current=rows.findIndex(b=>b.parentElement?.contains(document.activeElement))
    if(e.code==='KeyJ'&&current>=0){e.preventDefault();if(!e.repeat)choose(Number(rows[current].dataset.index),true)}
    if(rows.length&&(e.key==='ArrowDown'||e.key==='ArrowUp')){
      e.preventDefault()
      rows[(current+(e.key==='ArrowDown'?1:-1)+rows.length)%rows.length].focus()
    }
  }
  dialog.showModal()
  list.scrollTop=0
  const initial=rows.find(b=>b.getAttribute('aria-pressed')==='true')??rows[0]
  initial?.focus()
}
