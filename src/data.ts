// Lettura del repo privato wardrobe-data tramite API GitHub (CORS ok, token in header).
export const SCHEMA_VERSION = 1
const API = 'https://api.github.com/repos/lukkitos/wardrobe-data/contents/'
const TOKEN_KEY = 'ww-token'
const IMG_CACHE = 'ww-img-v1'

export type Item = {
  id: number; category: string; brand: string; size?: string
  colorPrimary: string; colorsSecondary?: string[]
  widthMm: number; heightMm: number; rev?: number; createdAt?: string
}
export type Catalog = {
  schemaVersion: number; updatedAt?: string | null; categories: string[]
  colors: { id: string; hex: string }[]
  brands: Record<string, { name: string; logo?: string }>
  items: Item[]
}

export class AuthError extends Error {}

export const getToken = () => { try { return localStorage.getItem(TOKEN_KEY) } catch { return null } }
export const setToken = (t: string) => localStorage.setItem(TOKEN_KEY, t)
export const clearToken = () => { try { localStorage.removeItem(TOKEN_KEY) } catch {} }

async function get(path: string, token: string): Promise<Response> {
  const r = await fetch(API + path, {
    headers: { Authorization: `Bearer ${token}`, Accept: 'application/vnd.github.raw+json' },
    cache: 'no-store',
  })
  if (r.status === 401 || r.status === 403 || r.status === 404) throw new AuthError(`GitHub ${r.status}`)
  if (!r.ok) throw new Error(`GitHub ${r.status}`)
  return r
}

export async function loadCatalog(token: string): Promise<Catalog> {
  const c = (await (await get('catalog.json', token)).json()) as Catalog
  if (typeof c.schemaVersion !== 'number' || !Array.isArray(c.items)) throw new Error('catalog.json non valido')
  return c
}

// Le immagini cambiano solo quando cambia rev: cache permanente per chiave path+rev.
export async function imageUrl(path: string, rev: number | string, token: string): Promise<string> {
  const key = new URL(`https://ww.local/${path}?v=${encodeURIComponent(rev)}`).href
  let cache: Cache | undefined
  try { cache = await caches.open(IMG_CACHE) } catch {}
  let res = await cache?.match(key)
  if (!res) {
    res = await get(path, token)
    await cache?.put(key, res.clone()).catch(() => {})
  }
  return URL.createObjectURL(await res.blob())
}

export const itemPath = (it: Item, file: 'front' | 'back' | 'thumb') => `items/${it.id}/${file}.webp`
