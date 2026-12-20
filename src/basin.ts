import * as T from 'three'
import {axis,segments} from './rime-height.ts'
import noise from './noise.glsl?raw'

// Tangent patch in ship coordinates. Exponential spacing keeps the landing
// site detailed while the outermost vertices reach the distant ridgelines.
export function makeSaltBasin(grain:T.Texture,heights:Float32Array){
  // Emit the same triangles as PlaneGeometry directly into typed buffers.
  // No temporary JS arrays, UVs or plane rotation for this world-space shader.
  const grid=new T.BufferGeometry(),stride=axis.length
  const pos=new T.BufferAttribute(new Float32Array(stride*stride*3),3)
  const indices=new Uint32Array(segments*segments*6)
  let k=0
  for(let z=0;z<stride;z++)for(let x=0;x<stride;x++){
    const a=z*stride+x,b=a+stride
    pos.setXYZ(a,axis[x],heights[a],axis[z])
    if(x===segments||z===segments)continue
    indices[k++]=a;indices[k++]=b;indices[k++]=a+1
    indices[k++]=b;indices[k++]=b+1;indices[k++]=a+1
  }
  grid.setAttribute('position',pos)
  grid.setIndex(new T.BufferAttribute(indices,1))
  grid.computeVertexNormals()
  const material=new T.ShaderMaterial({
    uniforms:{shipXZ:{value:new T.Vector2()},grain:{value:grain},lightDir:{value:new T.Vector3()},blend:{value:0},height:{value:0}},
    side:T.DoubleSide,transparent:true,
    vertexShader:`
      varying vec3 local,slope;
      void main(){
        local=position;
        slope=normal;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(local,1.);
      }`,
    fragmentShader:noise+`
      varying vec3 local,slope;
      uniform vec3 lightDir;
      uniform float blend,height;
      uniform vec2 shipXZ;
      void main(){
        vec3 n=normalize(cross(dFdx(local),dFdy(local)));
        if(n.y<0.)n=-n;
        n=normalize(mix(n,slope,.78));
        float d=length(local.xz);
        vec3 q=local*vec3(.026,.081,.026);
        float salt=fbm(q);
        float vein=abs(noise3(q*1.6+salt*.74)-.53);
        float split=abs(noise3(q*7.+salt*.47)-.48);
        float fracture=min(vein,split*2.7);
        float width=max(.002,fwidth(fracture));
        // Suppress subpixel salt grains instead of evaluating six noisy octaves.
        float detailWeight=1.-smoothstep(.15,.82,length(fwidth(local)));
        float grit=.52;
        if(detailWeight>.001){
          grit+=detailWeight*(.72*noise3(local*1.65)+.28*noise3(local.yzx*3.43)-.5);
        }
        float crust=smoothstep(.28,.65,salt+.23*(grit-.5));
        vec3 rock=mix(vec3(.068,.048,.045),vec3(.37,.23,.145),salt);
        float frost=smoothstep(.48,.97,n.y)*(.35+.65*crust);
        vec3 base=mix(rock,vec3(.76,.79,.78),frost);
        base=mix(base,vec3(.26,.061,.018),exp(-vein*13.)*.78);
        base*=1.-.86*exp(-fracture*80.)*.035/(width+.035);
        vec3 grainNormal=vec3(salt-.5,0.,grit-.5);
        n=normalize(n+grainNormal*.21);
        float strata=noise3(vec3(local.xz*.019,local.y*.29+salt*1.6));
        base*=.69+.52*strata;
        float facing=max(0.,dot(n,lightDir));
        vec2 groundOffset=local.xz-shipXZ;
        vec2 footprint=(groundOffset+lightDir.xz*height/max(.45,lightDir.y))/vec2(4.,8.);
        float shadow=1.-.85*exp(-height*.025)*exp(-dot(footprint,footprint));
        vec3 col=base*(.56+.86*grit)*(vec3(.085,.112,.166)+vec3(2.9,1.93,1.05)*facing*shadow);
        float haze=1.-exp(-length(groundOffset)*.00032);
        col+=vec3(.35,.47,.65)*exp(-height*.14)*exp(-length(groundOffset-vec2(0.,4.))*.46)*frost;
        col=mix(col,vec3(.41,.34,.31),haze*.72);
        gl_FragColor=vec4(col,blend*(1.-smoothstep(5850.,7400.,d)));
      }`
  })
  const mesh=new T.Mesh(grid,material)
  mesh.frustumCulled=false
  mesh.renderOrder=-5
  return mesh
}
