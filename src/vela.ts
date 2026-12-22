import * as T from 'three'
import {groundAt} from './rime-height.ts'
import type {Contact} from './contact.ts'

// A colony of fan-shaped crowns on the banks of the first delta. One draw,
// anchored to the same triangles that support the hull. Distances in 10 m.
export function makeGrove(heights:Float32Array){
  const vertices:number[]=[],colors:number[]=[]
  function point(a:number,r:number,y:number,c:number){
    vertices.push(Math.cos(a)*r,y,Math.sin(a)*r)
    colors.push(c*.65,c,c*.32)
  }
  for(let i=0;i<8;i++){
    const a=2.4*i,r=.34+.17*Math.sin(i*17),h=.77+.18*Math.cos(i*13)
    for(const side of [-1,1]){
      point(a,0,-.12,.035);point(a,r,h,.31);point(a+side*.46,r*.72,h*.54,.085)
      point(a,r,h,.31);point(a+side*.46,r*.72,h*.54,.085);point(a,r*1.25,h*.75,.18)
    }
  }
  const geo=new T.BufferGeometry()
  geo.setAttribute('position',new T.Float32BufferAttribute(vertices,3))
  geo.setAttribute('color',new T.Float32BufferAttribute(colors,3))
  const grove=new T.InstancedMesh(geo,new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide}),5600)
  let seed=147
  const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
  const pose=new T.Object3D()
  let count=0
  for(let i=0;i<210;i++){
    const z=rand()*650-500,x=(rand()<.5?-1:1)*(52+rand()*74)-66*Math.sin(z*.00437)
    for(let j=0;j<26;j++){
      const u=x+(rand()-.5)*43,v=z+(rand()-.5)*74
      const h=groundAt(heights,u*10,-v*10)!.metres
      if(h<3||h>135)continue
      pose.position.set(u,h*.1,v)
      pose.rotation.y=rand()*6.28
      pose.scale.setScalar(.32+rand()*.78)
      pose.updateMatrix()
      grove.setMatrixAt(count,pose.matrix)
      grove.setColorAt(count++,new T.Color().setRGB(.28+rand()*.6,.34+rand()*.34,.39))
    }
  }
  grove.count=count
  return grove
}

// Paired swept, hollow vanes around a suspended optical core. Rendered with
// terrain (before aerial perspective), so the hull disappears behind hills.
export function makeScout(){
  const root=new T.Group()
  const wings=new T.Group()
  root.add(wings)
  const pulse=new T.MeshBasicMaterial({color:new T.Color(.2,2,2.4)})
  const brass=new T.MeshBasicMaterial({color:0xb88144})
  const hull=new T.ShaderMaterial({
    side:T.DoubleSide,
    vertexShader:`varying vec3 N,P;
      void main(){N=normalMatrix*normal;P=position;
      gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:`varying vec3 N,P;
      void main(){
        vec3 n=normalize(N)*(gl_FrontFacing?1.:-1.);
        float edge=pow(1.-abs(n.z),2.);
        float light=max(0.,dot(n,normalize(vec3(-.4,.7,.5))));
        float rib=abs(fract(P.x*1.2)-.5);
        vec3 c=mix(vec3(.016,.027,.039),vec3(.39,.46,.48),light*light);
        c+=vec3(.73,.38,.12)*smoothstep(.41,.49,rib);
        gl_FragColor=vec4(c+edge*vec3(.37,.21,.11),1.);
      }`
  })
  for(const sign of [-1,1]){
    const pos:number[]=[],idx:number[]=[]
    for(let j=0;j<3;j++){
      const base=pos.length/3
      for(let i=0;i<=36;i++){
        const s=i/36,arc=Math.sin(Math.PI*s)
        const x=sign*(.52+s*(10-1.6*j)),y=.2+arc*(.54-j*.83)+s*s*3.1
        const z=arc*(2.6-j*1.96)-s*s*2.7
        const width=.06+arc*(1.3-j*.24)
        for(let k=0;k<8;k++){
          const a=k*Math.PI/4,b=base+8*i+k,c=base+8*i+(k+1)%8
          pos.push(x,y+Math.sin(a)*width*.36,z+Math.cos(a)*width)
          if(i<36)idx.push(b,c,b+8,c,c+8,b+8)
        }
      }
    }
    const geo=new T.BufferGeometry()
    geo.setAttribute('position',new T.Float32BufferAttribute(pos,3))
    geo.setIndex(idx);geo.computeVertexNormals()
    wings.add(new T.Mesh(geo,hull))
    const path=new T.CatmullRomCurve3(Array.from({length:18},(_,i)=>{
      const s=i/17
      return new T.Vector3(sign*(.5+s*9.9),.24+.96*Math.sin(s*Math.PI)+s*s*3.1,2.6*Math.sin(s*Math.PI)-s*s*2.7)
    }))
    wings.add(new T.Mesh(new T.TubeGeometry(path,34,.055,5,false),pulse))
  }
  const halo=new T.Mesh(new T.TorusGeometry(1.63,.105,8,64),brass)
  const eye=new T.Mesh(new T.IcosahedronGeometry(.78,2),pulse)
  root.add(halo,eye)
  function update(c:Contact,time:number,reduced:boolean){
    root.visible=c.phase!=='silent'&&c.range<9000&&c.departure<8
    if(!root.visible)return
    root.position.copy(c.offset).multiplyScalar(.1)
    root.quaternion.copy(c.origin)
    wings.rotation.z=reduced?0:.095*Math.sin(time*.7)
    halo.rotation.y=time*.73
    const a=reduced?1:.75+.25*Math.cos(time*3)
    pulse.color.setRGB(c.phase==='answer'?3:.18,1.8*a,c.phase==='answer'?.3:3*a)
    eye.scale.setScalar(.68+.38*a)
    root.scale.setScalar(1-T.MathUtils.smoothstep(c.departure,5,8))
  }
  root.visible=false
  return {root,update}
}
