import { curses, normalitza, tram, TRAMS, type Cursa } from './dades'

export interface Filtres {
  q: string
  trams: Set<number>
  mesos: Set<number>
  /** Nom d'una zona o d'una comarca; buit vol dir tot Catalunya. */
  zona: string
  nomesData: boolean
}

export const zones = new Map<string, string[]>()
for (const c of curses) {
  const l = zones.get(c.zona) ?? []
  if (!l.includes(c.comarca)) l.push(c.comarca)
  zones.set(c.zona, l)
}
for (const l of zones.values()) l.sort((a, b) => a.localeCompare(b, 'ca'))

const zonesValides = new Set([...zones.keys(), ...[...zones.values()].flat()].flatMap((z) => [`z:${z}`, `c:${z}`]))

export function llegeixURL(): Filtres {
  const p = new URLSearchParams(location.search)
  const llista = (k: string) => (p.get(k) ?? '').split(',').filter(Boolean)
  const zona = p.get('zona') ?? ''
  return {
    q: p.get('q') ?? '',
    trams: new Set(llista('dist').map((id) => TRAMS.findIndex((t) => t.id === id)).filter((i) => i >= 0)),
    mesos: new Set(llista('mes').map(Number).filter((m) => m >= 1 && m <= 12)),
    zona: zonesValides.has(zona) ? zona : '',
    nomesData: p.get('data') === '1',
  }
}

export function escriuURL(f: Filtres) {
  const p = new URLSearchParams()
  if (f.q.trim()) p.set('q', f.q.trim())
  if (f.trams.size) p.set('dist', [...f.trams].sort().map((i) => TRAMS[i].id).join(','))
  if (f.mesos.size) p.set('mes', [...f.mesos].sort((a, b) => a - b).join(','))
  if (f.zona) p.set('zona', f.zona)
  if (f.nomesData) p.set('data', '1')
  const s = p.toString()
  history.replaceState(null, '', s ? `?${s}` : location.pathname)
}

const text = new Map(curses.map((c) => [c.id, normalitza(`${c.nom} ${c.lloc} ${c.municipi} ${c.comarca}`)]))

/** `senseMes` serveix per comptar quantes curses hi ha a cada mes amb la resta de filtres. */
export function filtra(f: Filtres, senseMes = false): Cursa[] {
  const mots = normalitza(f.q).split(/\s+/).filter(Boolean)
  const [tipus, zona] = [f.zona.slice(0, 1), f.zona.slice(2)]
  return curses.filter(
    (c) =>
      (senseMes || !f.mesos.size || f.mesos.has(c.mes)) &&
      (!f.nomesData || c.data) &&
      (!zona || (tipus === 'z' ? c.zona : c.comarca) === zona) &&
      (!f.trams.size || c.distancies.some((d) => f.trams.has(tram(d.km)))) &&
      mots.every((m) => text.get(c.id)!.includes(m)),
  )
}

/** Tram més llarg de la cursa, comptant només les distàncies triades al filtre. */
export function tramPrincipal(c: Cursa, trams: Set<number>) {
  const t = c.distancies.map((d) => tram(d.km)).filter((i) => !trams.size || trams.has(i))
  return t.length ? Math.max(...t) : -1
}
