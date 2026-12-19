import * as T from 'three'

export type Settings={
  temp:number
  sat:number
  bright:number
  contrast:number
  glow:number
  outer:string
  inner:string
  hot:number
  detail:number
  turb:number
  speed:number
  ring:number
  halo:number
  black:number
  density:number
  stars:number
  ambient:number
  reflect:number
  exposure:number
  bloom:number
  bloomThr:number
  contrastP:number
  satP:number
  gamma:number
  legacy:number
}

export const ORIGINAL:Settings={
  temp:.5,sat:.94,bright:1,contrast:1,glow:1,outer:'#fff6ea',inner:'#ffffff',
  hot:1,detail:1,turb:1,speed:1,
  ring:1,halo:1,black:.35,density:1,
  stars:.72,ambient:1,reflect:1,
  exposure:1.07,bloom:1.25,bloomThr:0,contrastP:1,satP:1,gamma:2.2,
  legacy:0
}

type Preset={name:string;values:Partial<Settings>}
const PRESETS:Preset[]=[
  {name:'Reference',values:{}},
  {name:'Original',values:{
    temp:.5,sat:1,bright:1,contrast:1,glow:1,outer:'#ff2305',inner:'#ff7d36',
    hot:1,detail:1,turb:1,speed:1,
    ring:1,halo:1,black:0,density:1,
    stars:1,ambient:1,reflect:1,
    exposure:1,bloom:1,bloomThr:0,contrastP:1,satP:1,gamma:2.2,
    legacy:1
  }},
  {name:'Classic',values:{
    temp:.53,sat:1.3,bright:1.05,contrast:1.02,glow:1.18,outer:'#e82a08',inner:'#ff7a2a',
    hot:1.15,detail:1.04,turb:1.05,
    ring:1.16,halo:1.2,black:.1,density:1.05,
    contrastP:1.03,satP:1.14,bloom:1.05
  }},
  {name:'Cinematic',values:{
    temp:.58,sat:1.22,bright:.94,contrast:1.08,glow:1.05,outer:'#f0a13a',inner:'#ff8a3a',
    hot:1.25,detail:1.08,turb:1.1,
    ring:1.22,halo:1.35,black:.3,density:1.1,
    exposure:.92,bloom:1.18,bloomThr:.05,contrastP:1.12,satP:1.2
  }},
  {name:'Inferno',values:{
    temp:.66,sat:1.5,bright:1.06,contrast:1.04,glow:1.3,outer:'#c81a02',inner:'#ff5a00',
    hot:1.35,detail:1.1,turb:1.2,speed:1.1,
    ring:1.25,halo:1.4,black:.15,density:1.15,
    exposure:1.02,bloom:1.28,bloomThr:.02,contrastP:1.06,satP:1.28
  }},
  {name:'Natural',values:{
    temp:.42,sat:.82,bright:1,contrast:.97,glow:.9,outer:'#ff4a1a',inner:'#ff9a4d',
    hot:.85,detail:1,turb:.9,
    ring:.8,halo:.75,black:.3,density:.95,
    exposure:1.04,bloom:.72,contrastP:.96,satP:.88
  }}
]

type Item={key:keyof Settings;label:string;min:number;max:number;step:number}
type Group={title:string;items:Item[];colors?:{key:keyof Settings;label:string}[]}

