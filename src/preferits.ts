/** Curses desades. Viuen al navegador: no cal compte per fer-ne servir. */
const CLAU = 'preferits'
const llegeix = () => {
  try {
    const l: unknown = JSON.parse(localStorage.getItem(CLAU) ?? '[]')
    return new Set(Array.isArray(l) ? l.filter((x): x is string => typeof x === 'string') : [])
  } catch {
    return new Set<string>()
  }
}
let ids = llegeix()
const oients = new Set<() => void>()

export const preferits = (): ReadonlySet<string> => ids
export const enCanviar = (f: () => void) => oients.add(f)

export function posaPreferits(nous: Iterable<string>) {
  ids = new Set(nous)
  try {
    localStorage.setItem(CLAU, JSON.stringify([...ids]))
  } catch {
    // Navegació privada sense espai: val fins que es tanqui la pestanya.
  }
  oients.forEach((f) => f())
}

/** Desa o treu una cursa i diu si ha quedat desada. */
export function alterna(id: string) {
  const nous = new Set(ids)
  if (!nous.delete(id)) nous.add(id)
  posaPreferits(nous)
  return nous.has(id)
}

addEventListener('storage', (e) => {
  if (e.key !== CLAU && e.key !== null) return
  ids = llegeix()
  oients.forEach((f) => f())
})
