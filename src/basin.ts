import * as T from 'three'
import noise from './noise.glsl?raw'

// Tangent patch in ship coordinates. Exponential spacing keeps the landing
// site detailed while the outermost vertices reach the distant ridgelines.
export function makeSaltBasin(grain:T.Texture){
  const grid=new T.PlaneGeometry(2,2,336,336).rotateX(-Math.PI/2)
  const pos=grid.attributes.position
  const spread=(u:number)=>Math.sign(u)*12*Math.expm1(Math.abs(u)*6.45)
  for(let i=0;i<pos.count;i++)pos.setXYZ(i,spread(pos.getX(i)),0,spread(pos.getZ(i)))
  const material=new T.ShaderMaterial({
    uniforms:{grain:{value:grain},lightDir:{value:new T.Vector3()},blend:{value:0},height:{value:0}},
    side:T.DoubleSide,transparent:true,
    vertexShader:noise+`
      varying vec3 local,slope;
      float elevation(vec2 xz){
        float d=length(xz);
        vec3 p=vec3(xz*.00175,9.);
        float bed=fbm(p);
        float cliff=1.-abs(2.*fbm(p*.78+bed*.57)-1.);
        float ridge=smoothstep(.39,.76,bed)*cliff*cliff;
        float rough=fbm(p*26.+bed*3.);
        float basin=(ridge*324.+(rough-.48)*22.)*smoothstep(80.,1390.,d);
        basin+=(rough-.45)*4.*smoothstep(8.,95.,d);
        return basin+(noise3(p*153.)-.5)*.49*smoothstep(4.,24.,d);
      }
      void main(){
        local=position;
        float e=.19+.022*length(local.xz);
        local.y=elevation(local.xz);
        slope=normalize(vec3(local.y-elevation(local.xz+vec2(e,0.)),e,local.y-elevation(local.xz+vec2(0.,e))));
        gl_Position=projectionMatrix*modelViewMatrix*vec4(local,1.);
      }`,
    fragmentShader:noise+`
      varying vec3 local,slope;
      uniform vec3 lightDir;
      uniform float blend,height;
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
        float grit=fbm(local*1.65);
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
        float shadow=1.-.85*exp(-height*.025)*exp(-dot(local.xz/vec2(4.,8.),local.xz/vec2(4.,8.)));
        vec3 col=base*(.56+.86*grit)*(vec3(.085,.112,.166)+vec3(2.9,1.93,1.05)*facing*shadow);
        float haze=1.-exp(-d*.00032);
        col+=vec3(.35,.47,.65)*exp(-height*.14)*exp(-length(local.xz-vec2(0.,4.))*.46)*frost;
        col=mix(col,vec3(.41,.34,.31),haze*.72);
        gl_FragColor=vec4(col,blend*(1.-smoothstep(5850.,7400.,d)));
      }`
  })
  const mesh=new T.Mesh(grid,material)
  mesh.frustumCulled=false
  mesh.renderOrder=-5
  return mesh
}