const GROUPS:Group[]=[
  {title:'PLASMA',items:[
    {key:'temp',label:'Temperature / palette',min:0,max:1,step:.01},
    {key:'sat',label:'Saturation',min:0,max:2.5,step:.01},
    {key:'bright',label:'Brightness',min:.2,max:2.5,step:.01},
    {key:'contrast',label:'Contrast',min:.5,max:1.8,step:.01},
    {key:'glow',label:'Glow intensity',min:.2,max:2.5,step:.01},
    {key:'hot',label:'Hot regions',min:0,max:2,step:.01},
    {key:'detail',label:'Detail',min:0,max:1.8,step:.01},
    {key:'turb',label:'Turbulence',min:0,max:2,step:.01},
    {key:'speed',label:'Animation speed',min:0,max:3,step:.01}
  ],colors:[
    {key:'outer',label:'Outer disk color'},{key:'inner',label:'Inner disk color'}
  ]},
  {title:'BLACK HOLE',items:[
    {key:'ring',label:'Photon ring brightness',min:0,max:2.5,step:.01},
    {key:'halo',label:'Glow around shadow',min:0,max:2.5,step:.01},
    {key:'black',label:'Core blackness',min:0,max:1,step:.01},
    {key:'density',label:'Outer plasma density',min:0,max:2,step:.01}
  ]},
  {title:'ENVIRONMENT',items:[
    {key:'stars',label:'Star brightness',min:0,max:3,step:.01},
    {key:'ambient',label:'Ambient light',min:0,max:3,step:.01},
    {key:'reflect',label:'Ship reflections',min:0,max:3,step:.01}
  ]},
  {title:'POSTPROCESSING',items:[
    {key:'exposure',label:'Exposure',min:.3,max:2.5,step:.01},
    {key:'bloom',label:'Bloom intensity',min:0,max:2.5,step:.01},
    {key:'bloomThr',label:'Bloom threshold',min:0,max:1.5,step:.01},
    {key:'contrastP',label:'Contrast',min:.5,max:1.6,step:.01},
    {key:'satP',label:'Saturation',min:0,max:2,step:.01},
    {key:'gamma',label:'Gamma',min:1.6,max:2.8,step:.01}
  ]}
]

const KEY='event-horizon.dev-panel'

export class DevPanel{
  settings:Settings={...ORIGINAL}
  visible=false
  toggle(){this.visible=!this.visible;this.root.hidden=!this.visible}
  private root:HTMLElement
  private presetSel:HTMLSelectElement
  private inputs=new Map<keyof Settings,HTMLInputElement>()
  private outputs=new Map<keyof Settings,HTMLElement>()
  private restored='original'

  constructor(){
    this.root=document.createElement('aside')
    this.root.id='devpanel'
    this.root.hidden=true
    document.body.append(this.root)

    const head=document.createElement('div')
    head.className='devHead'
    const title=document.createElement('b')
    title.textContent='VISUAL LAB'
    const close=document.createElement('button')
    close.textContent='×'
    close.title='Close (F8)'
    close.onclick=()=>{this.visible=false;this.root.hidden=true}
    head.append(title,close)

    const presetRow=document.createElement('label')
    presetRow.className='devRow'
    const presetLabel=document.createElement('span')
    presetLabel.textContent='Preset'
    this.presetSel=document.createElement('select')
    for(const preset of [...PRESETS.map(p=>p.name),'Custom']){
      const option=document.createElement('option')
      option.textContent=preset
      this.presetSel.append(option)
    }
    this.presetSel.onchange=()=>this.applyPreset(this.presetSel.value)
    presetRow.append(presetLabel,this.presetSel)

    const actions=document.createElement('div')
    actions.className='devActions'
    const button=(text:string,cb:()=>void)=>{
      const b=document.createElement('button')
      b.textContent=text;b.onclick=cb;return b
    }
    actions.append(
      button('Save',()=>this.save()),
      button('Reset',()=>this.reset()),
      button('Export',()=>this.exportJson()),
      button('Import',()=>this.importJson())
    )

    this.root.append(head,presetRow,actions)

    for(const group of GROUPS){
      const section=document.createElement('section')
      const heading=document.createElement('h3')
      heading.textContent=group.title
      section.append(heading)
      for(const item of group.items){
        const row=document.createElement('label')
        row.className='devRow'
        const name=document.createElement('span')
        name.textContent=item.label
        const value=document.createElement('output')
        const input=document.createElement('input')
        input.type='range'
        input.min=String(item.min);input.max=String(item.max);input.step=String(item.step)
        input.oninput=()=>{
          (this.settings[item.key] as number)=Number(input.value)
          value.textContent=(+input.value).toFixed(2)
          this.markCustom();this.persist()
        }
        const line=document.createElement('span')
        line.className='devSlider'
        line.append(input,value)
        row.append(name,line)
        section.append(row)
        this.inputs.set(item.key,input)
        this.outputs.set(item.key,value)
      }
      for(const color of group.colors??[]){
        const row=document.createElement('label')
        row.className='devRow'
        const name=document.createElement('span')
        name.textContent=color.label
        const input=document.createElement('input')
        input.type='color'
        input.oninput=()=>{
          (this.settings[color.key] as string)=input.value
          this.markCustom();this.persist()
        }
        row.append(name,input)
        section.append(row)
        this.inputs.set(color.key,input)
      }
      this.root.append(section)
    }

    this.load()
    this.sync()
  }

