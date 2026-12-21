// Visual and functional pass for Opal (prism, world 2). Run with Vite on port 5187.
import { chromium } from 'playwright-core'
import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'

const url = process.argv.find(a => a.startsWith('http')) ?? 'http://127.0.0.1:5187/'
const browser = await chromium.launch({ channel: 'chrome' })
try {
  const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } })
  const errors = []
  page.setDefaultTimeout(120000)
  page.on('pageerror', e => errors.push(String(e)))
  page.on('console', e => {
    if (e.type() === 'error') {
      console.error(e.text().slice(-800))
      errors.push(e.text().slice(-800))
    }
  })
  await mkdir('.tests/prism', { recursive: true })
  const snap = name => page.screenshot({ path: '.tests/prism/' + name + '.jpg', quality: 92 })
  await page.goto(url)
  await page.waitForFunction(() => window.sim?.flight.site.ready)
  await page.waitForSelector('#loading', { state: 'detached' })

  // Orbital material from Vesper, the terminator, the night side and the pole.
  const orbitalViews = [
    ['orbit-day', 'light'],
    ['orbit-terminator', 'term'],
    ['orbit-night', 'night'],
    ['orbit-pole', 'pole']
  ]
  for (const [name, dir] of orbitalViews) {
    const info = await page.evaluate(dir => {
      sim.reset()
      const f = sim.flight
      f.world = 2
      f.p.set(0, 0, 24)
      const index = f.signals.findIndex(s => s.id === 'prism')
      const body = f.signals[index]
      const toLight = body.p.clone().negate().normalize()
      let away
      if (dir === 'light') away = toLight.clone()
      else if (dir === 'night') away = toLight.clone().negate()
      else if (dir === 'pole') away = body.p.clone().set(-.25, 1, -.32).normalize()
      else {
        const up = { x: 0, y: 1, z: 0 }
        away = toLight.clone().cross(body.p.clone().set(up.x, up.y, up.z)).normalize()
        if (away.lengthSq() < .01) away = toLight.clone().cross(body.p.clone().set(1, 0, 0)).normalize()
      }
      f.p.copy(body.p).addScaledVector(away, 7.4)
      f.v.setScalar(0)
      f.selectSite(index)
      f.autopilot()
      const idle = new Set()
      let steps = 0
      while (f.auto && steps++ < 7000) f.step(1 / 120, idle)
      if (f.auto || f.target?.id !== 'prism') throw Error('Orbital approach failed ' + dir)
      return { steps, alt: f.p.distanceTo(body.p) }
    }, dir)
    console.log(name, info)
    await page.waitForTimeout(900)
    await snap(name)
  }

  // Landing sequence from the brief.
  const landing = await page.evaluate(() => {
    sim.reset()
    const f = sim.flight
    f.world = 2
    f.p.set(0, 0, 24)
    f.selectSite(f.signals.findIndex(s => s.id === 'prism'))
    f.autopilot()
    for (let i = 0; i < 7000 && f.auto; i++) f.step(1 / 120, new Set())
    if (f.auto || f.target?.id !== 'prism') throw Error('Approach failed')
    return { alt: f.p.length() }
  })
  console.log('approach', landing)
  await page.waitForTimeout(700)
  await snap('orbit-approach')
  await page.evaluate(() => {
    const f = sim.flight
    if (!f.toggleLanding()) throw Error('toggleLanding rejected')
    for (let i = 0; i < 260; i++) f.step(1 / 120, new Set())
  })
  await page.waitForTimeout(600)
  await snap('descent')
  await page.evaluate(() => {
    const f = sim.flight
    for (let i = 0; i < 560; i++) f.step(1 / 120, new Set())
  })
  await page.waitForFunction(() => sim.flight.site.tiles > 0 && sim.flight.onGround)
  await page.waitForTimeout(1100)
  await snap('landed')
  const ground = await page.evaluate(() => ({ pad: sim.flight.site.ground(0, 0), floor: sim.flight.landing.floor }))
  console.log('pad/floor', ground)
  assert.equal(ground.pad, 0)
  assert.equal(ground.pad, ground.floor)

  // Cockpit.
  await page.evaluate(() => sim.view.rig.change(5))
  await page.waitForTimeout(450)
  await snap('cockpit')
  await page.evaluate(() => sim.view.rig.change(0))
  await page.waitForTimeout(200)

  // Low flight, motion frames and a short frame-time sample.
  await page.mouse.wheel(0, -120)
  await page.waitForFunction(() => sim.flight.surfaceMultiplier === 1.5)
  await page.keyboard.down('w')
  await page.waitForTimeout(1400)
  await snap('low-flight')
  const timing = await page.evaluate(async () => {
    const f = sim.flight, arr = []
    let then = performance.now()
    for (let i = 0; i < 44; i++) {
      const now = await new Promise(requestAnimationFrame)
      if (i > 4) arr.push(now - then)
      then = now
    }
    arr.sort((a, b) => a - b)
    return {
      tiles: f.site.tiles, clearance: Math.round(f.surface.clearance),
      speed: Math.round(f.surface.velocity.length()),
      scale: sim.view.scale,
      p50: +arr[Math.floor(arr.length * .5)].toFixed(1),
      p95: +arr[Math.floor(arr.length * .95)].toFixed(1)
    }
  })
  console.log('low flight', timing)
  assert.ok(timing.tiles > 0 && timing.tiles <= 25 && timing.clearance >= 0)
  await snap('low-flight-moving')
  await page.keyboard.up('w')
  await page.waitForTimeout(250)

  // Surface day, night and terminator views: cruise around Opal until the
  // local zenith cosine relative to Vesper reaches each lighting phase.
  async function sunCosine() {
    return page.evaluate(() => {
      const f = sim.flight
      const radial = f.p.clone().sub(f.target.p).normalize()
      return f.p.clone().negate().normalize().dot(radial)
    })
  }
  async function moveSunPhase(kind, limit) {
    return page.evaluate(({ kind, limit }) => {
      const f = sim.flight
      const go = new Set(['KeyB'])
      const cos = () => {
        const radial = f.p.clone().sub(f.target.p).normalize()
        return f.p.clone().negate().normalize().dot(radial)
      }
      const start = cos()
      let reversed = false
      for (let i = 0; i < 120 * 110; i++) {
        f.step(1 / 120, go)
        if (i > 360 && i % 120 === 0) {
          const c = cos()
          const bad = kind === 'higher' ? c < start : c > start
          if (!reversed && bad) {
            if (f.surface) f.surface.heading += Math.PI
            reversed = true
          }
          if (kind === 'higher' && c >= limit) return c
          if (kind === 'lower' && c <= limit) return c
        }
      }
      return cos()
    }, { kind, limit })
  }
  for (const [name, kind, limit] of [
    ['surface-day', 'higher', .48],
    ['surface-night', 'lower', -.32],
    ['surface-terminator', 'higher', -.03]
  ]) {
    const cos = await moveSunPhase(kind, limit)
    console.log(name, 'sun cosine', cos.toFixed(3))
    await page.evaluate(() => {
      const f = sim.flight
      if (!f.surface) throw Error('No surface pilot')
      f.surface.cruise = 0
      f.surface.velocity.set(0, 0, 0)
      f.surface.position.y = f.site.ground(0, 0) + 520
      f.surface.lowHeight = f.surface.position.y
    })
    await page.waitForTimeout(1700)
    await snap(name)
  }

  // B cruise/high pass, release and return to the ground.
  await page.keyboard.down('b')
  await page.waitForFunction(() => sim.flight.surface?.cruise === 1, null, { timeout: 30000 })
  await page.waitForTimeout(500)
  await snap('cruise-high')
  await page.keyboard.up('b')
  await page.waitForFunction(() => sim.flight.surface?.cruise === 0 && sim.flight.site.tiles > 0, null, { timeout: 30000 })
  await page.waitForTimeout(1000)
  await snap('cruise-return')

  // Launch back to orbit.
  await page.keyboard.press('l')
  await page.waitForFunction(() => !sim.flight.landing, null, { timeout: 30000 })
  await page.waitForTimeout(400)
  await snap('space')
  assert.equal(await page.evaluate(() => sim.flight.site.tiles), 0)

  console.log('errors', errors)
  assert.deepEqual(errors, [])
} finally {
  await browser.close()
}
