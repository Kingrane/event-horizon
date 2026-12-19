export type Lang='ru'|'en'

const STORE='event-horizon.lang'
let current:Lang='ru'
try{
  const saved=typeof localStorage!=='undefined'?localStorage.getItem(STORE):null
  if(saved==='ru'||saved==='en')current=saved
}catch{}
const listeners=new Set<(lang:Lang)=>void>()

export const getLang=()=>current
export const t=(ru:string,en:string)=>current==='ru'?ru:en

export function applyStatic(){
  if(typeof document==='undefined')return
  document.documentElement.lang=current
  document.querySelectorAll<HTMLElement>('[data-ru]').forEach(el=>{
    const value=el.getAttribute('data-'+current)
    if(value!=null)el.textContent=value
  })
  document.querySelectorAll<HTMLElement>('[data-title-ru]').forEach(el=>{
    const value=el.getAttribute(current==='ru'?'data-title-ru':'data-title-en')
    if(value!=null)el.title=value
  })
  document.querySelectorAll<HTMLElement>('[data-aria-ru]').forEach(el=>{
    const value=el.getAttribute(current==='ru'?'data-aria-ru':'data-aria-en')
    if(value!=null)el.setAttribute('aria-label',value)
  })
}

export function setLang(next:Lang){
  current=next
  try{if(typeof localStorage!=='undefined')localStorage.setItem(STORE,next)}catch{}
  applyStatic()
  listeners.forEach(fn=>fn(next))
}

export const toggleLang=()=>setLang(current==='ru'?'en':'ru')
export function onLang(fn:(lang:Lang)=>void){listeners.add(fn)}

if(typeof document!=='undefined')applyStatic()
