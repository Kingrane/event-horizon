import * as T from 'three'
import noise from './noise.glsl?raw'
import {nixDistance} from './nix.ts'

// Coordinates on the reference sphere, in 10 m terrain units. The terrain
// and props share the same moving origin, even after a circumnavigation.
export function makeNixScene(radius:number,grain:T.DataTexture){
  const root=new T.Group()
  const endpoint=radius*Math.sin(nixDistance/(10*radius))
  const canvas=document.createElement('canvas')
  canvas.width=512
  canvas.height=128
  const ctx=canvas.getContext('2d')!
  ctx.fillStyle='white'
  ctx.font='bold 112px Arial'
  ctx.textAlign='center'
  ctx.fillText('KEPLER',256,102)
  const stencil=new T.CanvasTexture(canvas)
  const clock={value:0},motion={value:1},opacity={value:0}
  const matrix=new T.Object3D()
  const blocks:{matrix:T.Matrix4,color:T.Color}[]=[]
  function block(x:number,z:number,y:number,w:number,h:number,l:number,angle:number,light:number){
    matrix.position.set(x,Math.sqrt(radius*radius-x*x-z*z)+y,z)
    matrix.rotation.set(Math.asin(z/radius),angle,-x/radius)
    matrix.scale.set(w,h,l)
    matrix.updateMatrix()
    const color=new T.Color()
    if(light)color.setRGB(6,2.1,.38).multiplyScalar(light)
    else color.setRGB(.042,.083,.132)
    blocks.push({matrix:matrix.matrix.clone(),color})
  }
  for(const z of [0,-endpoint]){
    for(let i=0;i<24;i++){
      const a=i*Math.PI/12
      const x=Math.sin(a)*22
      if(Math.abs(x)<4)continue
      const north=z+Math.cos(a)*22
      block(x,north,.15,1.24,.65,.84,a,0)
      block(x,north,.52,.91,.11,.5,a,1)
    }
    for(const side of [-1,1]){
      // Paired receiver fins. The first array has broken off at the ice.
      for(let j=0;j<3;j++){
        const x=side*(25+j*1.6),north=z-15+j*2
        const h=(z===0?4:18)*(1-j*.24)
        block(x,north,.68,2.4,2.2,2.8,.15,0)
        block(x,north,h*.46,1.23,h,1.4,.15,0)
        block(x,north,h*.91,1.27,.24,1.45,.15,.86)
        block(x,north,h, .55,h*.09, .66,.15,0)
        block(x,north,h*1.16,.11,h*.31,.11,0,0)
        block(x,north,h*1.32,.22,.21,.22,0,.92)
        for(let i=1;i<=5;i++){
          block(x,north,h*i*.147,1.39,.14,1.59,.15,0)
          block(x,north+.74,h*(i+.48)*.147,.17,h*.076,.17,.15,.64)
        }
      }
    }
  }
  const fixtures=new T.InstancedMesh(new T.CylinderGeometry(.42,.55,1,8),new T.ShaderMaterial({
    transparent:true,uniforms:{opacity},
    vertexShader:`
      varying vec3 finish;
      void main(){
        vec3 n=normalize(normalMatrix*mat3(instanceMatrix)*normal);
        float spec=pow(abs(dot(n,normalize(vec3(.7,.19,.63)))),7.);
        finish=instanceColor;
        if(finish.r<.1)finish*=.29+.48*max(n.y,0.)+spec*4.2;
        gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.);
      }`,
    fragmentShader:`
      varying vec3 finish;
      uniform float opacity;
      void main(){gl_FragColor=vec4(finish,opacity);}
    `
  }),blocks.length)
  blocks.forEach(({matrix,color},i)=>{
    fixtures.setMatrixAt(i,matrix)
    fixtures.setColorAt(i,color)
  })
  fixtures.renderOrder=-3
  root.add(fixtures)

  // Localised cryovolcanism. One instanced draw, each vent faces the
  // viewer around its own vertical. Fade the column at both edges.
  const plumes=new T.InstancedMesh(new T.PlaneGeometry(1,1),new T.ShaderMaterial({
    transparent:true,blending:T.AdditiveBlending,depthWrite:false,
    uniforms:{grain:{value:grain},clock,motion,opacity},
    vertexShader:`
      varying vec2 uv0;
      varying float seed;
      void main(){
        vec4 base=modelViewMatrix*instanceMatrix[3];
        vec3 up=mat3(modelViewMatrix)*instanceMatrix[1].xyz;
        vec3 side=normalize(cross(base.xyz,up));
        seed=instanceMatrix[3].z;
        uv0=uv;
        gl_Position=projectionMatrix*vec4(base.xyz+side*position.x*length(instanceMatrix[0].xyz)+uv.y*up,1.);
      }`,
    fragmentShader:noise+`
      varying vec2 uv0;
      varying float seed;
      uniform float clock,motion,opacity;
      void main(){
        float h=uv0.y,t=clock*(.1+.9*motion);
        float x=(uv0.x-.5)*2.;
        float w=.061+.57*h;
        vec3 p=vec3(x*3.1,h*4.6-t*.62,seed+t*.13);
        float curl=noise3(p);
        float billow=fbm(p*2.7+curl*2.);
        x+=h*(.58*curl-.26)+w*(billow-.5)*.8;
        float column=exp(-x*x/(w*w))*(1.-smoothstep(.04,1.,h));
        float steam=column*smoothstep(.22,.88,billow+.18*curl);
        float fade=(1.-smoothstep(.72,1.,abs(uv0.x*2.-1.)))*opacity;
        vec3 c=mix(vec3(.03,.54,.88),vec3(.59,.85,1.),smoothstep(0.,.36,h));
        gl_FragColor=vec4(c,fade*(steam*.86+column*.74*exp(-h*12.)));
      }`
  }),8)
  const vents=[[-37,-58,45],[40,-125,69],[-44,-193,81],[38,-274,41],[-38,-328,66],[39,-408,74],[-44,-494,85],[41,-515,58]]
  vents.forEach(([x,z,h],i)=>{
    matrix.position.set(x,Math.sqrt(radius*radius-x*x-z*z)-.4,z)
    matrix.rotation.set(Math.asin(z/radius),0,-x/radius)
    matrix.scale.set(h*.76,h,1)
    matrix.updateMatrix()
    plumes.setMatrixAt(i,matrix.matrix)
  })
  plumes.renderOrder=-2
  root.add(plumes)

  // A deterministic ballistic spray of ice grains around each fissure.
  const spray=new T.BufferGeometry()
  const sources=new Float32Array(vents.length*128*3)
  for(let i=0;i<sources.length/3;i++){
    const [x,z]=vents[i%vents.length]
    sources.set([x,Math.sqrt(radius*radius-x*x-z*z),z],i*3)
  }
  spray.setAttribute('position',new T.BufferAttribute(sources,3))
  const crystals=new T.Points(spray,new T.ShaderMaterial({
    uniforms:{clock,motion,opacity},transparent:true,depthWrite:false,blending:T.AdditiveBlending,
    vertexShader:`
      uniform float clock,motion;
      varying float flash;
      void main(){
        float id=float(gl_VertexID);
        float a=id*2.39996;
        float age=fract(id*.3317+clock*(.16+.1*fract(.731*id))*(.12+.88*motion));
        vec3 v=vec3(cos(a),0.,sin(a))*age*(3.+17.*fract(.217*id));
        v.y=age*(1.-age)*(25.+135.*fract(.0971*id));
        vec4 p=modelViewMatrix*vec4(position+v,1.);
        gl_Position=projectionMatrix*p;
        gl_PointSize=clamp(245./max(1.,-p.z),1.,4.);
        flash=sin(age*3.14159)*(.35+.65*fract(id*.51))*(1.-smoothstep(130.,440.,-p.z));
      }`,
    fragmentShader:`
      varying float flash;
      uniform float opacity;
      void main(){
        gl_FragColor=vec4(.59,.91,1.,flash*opacity*(1.-smoothstep(.15,.5,length(gl_PointCoord-.5))));
      }`
  }))
  crystals.renderOrder=-1
  root.add(crystals)
  function update(origin:T.Vector3,time:number,reduced:boolean,blend:number){
    root.position.copy(origin).normalize().multiplyScalar(-radius)
    const dist=Math.hypot(root.position.x,root.position.y+radius,root.position.z)
    opacity.value=blend*(1-T.MathUtils.smoothstep(dist,1150,1720))
    root.visible=opacity.value>.002
    motion.value=reduced?0:1
    clock.value=time
  }
  return {root,update,endpoint,stencil}
}
