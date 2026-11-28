import { animate } from 'motion'
import type { Item } from './data'

// Pose dei capi dal mockup approvato, in funzione della distanza d dal centro (in posizioni).
// Tutti guardano a destra: a sinistra mostrano il fronte, superati il centro mostrano il retro.
const SPACING = 156
const DX = [0, 156, 228, 292, 350]
const TZ = [10, -35, -60, -80, -100]
const RY_LEFT = [8, 62, 76, 82, 86]
const RY_RIGHT = [8, 118, 106, 98, 94]
const VISIBLE = 3.5
const RING_MIN = 6 // sotto i 6 capi la rack ha inizio e fine
const BOX_W = 224, BOX_H = 276

function lerp(t: number[], d: number) {
  const a = Math.min(Math.abs(d), t.length - 1)
  const i = Math.min(Math.floor(a), t.length - 2)
  return t[i] + (t[i + 1] - t[i]) * (a - i)
}

export function pose(d: number) {
  return { x: Math.sign(d) * lerp(DX, d), z: lerp(TZ, d), ry: lerp(d < 0 ? RY_LEFT : RY_RIGHT, d) }
}

const SPRING = { type: 'spring', stiffness: 260, damping: 30 } as const

export class Rack {
  p = 0
  private nodes: HTMLElement[] = []
  private shadows: HTMLElement[] = []
  private lift = new Map<number, number>()
  private flip = 0
  private flipId = -1
  private lastCenter = -1
  private anim?: { stop(): void }
  readonly ring: boolean

  constructor(
    private host: HTMLElement,
    private items: Item[],
    private baseline: number,
    private selected: Set<number>,
    private img: (it: Item, side: 'front' | 'back') => Promise<string>,
    private onCenter: (it: Item, index: number) => void,
    start = 0,
  ) {
    this.ring = items.length >= RING_MIN
    this.p = start
    // scala reale condivisa nella rack: il capo più grande riempie il riquadro del mockup
    const k = Math.min(...items.map(i => Math.min(BOX_W / i.widthMm, BOX_H / i.heightMm)))
    const shBox = host.appendChild(Object.assign(document.createElement('div'), { className: 'shadows' }))
    const stage = host.appendChild(Object.assign(document.createElement('div'), { className: 'stage' }))
    for (const it of items) {
      const w = it.widthMm * k, h = it.heightMm * k
      const n = stage.appendChild(document.createElement('div'))
      n.className = 'item'
      n.style.cssText = `width:${w}px;height:${h}px;margin-left:${-w / 2}px;top:${baseline - h}px`
      n.innerHTML = '<img class="front" alt=""><img class="back" alt="">'
      for (const side of ['front', 'back'] as const)
        img(it, side).then(u => { n.querySelector<HTMLImageElement>('.' + side)!.src = u }).catch(() => {})
      this.nodes.push(n)
      this.shadows.push(shBox.appendChild(Object.assign(document.createElement('div'), { className: 'sh' })))
      this.lift.set(it.id, selected.has(it.id) ? 1 : 0)
    }
    this.bindGestures()
    this.render()
  }

  get center() {
    const n = this.items.length
    return ((Math.round(this.p) % n) + n) % n
  }

  private dist(i: number) {
    const n = this.items.length
    let d = i - this.p
    if (this.ring) d = ((((d + n / 2) % n) + n) % n) - n / 2
    return d
  }

  render() {
    const c = this.center
    if (c !== this.lastCenter) {
      this.lastCenter = c
      this.flip = 0; this.flipId = -1
      this.onCenter(this.items[c], c)
    }
    this.items.forEach((it, i) => {
      const d = this.dist(i), node = this.nodes[i], sh = this.shadows[i]
      const ad = Math.abs(d)
      if (ad > VISIBLE) { node.style.visibility = sh.style.visibility = 'hidden'; return }
      node.style.visibility = sh.style.visibility = 'visible'
      const { x, z, ry } = pose(d)
      const lift = this.lift.get(it.id)!
      const rot = ry + (it.id === this.flipId ? this.flip : 0)
      node.style.transform = `translateX(${x}px) translateY(${-14 * lift}px) translateZ(${z}px) rotateY(${rot}deg)`
      node.style.zIndex = String(10 - Math.round(ad))
      const tilt = 90 - Math.abs((((rot % 180) + 180) % 180) - 90) // 0 = di fronte, 90 = di taglio
      node.style.setProperty('--lit', (1 - Math.min(tilt / 80, 1) * 0.35).toFixed(3))
      const w = Math.max(0, 130 - ad * 30) * (1 - 0.15 * lift), o = Math.max(0, 0.85 - ad * 0.22) * (1 - 0.3 * lift)
      sh.style.cssText = `left:calc(50% + ${x * 0.92 - w / 2}px);top:${this.baseline + 30 - ad * 9}px;width:${w}px;opacity:${o}`
    })
  }

  private go(target: number, velocity = 0) {
    this.anim?.stop()
    if (!this.ring) target = Math.max(0, Math.min(this.items.length - 1, target))
    this.anim = animate(this.p, target, { ...SPRING, velocity, onUpdate: v => { this.p = v; this.render() } })
  }

  toggleSelected() {
    const it = this.items[this.center]
    const on = !this.selected.has(it.id)
    on ? this.selected.add(it.id) : this.selected.delete(it.id)
    animate(this.lift.get(it.id)!, on ? 1 : 0, { ...SPRING, onUpdate: v => { this.lift.set(it.id, v); this.render() } })
    return on
  }

  private toggleFlip() {
    const it = this.items[this.center]
    if (this.flipId !== it.id) { this.flipId = it.id; this.flip = 0 }
    // rimbalzo: molla poco smorzata
    animate(this.flip, this.flip >= 90 ? 0 : 180, { type: 'spring', stiffness: 180, damping: 14, onUpdate: v => { this.flip = v; this.render() } })
  }

  private bindGestures() {
    const h = this.host
    let x0 = 0, p0 = 0, moved = false, samples: [number, number][] = [], down = false
    h.onpointerdown = e => {
      if ((e.target as HTMLElement).closest('.ui')) return
      down = true; moved = false; x0 = e.clientX; p0 = this.p; samples = [[e.timeStamp, e.clientX]]
      this.anim?.stop()
      h.setPointerCapture(e.pointerId)
    }
    h.onpointermove = e => {
      if (!down) return
      const dx = e.clientX - x0
      if (Math.abs(dx) > 6) moved = true
      if (!moved) return
      let p = p0 - dx / SPACING
      if (!this.ring) { const max = this.items.length - 1; if (p < 0) p /= 3; else if (p > max) p = max + (p - max) / 3 } // elastico ai bordi
      this.p = p; this.render()
      samples.push([e.timeStamp, e.clientX]); if (samples.length > 5) samples.shift()
    }
    h.onpointerup = h.onpointercancel = e => {
      if (!down) return
      down = false
      if (!moved) {
        const node = document.elementsFromPoint(e.clientX, e.clientY).map(el => el.closest('.item')).find(Boolean)
        const i = node ? this.nodes.indexOf(node as HTMLElement) : -1
        if (i < 0) return
        if (i === this.center) return this.toggleFlip()
        return this.go(this.p + this.dist(i))
      }
      const [t0, xa] = samples[0], [t1, xb] = samples[samples.length - 1]
      const v = t1 > t0 ? -((xb - xa) / (t1 - t0)) * 1000 / SPACING : 0 // posizioni al secondo
      this.go(Math.round(this.p + v * 0.22), v)
    }
  }
}