  private markCustom(){
    if(this.presetSel.value!=='Custom'){
      this.presetSel.value='Custom'
      this.restored='custom'
    }
  }

  private applyPreset(name:string){
    if(name==='Custom'){
      const saved=this.readSaved()
      if(saved?.custom){
        this.settings={...ORIGINAL,...saved.custom}
        this.sync();this.persist()
      }
      return
    }
    const preset=PRESETS.find(p=>p.name===name)
    if(!preset)return
    this.settings={...ORIGINAL,...preset.values}
    this.restored=name.toLowerCase()
    this.sync();this.persist()
  }

  private reset(){
    this.applyPreset(this.presetSel.value==='Custom'?'Original':this.presetSel.value)
    if(this.presetSel.value==='Original')this.sync()
  }

  private save(){
    const data=this.readSaved()??{}
    data.custom={...this.settings}
    data.settings={...this.settings}
    data.preset='Custom'
    try{localStorage.setItem(KEY,JSON.stringify(data))}catch{}
    this.presetSel.value='Custom'
  }

  private persist(){
    try{
      localStorage.setItem(KEY,JSON.stringify({
        preset:this.presetSel.value,
        settings:{...this.settings},
        custom:this.presetSel.value==='Custom'?{...this.settings}:this.readSaved()?.custom
      }))
    }catch{}
  }

  private readSaved():{preset?:string;settings?:Partial<Settings>;custom?:Partial<Settings>}|null{
    try{
      const raw=localStorage.getItem(KEY)
      return raw?JSON.parse(raw):null
    }catch{return null}
  }

  private load(){
    const saved=this.readSaved()
    if(!saved)return
    if(saved.settings)this.settings={...ORIGINAL,...saved.settings}
    else if(saved.preset&&saved.preset!=='Custom'){
      const preset=PRESETS.find(p=>p.name.toLowerCase()===saved.preset!.toLowerCase())
      if(preset)this.settings={...ORIGINAL,...preset.values}
    }
    const preset=saved.preset&&[...PRESETS.map(p=>p.name),'Custom'].includes(saved.preset)?saved.preset:'Custom'
    this.presetSel.value=preset
  }

  private sync(){
    for(const group of GROUPS){
      for(const item of group.items){
        const input=this.inputs.get(item.key)!
        const output=this.outputs.get(item.key)!
        const value=this.settings[item.key] as number
        input.value=String(value)
        output.textContent=value.toFixed(2)
      }
      for(const color of group.colors??[]){
        this.inputs.get(color.key)!.value=this.settings[color.key] as string
      }
    }
  }

  private exportJson(){
    const name=this.presetSel.value==='Custom'?'custom':this.presetSel.value.toLowerCase()
    const blob=new Blob([JSON.stringify({preset:name,settings:this.settings},null,2)],{type:'application/json'})
    const url=URL.createObjectURL(blob)
    const a=document.createElement('a')
    a.href=url;a.download='event-horizon-'+name+'.json'
    a.click()
    setTimeout(()=>URL.revokeObjectURL(url),1000)
  }

  private importJson(){    const input=document.createElement('input')
    input.type='file';input.accept='application/json,.json'
    input.onchange=()=>{
      const file=input.files?.[0]
      if(!file)return
      const reader=new FileReader()
      reader.onload=()=>{
        try{
          const parsed=JSON.parse(String(reader.result))
          const data=(parsed.settings??parsed) as Partial<Settings>
          const next={...ORIGINAL}
          for(const key of Object.keys(ORIGINAL) as (keyof Settings)[]){
            const value=data[key]
            if(typeof value==='number'&&Number.isFinite(value)) (next[key] as number)=value
            if(typeof value==='string'&&/^#[0-9a-fA-F]{6}$/.test(value)) (next[key] as string)=value
          }
          this.settings=next
          this.markCustom();this.sync();this.persist()
        }catch{}
      }
      reader.readAsText(file)
    }
    input.click()
  }
  dispose(){this.root.remove()}
}

export function colorOf(hex:string,target:T.Color){
  target.set(hex)
  return target
}
