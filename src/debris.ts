import * as T from 'three'
import { rocks,random,type Orrery } from './system.ts'
import noise from './noise.glsl?raw'

const vert=`
uniform float clock;
varying vec3 surface,worldPos,n;
varying float seed,heat;
void main(){
  seed=instanceColor.r;
  heat=instanceColor.g;
  float t=clock*(.055+.16*seed);
  mat3 spin=mat3(cos(t),sin(t),0.,-sin(t),cos(t),0.,0.,0.,1.);
  n=normalize(mat3(instanceMatrix)*spin*normal);
  surface=position;
  worldPos=(instanceMatrix*vec4(spin*position,1.)).xyz;
  gl_Position=projectionMatrix*viewMatrix*vec4(worldPos,1.);
}`
const frag=`
varying vec3 surface,worldPos,n;
varying float seed,heat;
uniform float clock;
void main(){
  vec3 p=surface*4.2+seed*8.;
  float rock=fbm(p);
  float grit=noise3(p*22.)*.64+noise3(p*62.)*.36;
  float veins=abs(noise3(p*1.6+rock*2.)-.49);
  vec3 normal=normalize(n*.61+normalize(cross(dFdx(worldPos),dFdy(worldPos)))*.39);
  normal=normalize(normal+.7*(vec3(grit,noise3(p*9.),rock)-.5));
  float d=max(0.,dot(normal,-normalize(worldPos)));
  vec3 base=mix(vec3(.11,.087,.067),vec3(.31,.28,.26),seed);
  vec3 c=base*pow(rock+.48,3.)*(.44+grit)*(.55+1.3*veins);
  c*=vec3(1.38,1.04,.82)*d+vec3(.034,.046,.069);
  c+=vec3(1.78,.27,.014)*heat*(exp(-veins*41.)+.03)*(.84+.16*sin(clock*1.3+p.x));
  gl_FragColor=vec4(c,1.);
}`
type Pack={mesh:T.InstancedMesh; ids:number[]}
export class Debris {
  group=new T.Group()
  private batches:Pack[]=[]
  private transforms:T.Matrix4[]=[]
  private colors:T.Color[]=[]
  private clock={value:0}
  private frustum=new T.Frustum()
  private clip=new T.Matrix4()
  private sphere=new T.Sphere()
  constructor(grain:T.Texture){
    const material=new T.ShaderMaterial({vertexShader:vert,fragmentShader:noise+frag,uniforms:{clock:this.clock,grain:{value:grain}}})
    const rng=random(827),obj=new T.Object3D()
    for(const {p,radius,seed,heat} of rocks){
      obj.position.copy(p);obj.scale.setScalar(radius)
      obj.rotation.set(rng()*6,rng()*6,rng()*6);obj.updateMatrix()
      this.transforms.push(obj.matrix.clone())
      this.colors.push(new T.Color(seed,heat,0))
    }
    for(let i=0;i<8;i++){
      const high=i>3
      const k=i%4
      const geo=new T.IcosahedronGeometry(1,high?7:2)
      const a=geo.attributes.position
      for(let j=0;j<a.count;j++){
        const x=a.getX(j),y=a.getY(j),z=a.getZ(j)
        const d=.87+.13*Math.cos(x*7+k)*Math.sin(y*4+k*z)+.08*Math.sin(z*12+x*9)+.033*Math.cos(x*32-y*15)
        a.setXYZ(j,x*d,y*d*(.64+.078*k),z*d)
      }
      const mesh=new T.InstancedMesh(geo,material,Math.ceil(rocks.length/4))
      mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
      mesh.setColorAt(0,this.colors[0])
      mesh.frustumCulled=false
      this.batches.push({mesh,ids:[]})
      this.group.add(mesh)
    }
  }
  update(camera:T.PerspectiveCamera,time:number,system:Orrery){
    system.moveRocks()
    this.clock.value=time
    this.frustum.setFromProjectionMatrix(this.clip.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse))
    for(const batch of this.batches)batch.ids.length=0
    for(let i=0;i<rocks.length;i++){
      const {radius}=rocks[i],p=system.rocks[i]
      const d2=p.distanceToSquared(camera.position)
      if(d2>radius*radius*1700000||!this.frustum.intersectsSphere(this.sphere.set(p,radius*1.18)))continue
      this.transforms[i].setPosition(p)
      this.batches[i%4+(d2<radius*radius*1024?4:0)].ids.push(i)
    }
    for(const {mesh,ids} of this.batches){
      mesh.count=ids.length;mesh.visible=ids.length>0
      if(!mesh.visible)continue
      for(let k=0;k<ids.length;k++){
        mesh.setMatrixAt(k,this.transforms[ids[k]])
        mesh.setColorAt(k,this.colors[ids[k]])
      }
      mesh.instanceMatrix.needsUpdate=true
      mesh.instanceColor!.needsUpdate=true
    }
  }
}
