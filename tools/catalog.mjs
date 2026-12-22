import {chromium} from 'playwright-core'
import {writeFile} from 'node:fs/promises'

// Capture the same ordering as the shipped catalogue. Requires the local dev server.
const browser=await chromium.launch({channel:'chrome'})
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } })
const errors = []
page.on('pageerror', e => { console.log('PAGEERR:', String(e)); errors.push(String(e)) })
page.on('console', e => { if (e.type() === 'error') { console.log('CONERR:', e.text().slice(0, 300)); errors.push(e.text()) } })

const waitFrames = (n = 8) => page.evaluate(n => new Promise(res => {
  let i = 0; const tick = () => (++i >= n ? res() : requestAnimationFrame(tick)); requestAnimationFrame(tick)
}), n)

try {
  await page.goto('http://127.0.0.1:5173/')
  await page.waitForFunction(() => window.sim !== undefined, null, { timeout: 180000 })
  const SIGNALS=await page.evaluate(async()=>{
    const {previews}=await import('/src/catalog.ts')
    const {sites}=await import('/src/system.ts')
    const worldOf=new Map(sites.flatMap((list,w)=>list.map(s=>[s.id,w])))
    if(worldOf.size!==previews.length||new Set(previews).size!==previews.length)throw Error('Signal count mismatch')
    return previews.map(id=>{
      if(!worldOf.has(id))throw Error('Unknown signal '+id)
      return [worldOf.get(id),id]
    })
  })
  await page.evaluate(() => { sim.view.setQuality(3); sim.view.setView(1) })
  await waitFrames(30)
  // Hide HUD while snapping thumbnails
  await page.keyboard.press('h')
  await waitFrames(4)

  const tileW = 112, tileH = 72
  const atlasB64 = []

  for (const [world, id] of SIGNALS) {
    await page.evaluate(({ world, id }) => {
      const f = sim.flight, rig = sim.view.rig
      f.transit = 0; f.landing = null; f.auto = false; f.orbit = false; f.tracking = false; f.escort = -1
      f.world = world
      f.v.set(0, 0, 0); f.boost = 0; f.engine = 0; f.bank = 0; f.pitch = 0; f.yaw = 0
      if (world === 1 || world === 7) {
        if (id === 'whiteGate') f.w = -0.65
        else if (id === 'fractalGate') f.w = 0.65
        else f.w = 0
      }
      const idx = f.signals.findIndex(s => s.id === id)
      const s = f.signals[idx]
      f.selected = idx
      rig.change(4)
      const dist = (() => {
        if (id === 'quasarCore') return 26
        if (id === 'quasarJetNorth') return 22
        if (id === 'quasarTorus') return 30
        if (id === 'supernovaCore') return 14
        if (id === 'supernovaRing') return 22
        if (id === 'supernovaFilament') return 20
        if (id === 'supernovaBlast') return 28
        if (id === 'whiteCore') return 12
        if (id === 'star') return 5.4
        if (id === 'prism' || id === 'ice') return 6.2
        if (id === 'beacon') return 1.55
        if (id === 'relic') return 2.8
        if (id === 'vesperReturn' || id === 'returnFold') return 10.5
        if (id === 'quasarReturn' || id === 'supernovaReturn') return 18
        if (id === 'fractalReturn') return 8.8
        if (id === 'fractalCore' || id === 'fractalEcho') return 3.8
        if (id === 'continuumGate' || id === 'tessVesper' || id === 'tessWhite' || id === 'tessFractal' || id === 'tessQuasar' || id === 'tessSupernova') return 66
        if (world === 1) return 6.8
        if (id === 'relay') return 1.8
        if (id === 'belt') return 3.4
        if (id === 'comet') return 6.5
        if (s.radius > 0) return s.radius * 3.1
        return 10
      })()
      const p = s.p.clone()
      const refLight = (() => {
        if (world === 0 && (id === 'vela' || id === 'nereid' || id === 'nereidMoon' || id === 'cirrus' || id === 'rime' || id === 'ochre')) {
          return f.system.bodies[5].p.clone().sub(p).normalize()
        }
        if (world === 0) return p.clone().negate().normalize()
        if (world === 2) return p.clone().negate().normalize()
        return p.clone().set(0.45, 0.3, 1.0).normalize()
      })()
      const side = refLight.clone().cross(p.clone().set(0, 1, 0))
      if (side.lengthSq() < 0.01) side.set(1, 0, 0)
      side.normalize()
      const camDir = refLight.clone().multiplyScalar(0.65).addScaledVector(side, 0.72).addScaledVector(p.clone().set(0, 1, 0), 0.16).normalize()
      if (world === 5 && id === 'quasarCore') {
        rig.free.set(0, 14, 34)
      } else if (world === 5 && id === 'quasarTorus') {
        rig.free.set(30, 8, 12)
      } else if (world === 6 && id === 'supernovaCore') {
        rig.free.set(0, 3, 20)
      } else if (world === 6 && id === 'supernovaBlast') {
        rig.free.set(18, 12, 24)
      } else if (world === 7) {
        const inward = p.clone().negate().normalize()
        rig.free.copy(p).addScaledVector(inward, 64)
      } else if (world === 1) {
        const inward = p.clone().negate().normalize()
        rig.free.copy(p).addScaledVector(inward, 6.2)
      } else if (id === 'vesperReturn' || id === 'returnFold' || id === 'quasarReturn' || id === 'supernovaReturn' || id === 'fractalReturn') {
        rig.free.copy(p).add(p.clone().set(0.25, 0.18, 1).normalize().multiplyScalar(dist))
      } else if (id === 'star' || id === 'whiteCore') {
        rig.free.copy(p).add(p.clone().set(0, 0.25, 1).normalize().multiplyScalar(dist))
      } else {
        rig.free.copy(p).addScaledVector(camDir, dist)
      }
      const look = p.clone().sub(rig.free).normalize()
      // Keep camera upright (no upside-down flip)
      const upVec = p.clone().set(0, 1, 0)
      rig.camera.position.copy(rig.free)
      rig.camera.up.copy(upVec)
      rig.camera.lookAt(p)
      rig.freeRot.copy(rig.camera.quaternion)
      f.p.copy(rig.free)
      f.rot.copy(rig.freeRot)
    }, { world, id })
    await waitFrames(8)
    const buf = await page.screenshot({ type: 'png' })
    atlasB64.push(buf.toString('base64'))
  }

  // Stitch into single crisp vertical WebP atlas in Chromium canvas
  const webpDataUrl = await page.evaluate(async ({ frames, w, h }) => {
    const canvas = document.createElement('canvas')
    canvas.width = w
    canvas.height = h * frames.length
    const ctx = canvas.getContext('2d')
    for (let i = 0; i < frames.length; i++) {
      const img = new Image()
      img.src = 'data:image/png;base64,' + frames[i]
      await new Promise(r => (img.onload = r))
      // Center-crop 16:9 canvas to match tile aspect nicely
      const srcAspect = img.width / img.height, dstAspect = w / h
      let sx = 0, sy = 0, sw = img.width, sh = img.height
      if (srcAspect > dstAspect) { sw = img.height * dstAspect; sx = (img.width - sw) / 2 }
      else { sh = img.width / dstAspect; sy = (img.height - sh) / 2 }
      ctx.drawImage(img, sx, sy, sw, sh, 0, i * h, w, h)
    }
    return canvas.toDataURL('image/webp', 0.86)
  }, { frames: atlasB64, w: tileW, h: tileH })

  const b64 = webpDataUrl.replace(/^data:image\/webp;base64,/, '')
  if(errors.length)throw Error(errors.join('\n'))
  await writeFile('src/catalog.webp', Buffer.from(b64, 'base64'))
  console.log(`Wrote src/catalog.webp (${SIGNALS.length} tiles, ${Math.round(Buffer.from(b64, 'base64').length / 1024)} KB)`)
} finally { await browser.close() }
