import json from './data/curses.json'

export interface Distancia {
  km: number
  desnivell?: number
  /** Nom del fitxer de `public/tracks/`, sense extensió. */
  track?: string
  /** D'on surt el track. */
  trackWeb?: string
  /** Ruta de Wikiloc que enllaça el web de la cursa, si no en tenim el track. */
  wikiloc?: string
}

export interface Cursa {
  id: string
  nom: string
  lloc: string
  municipi: string
  comarca: string
  zona: string
  lon: number
  lat: number
  /** Mes de la cursa, 1–12. Si no hi ha `data`, és el mes de l'última edició. */
  mes: number
  /** Data de 2027 publicada (AAAA-MM-DD). Si falta, la cursa encara no en té. */
  data?: string
  dataFi?: string
  edicio2026?: string
  distancies: Distancia[]
  web?: string
  /** Pàgina d'inscripció de l'edició de 2027. */
  inscripcio?: string
  font: string
  /** Té pàgina pròpia encara que no tingui data (vegeu scripts/pagines.mjs). */
  fitxa?: boolean
}

export const curses = json as Cursa[]

/** Trams de distància, amb els colors de les marques de sender: SL verd, PR groc, GR vermell. */
export const TRAMS = [
  { id: 'curta', nom: 'Fins a 10 km', max: 10, color: 'verd' },
  { id: 'mitjana', nom: '10–21 km', max: 21.5, color: 'groc' },
  { id: 'llarga', nom: '21–42 km', max: 42.5, color: 'vermell' },
  { id: 'ultra', nom: 'Més de 42 km', max: Infinity, color: 'negre' },
] as const

export const teTrack = (c: Cursa) => c.distancies.some((d) => d.track)

export const tram = (km: number) => TRAMS.findIndex((t) => km <= t.max)

export const MESOS = ['gener', 'febrer', 'març', 'abril', 'maig', 'juny', 'juliol', 'agost', 'setembre', 'octubre', 'novembre', 'desembre']
export const DIES = ['dg', 'dl', 'dt', 'dc', 'dj', 'dv', 'ds']

export const aDate = (iso: string) => new Date(`${iso}T12:00:00`)

const de = (mes: string) => (/^[aeiou]/.test(mes) ? `d'${mes}` : `de ${mes}`)

export function dataLlarga(iso: string, fi?: string) {
  const a = aDate(iso)
  if (!fi) return `${a.getDate()} ${de(MESOS[a.getMonth()])}`
  const b = aDate(fi)
  return a.getMonth() === b.getMonth()
    ? `${a.getDate()}–${b.getDate()} ${de(MESOS[a.getMonth()])}`
    : `${a.getDate()} ${de(MESOS[a.getMonth()])} – ${b.getDate()} ${de(MESOS[b.getMonth()])}`
}

// Un sol formatador: `toLocaleString` en crea un de nou cada vegada i es nota al mòbil.
const format = new Intl.NumberFormat('ca-ES', { maximumFractionDigits: 1 })
export const num = (n: number) => format.format(n)

export const normalitza = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[’·]/g, "'")
    .toLowerCase()
