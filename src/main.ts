import './style.css'
import { AuthError, SCHEMA_VERSION, clearToken, getToken, imageUrl, itemPath, loadCatalog, setToken, type Catalog } from './data'

const app = document.getElementById('app')!
const esc = (s: string) => s.replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`)

function tokenScreen(error?: string) {
  app.innerHTML = `
    <main class="token">
      <h1 class="ww">WW</h1>
      <p>Incolla il token di sola lettura del repository <b>wardrobe-data</b>. Resta solo su questo telefono.</p>
      <form>
        <input name="t" type="password" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="github_pat_…" required>
        <button>Entra</button>
      </form>
      ${error ? `<p class="err">${esc(error)}</p>` : ''}
    </main>`
  app.querySelector('form')!.addEventListener('submit', e => {
    e.preventDefault()
    const t = (new FormData(e.target as HTMLFormElement).get('t') as string).trim()
    setToken(t)
    start()
  })
}

async function start() {
  const token = getToken()
  if (!token) return tokenScreen()
  app.innerHTML = `<main class="home"><h1 class="ww" title="Ricarica">WW</h1><p class="msg">Carico il catalogo…</p></main>`
  try {
    render(await loadCatalog(token), token)
  } catch (e) {
    if (e instanceof AuthError) { clearToken(); return tokenScreen('Token non valido o senza accesso al repository.') }
    app.querySelector('.msg')!.textContent = `Errore: ${(e as Error).message}. Tocca WW per riprovare.`
    app.querySelector('.ww')!.addEventListener('click', start)
  }
}

// Fase 0: elenco per categoria, solo per verificare la catena dati sul telefono.
function render(c: Catalog, token: string) {
  const warn = c.schemaVersion > SCHEMA_VERSION
    ? `<p class="err">Il catalogo usa lo schema v${c.schemaVersion}, il sito conosce la v${SCHEMA_VERSION}: aggiorna il sito.</p>` : ''
  const groups = c.categories.map(cat => {
    const items = c.items.filter(i => i.category === cat).sort((a, b) => a.id - b.id)
    return `<section><h2>${esc(cat)} <span>${items.length}</span></h2><div class="grid">${items.map(i => `
      <figure data-id="${i.id}"><img alt=""><figcaption>${esc(c.brands[i.brand]?.name ?? i.brand)}${i.size ? ` · ${esc(i.size)}` : ''}</figcaption></figure>`).join('')}
    </div></section>`
  }).join('')
  app.innerHTML = `<main class="home"><h1 class="ww" title="Ricarica">WW</h1>${warn}
    ${c.items.length ? groups : '<p class="msg">Catalogo collegato. Nessun capo ancora.</p>'}</main>`
  app.querySelector('.ww')!.addEventListener('click', start)
  for (const it of c.items) {
    const img = app.querySelector<HTMLImageElement>(`figure[data-id="${it.id}"] img`)
    imageUrl(itemPath(it, 'thumb'), it.rev ?? 1, token).then(u => { if (img) img.src = u }).catch(() => {})
  }
}

start()
