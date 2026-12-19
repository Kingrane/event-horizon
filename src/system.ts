import { Vector3 as V } from 'three'

export type Site={
  id:string; name:string; p:V; radius:number; stop:number; w:number; log:string
}
function site(id:string,name:string,p:V,radius:number,stop:number,log:string,w=0):Site{
  return {id,name,p,radius,stop,log,w}
}
export const giant=new V(-28,6,-20), ember=new V(14.5,-4.7,17.4), station=new V(8,3.8,13.4)
export const exit=new V(6,2,-23), ice=new V(9,-1.7,3)
export const sites:Site[][]=[
 [
  site('relay','Kestrel  ·  Silent station',station,.53,1.48,'Last transmission, day 143. “We lost Orpheus inside the shadow. Her clock is still ticking.”'),
  site('giant','Lyra  ·  Ring system',giant,3.8,11,'A repeating pulse in the ring shadows. The intervals match Orpheus’ missing flight recorder.'),
  site('ember','Cinder  ·  Tidal fracture',ember,1.23,3.4,'The planet is coming apart. Fragments of a survey probe are transmitting from inside the magma stream.'),
  site('belt','The Drift  ·  Debris belt',new V(12,-7,16),0,1.4,'A recorder lodged in a nickel boulder. “The signal returns before we send it. Follow the gold thread.”')
 ],
 [
  site('gate','Aperture  ·  Exit',exit,0,0,'A hole in the lattice. The pulse is strongest at W +1.00. Fly through the spherical shell.',1),
  site('memory','Orpheus  ·  Echo',new V(-5,1,-9),0,2.4,'“We were not following a beacon. We were following you.” The timestamp is tomorrow.',-.45)
 ],
 [
  site('ice','Nix  ·  Ice moon',ice,2.23,6,'Tracks cross the ice below. There are two landing sites. One carries the Kepler registry.'),
  site('beacon','Orpheus  ·  Rescue beacon',new V(-6,2.2,8),.24,.92,'“Kepler, we have your signal. We have been waiting nine years.” A crew manifest follows. Everyone is alive.'),
  site('star','Vesper  ·  Pulsar',new V(),.97,4.7,'The beacon borrows its cadence from this pulsar. The message has crossed both systems in a single beat.')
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
  const angle=arc?.65+(rng()-.5)*.51:rng()*Math.PI*2
  const r=20.25+(rng()-.5)*(arc?3.7:2.6)
  const p=new V(Math.sin(angle)*r,-7+(rng()-.5)*(arc?2.45:1.55),Math.cos(angle)*r)
  if(p.distanceTo(sites[0][3].p)<.65)continue
  rocks.push({p,radius:.012+Math.pow(rng(),4)*.179,seed:rng(),heat:0})
}
for(let i=0;i<190;i++){
  const t=rng(), q=t*3.1
  const p=ember.clone().multiplyScalar(.89-t*.55)
  p.x-=1.7*Math.sin(q)+.4*(rng()-.5)
  p.z+=t*t*4.7+.49*(rng()-.5)
  p.y+=.5*(rng()-.5)
  rocks.push({p,radius:.014+rng()**4*.155*(1.-t),seed:rng(),heat:1.-t*.8})
}
export const moons=[{r:.43,d:6.5,t:.55},{r:.29,d:8.6,t:3.74},{r:.18,d:9.75,t:1.2}]
export function moonPosition(m:typeof moons[number],time:number,to:V){
  const a=m.t+time*.028*(7/m.d)**1.5
  return to.set(m.d*Math.cos(a),.28*m.d*Math.cos(a)+.21*m.d*Math.sin(a),m.d*Math.sin(a)).add(giant)
}
const delta=new V(),moon=new V()
export function resolveContacts(p:V,v:V,world:number,time:number){
  // One simulation tick spans at most .10 units. Also check the swept segment
  // so a small rock cannot be skipped at boost speed.
  const speed=v.lengthSq()
  function hit(at:V,r:number){
    delta.subVectors(p,at)
    const limit=r+.016
    if(delta.lengthSq()>(limit+.11)**2)return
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
  for(const body of sites[world])if(body.radius)hit(body.p,body.radius)
  if(world!==0)return
  if(p.distanceToSquared(giant)<130)for(const m of moons)hit(moonPosition(m,time,moon),m.r)
  if(p.y<-.9)for(const rock of rocks)hit(rock.p,rock.radius)
}
