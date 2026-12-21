import assert from 'node:assert/strict'

// Reuse the already loaded game. Advance the fixed-step simulation between
// samples, but leave material compilation, rendering and input to Chrome.
export async function regions(page){
  for(const id of ['nereid','cirrus']){
    await page.evaluate(id=>{
      sim.reset()
      const f=sim.flight, i=f.signals.findIndex(s=>s.id===id)
      const b=f.signals[i]
      f.p.copy(b.p)
      f.p.z+=1.2*b.radius
      f.v.copy(b.velocity)
      f.v.z-=.8
      const idle=new Set()
      for(let n=0;n<800;n++)f.step(1/120,idle)
      if(!f.onGround||f.target.id!==id)throw Error('Missing proximity landing '+id)
    },id)
    await page.keyboard.press('h')
    await page.waitForTimeout(1200)
    const result=await page.evaluate(()=>{
      const f=sim.flight
      const pad=f.site.ground(0,0)
      const lift=new Set(['Space','ShiftLeft','KeyW'])
      for(let n=0;n<600;n++)f.step(1/120,lift)
      return [pad,f.landing.floor,f.surface.clearance,f.site.tiles]
    })
    console.log(id,result)
    assert.equal(result[0],result[1])
    assert.ok(result[2]>=0&&result[3]===25)
    await page.waitForTimeout(750)
    await page.screenshot({path:'.tests/'+id+'-low.jpg',quality:94})
  }
  await page.evaluate(()=>sim.reset())
  await page.keyboard.press('h')
  await page.keyboard.press('y')
  await page.waitForFunction(()=>sim.flight.eventAge()>0)
  for(const age of [5,23,48]){
    await page.evaluate(age=>{sim.flight.disruptionStart=sim.flight.clock-age},age)
    await page.waitForTimeout(750)
    await page.screenshot({path:'.tests/tide-'+age+'.jpg',quality:94})
  }
}
