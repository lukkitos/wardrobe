import './style.css'
import { AuthError, SCHEMA_VERSION, clearToken, getToken, imageUrl, itemPath, loadCatalog, setToken, type Catalog, type Item } from './data'
import { Rack } from './rack'
import { wordmark } from './wordmark'

const app = document.getElementById('app')!
const esc = (s: string) => s.replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`)
const LABELS: Record<string, string> = { cappelli: 'Cappelli', maglie: 'Maglie', felpe: 'Felpe', pantaloni: 'Pantaloni', scarpe: 'Scarpe' }

const ICON_FILTER = '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"><path d="M4 7h10M18 7h2M4 17h4M12 17h8"/><circle cx="16" cy="7" r="2"/><circle cx="10" cy="17" r="2"/></svg>'
const ICON_CHECK = '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>'
const ICON_NEXT = '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12h14M13 6l6 6-6 6"/></svg>'

function tokenScreen(error?: string) {
  app.innerHTML = `
    <main class="token">
      ${wordmark}
      <p>Incolla il token di sola lettura del repository <b>wardrobe-data</b>. Resta solo su questo telefono.</p>
      <form>
        <input name="t" type="password" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="github_pat_…" required>
        <button>Entra</button>
      </form>
      ${error ? `<p class="err">${esc(error)}</p>` : ''}
    </main>`
  app.querySelector('form')!.addEventListener('submit', e => {
    e.preventDefault()
    setToken((new FormData(e.target as HTMLFormElement).get('t') as string).trim())
    start()
  })
}

// Stato della sessione: non salvato (gli outfit non si salvano), sopravvive solo alla ricarica del catalogo.
const selected = new Set<number>()
const positions: Record<string, number> = {}
let current = ''

async function start() {
  const token = getToken()
  if (!token) return tokenScreen()
  if (!app.querySelector('.room')) app.innerHTML = `<main class="room"><div class="top ui">${wordmark}</div><p class="msg">Carico il catalogo…</p></main>`
  try {
    page1(await loadCatalog(token), token)
  } catch (e) {
    if (e instanceof AuthError) { clearToken(); return tokenScreen('Token non valido o senza accesso al repository.') }
    app.innerHTML = `<main class="room"><div class="top ui">${wordmark}</div><p class="msg">Errore: ${esc((e as Error).message)}. Tocca WW per riprovare.</p></main>`
    app.querySelector('.ww')!.addEventListener('click', start)
  }
}

function page1(c: Catalog, token: string) {
  const cats = c.categories
  if (!cats.includes(current)) current = cats.find(k => c.items.some(i => i.category === k)) ?? cats[0]
  const ids = new Set(c.items.map(i => i.id))
  for (const id of selected) if (!ids.has(id)) selected.delete(id)

  app.innerHTML = `
    <main class="room">
      <div class="backdrop"></div>
      <div class="rack"></div>
      <div class="vignette"></div>
      <div class="top ui">${wordmark}
        ${c.schemaVersion > SCHEMA_VERSION ? `<p class="err">Catalogo con schema v${c.schemaVersion}: aggiorna il sito.</p>` : ''}
        <nav class="tabs">${cats.map(k => `<button data-cat="${esc(k)}">${esc(LABELS[k] ?? k)}</button>`).join('')}</nav>
      </div>
      <div class="label ui"><div class="logo"></div><div class="pos"></div></div>
      <div class="bar ui">
        <button class="filter" aria-label="Filtri" disabled>${ICON_FILTER}</button>
        <button class="select" aria-label="Seleziona">${ICON_CHECK}</button>
        <button class="next" aria-label="Componi outfit"><span class="badge"></span>${ICON_NEXT}</button>
      </div>
    </main>`

  const room = app.querySelector<HTMLElement>('.room')!
  const nav = room.querySelector<HTMLElement>('.tabs')!
  const logo = room.querySelector<HTMLElement>('.logo')!
  const pos = room.querySelector<HTMLElement>('.pos')!
  const selBtn = room.querySelector<HTMLButtonElement>('.select')!
  const badge = room.querySelector<HTMLElement>('.badge')!
  room.querySelector('.ww')!.addEventListener('click', start)

  const updateBadge = () => { badge.textContent = selected.size ? String(selected.size) : '' }
  let rack: Rack | undefined

  const showRack = (cat: string) => {
    current = cat
    // tab a rotella: attiva piena al centro, le vicine più piccole, le esterne quasi svanite
    const btns = [...nav.querySelectorAll<HTMLElement>('button')]
    const ai = cats.indexOf(cat)
    btns.forEach((b, i) => b.dataset.d = String(Math.min(Math.abs(i - ai), 2)))
    requestAnimationFrame(() => {
      const on = btns[ai]
      nav.style.transform = `translateX(${nav.parentElement!.clientWidth / 2 - on.offsetLeft - on.offsetWidth / 2}px)`
    })

    const host = room.querySelector<HTMLElement>('.rack')!
    host.innerHTML = ''
    const items = c.items.filter(i => i.category === cat).sort((a, b) => a.id - b.id)
    if (!items.length) { rack = undefined; logo.innerHTML = ''; pos.textContent = ''; host.innerHTML = '<p class="msg">Nessun capo in questa rack</p>'; selBtn.disabled = true; return }
    selBtn.disabled = false
    const baseline = Math.round(room.clientHeight * 0.55)
    rack = new Rack(host, items, baseline, selected,
      (it, side) => imageUrl(itemPath(it, side), it.rev ?? 1, token),
      (it: Item, i: number) => {
        positions[cat] = i
        pos.textContent = `${i + 1} / ${items.length}`
        selBtn.classList.toggle('on', selected.has(it.id))
        const b = c.brands[it.brand]
        logo.innerHTML = `<span>${esc(b?.name ?? it.brand)}</span>`
        if (b?.logo) imageUrl(b.logo, c.updatedAt ?? '', token).then(u => {
          if (rack?.center === i && current === cat) logo.innerHTML = `<img src="${u}" alt="${esc(b.name)}">`
        }).catch(() => {})
      },
      positions[cat] ?? 0)
  }

  nav.addEventListener('click', e => {
    const b = (e.target as HTMLElement).closest<HTMLElement>('button')
    if (b && b.dataset.cat !== current) showRack(b.dataset.cat!)
  })
  // scorrendo sui nomi si cambia rack
  let sx = 0
  nav.parentElement!.addEventListener('pointerdown', e => { sx = e.clientX })
  nav.parentElement!.addEventListener('pointerup', e => {
    const dx = e.clientX - sx, i = cats.indexOf(current)
    if (Math.abs(dx) < 30) return
    const j = Math.max(0, Math.min(cats.length - 1, i + (dx < 0 ? 1 : -1)))
    if (j !== i) showRack(cats[j])
  })

  selBtn.addEventListener('click', () => {
    if (!rack) return
    selBtn.classList.toggle('on', rack.toggleSelected())
    updateBadge()
  })

  updateBadge()
  showRack(current)
}

start()
