import { aDate, dataLlarga, DIES, MESOS, num, teTrack, tram, TRAMS, type Cursa } from './dades'

type Fill = Node | string | null | undefined | false

function el<K extends keyof HTMLElementTagNameMap>(tag: K, classe = '', ...fills: Fill[]) {
  const e = document.createElement(tag)
  if (classe) e.className = classe
  e.append(...fills.filter((f): f is Node | string => !!f))
  return e
}

const DIES_LLARGS = ['Diumenge', 'Dilluns', 'Dimarts', 'Dimecres', 'Dijous', 'Divendres', 'Dissabte']
const avui = new Date().toLocaleDateString('sv-SE')
export const passada = (c: Cursa) => !!c.data && (c.dataFi ?? c.data) < avui

function enllac(url: string, text: string, classe: string) {
  const a = el('a', classe, text)
  a.href = url
  a.target = '_blank'
  a.rel = 'noopener'
  return a
}

/** Diu on porta l'enllaç quan no és el web propi de la cursa. */
function nomWeb(url: string) {
  const { hostname, pathname } = new URL(url)
  if (/instagram/.test(hostname)) return 'Instagram de la cursa'
  if (/facebook/.test(hostname)) return 'Facebook de la cursa'
  if (/trailruntemple/.test(hostname)) return 'Fitxa a TrailRunTemple'
  if (/reko-app/.test(hostname)) return 'Llista de Reko'
  if (/rockrunners/.test(hostname)) return 'Llista de Rock Runners'
  if (/curses\.cat$/.test(hostname) && pathname.startsWith('/calendari')) return 'Calendari de Curses.cat'
  const any = /(curses|inscripcions)\.cat$|avaibook|sportmaniacs|rockthesport/.test(hostname) && url.match(/20(1\d|2[0-6])/)
  return any ? `Pàgina de l'edició ${any[0]}` : 'Web i informació'
}

export function fila(c: Cursa, trams: Set<number>) {
  const dist = el('span', 'dist')
  for (const d of c.distancies) {
    const t = tram(d.km)
    const s = el('span', trams.size && !trams.has(t) ? 'd fluix' : 'd', el('i', `marca ${TRAMS[t].color}`), `${num(d.km)} km`)
    if (d.desnivell) s.append(el('small', '', `+${num(d.desnivell)} m`))
    dist.append(s)
  }
  const quan = c.dataFi ? `${dataLlarga(c.data!, c.dataFi)} · ` : ''
  const resum = el('summary', '', el('span', 'nom', c.nom, teTrack(c) && el('span', 'te3d', '3D')), el('span', 'lloc', `${quan}${c.lloc}, ${c.comarca}`), c.distancies.length ? dist : el('span', 'dist fluix', 'Distàncies per publicar'))

  const mes = el('div', 'mes-info')
  if (c.data) mes.append(el('p', '', `${c.dataFi ? 'Del' : DIES_LLARGS[aDate(c.data).getDay()]} ${dataLlarga(c.data, c.dataFi).replace('–', c.dataFi ? ' al ' : '–')} de 2027. Font de la data: ${c.font === 'Web oficial' ? 'web de la cursa' : c.font}.`))
  else if (c.edicio2026) mes.append(el('p', '', `Encara no té data per al 2027. L'edició de 2026 estava prevista per al ${dataLlarga(c.edicio2026)}.`))
  else mes.append(el('p', '', `Encara no té data per al 2027. Se sol fer pel ${MESOS[c.mes - 1]}.`))
  const accions = el('div', 'accions')
  if (c.inscripcio && !passada(c)) accions.append(enllac(c.inscripcio, 'Inscripció', 'boto ple'))
  if (c.web) accions.append(enllac(c.web, nomWeb(c.web), 'boto'))
  else accions.append(enllac(`https://duckduckgo.com/?q=${encodeURIComponent(`"${c.nom}" ${c.lloc} cursa`)}`, 'Busca-la a internet', 'boto'))
  const ambTrack = teTrack(c)
  const b = el('button', 'boto obre3d', ambTrack ? 'Recorregut en 3D' : 'Relleu en 3D')
  b.type = 'button'
  accions.append(b)
  mes.append(accions)
  if (!c.inscripcio && !passada(c)) mes.append(el('p', 'nota', c.data ? 'No hem trobat cap pàgina d’inscripció per al 2027. Mira-ho amb l’organització.' : 'La inscripció del 2027 encara no està publicada.'))
  const d = el('details', `cursa${passada(c) ? ' passada' : ''}`, resum, mes)
  d.id = c.id
  return d
}

function graella(mes: number, curses: Cursa[]) {
  const perDia = new Map<number, number>()
  for (const c of curses) {
    if (!c.data) continue
    const fi = aDate(c.dataFi ?? c.data)
    for (const d = aDate(c.data); d <= fi; d.setDate(d.getDate() + 1)) if (d.getMonth() === mes - 1) perDia.set(d.getDate(), (perDia.get(d.getDate()) ?? 0) + 1)
  }
  const g = el('div', 'graella')
  for (const d of ['dl', 'dt', 'dc', 'dj', 'dv', 'ds', 'dg']) g.append(el('span', 'cap-dia', d))
  const primer = (new Date(2027, mes - 1, 1).getDay() + 6) % 7
  const dies = new Date(2027, mes, 0).getDate()
  for (let d = 1; d <= dies; d++) {
    const n = perDia.get(d) ?? 0
    const x = n ? el('button', `dia n${Math.min(3, Math.ceil(n / 4))}`, String(d)) : el('span', 'dia', String(d))
    if (d === 1) x.style.gridColumnStart = String(primer + 1)
    if (x instanceof HTMLButtonElement) {
      x.type = 'button'
      x.dataset.dia = `2027-${String(mes).padStart(2, '0')}-${String(d).padStart(2, '0')}`
      x.setAttribute('aria-label', `${d} ${MESOS[mes - 1]}, ${n} ${n === 1 ? 'cursa' : 'curses'}`)
    }
    g.append(x)
  }
  return g
}

export function llista(curses: Cursa[], trams: Set<number>, obreSenseData: boolean) {
  const frag = document.createDocumentFragment()
  for (let m = 1; m <= 12; m++) {
    const cs = curses.filter((c) => c.mes === m)
    if (!cs.length) continue
    const ambData = cs.filter((c) => c.data)
    const sense = cs.filter((c) => !c.data)
    const cos = el('div', 'dies')
    const perDia = new Map<string, Cursa[]>()
    for (const c of ambData) perDia.set(c.data!, [...(perDia.get(c.data!) ?? []), c])
    for (const [dia, l] of perDia) {
      const d = aDate(dia)
      const bloc = el('section', 'dia-bloc', el('h3', '', el('b', '', String(d.getDate())), DIES[d.getDay()]), el('div', '', ...l.map((c) => fila(c, trams))))
      bloc.dataset.dia = dia
      cos.append(bloc)
    }
    if (sense.length) {
      const n = `${sense.length} ${sense.length === 1 ? 'cursa' : 'curses'} sense data`
      const d = el('details', 'sense-data', el('summary', '', n), el('div', '', ...sense.map((c) => fila(c, trams))))
      d.open = obreSenseData || !ambData.length
      cos.append(d)
    }
    const s = el('section', 'mes', el('div', 'mes-cap', el('h2', '', MESOS[m - 1]), ambData.length > 0 && graella(m, ambData)), cos)
    s.id = `mes-${m}`
    frag.append(s)
  }
  return frag
}
