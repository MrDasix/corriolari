import { preferits } from './preferits'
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
  const { hostname } = new URL(url)
  if (/instagram/.test(hostname)) return 'Instagram de la cursa'
  if (/facebook/.test(hostname)) return 'Facebook de la cursa'
  const any = /(curses|inscripcions)\.cat$|avaibook|sportmaniacs|rockthesport/.test(hostname) && url.match(/20(1\d|2[0-6])/)
  return any ? `Pàgina de l'edició ${any[0]}` : 'Web i informació'
}

/** Posa el cor ple o buit segons si la cursa està desada. */
export function pintaCor(b: HTMLElement) {
  b.setAttribute('aria-pressed', String(preferits().has(b.dataset.cursa!)))
}

function cor(c: Cursa) {
  const b = el('button', 'cor')
  b.type = 'button'
  b.dataset.cursa = c.id
  b.title = 'Desa-la a les meves'
  b.setAttribute('aria-label', `Desa ${c.nom} a les meves`)
  b.append(document.querySelector('.cor-dibuix')!.cloneNode(true))
  pintaCor(b)
  return b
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

  const d = el('details', `cursa${passada(c) ? ' passada' : ''}`, resum)
  d.id = c.id
  return el('div', 'fila', d, cor(c))
}

/** Escriu el detall d'una cursa el primer cop que s'obre: fer-los tots d'entrada alenteix l'arrencada. */
export function omple(fila: HTMLElement, c: Cursa) {
  if (fila.querySelector('.mes-info')) return
  const mes = el('div', 'mes-info')
  if (c.data) mes.append(el('p', '', `${c.dataFi ? 'Del' : DIES_LLARGS[aDate(c.data).getDay()]} ${dataLlarga(c.data, c.dataFi).replace('–', c.dataFi ? ' al ' : '–')} de 2027. Font de la data: ${c.font === 'Web oficial' ? 'web de la cursa' : c.font}.`))
  else if (c.edicio2026) mes.append(el('p', '', `Encara no té data per al 2027. L'edició de 2026 estava prevista per al ${dataLlarga(c.edicio2026)}.`))
  else mes.append(el('p', '', `Encara no té data per al 2027. Se sol fer pel ${MESOS[c.mes - 1]}.`))
  const accions = el('div', 'accions')
  if (c.inscripcio && !passada(c)) accions.append(enllac(c.inscripcio, 'Inscripció', 'boto ple'))
  else if (!passada(c)) {
    const a = el('button', 'boto avisam', "Avisa'm quan s'obri")
    a.type = 'button'
    accions.append(a)
  }
  if (c.web) accions.append(enllac(c.web, nomWeb(c.web), 'boto'))
  else accions.append(enllac(`https://duckduckgo.com/?q=${encodeURIComponent(`"${c.nom}" ${c.lloc} cursa`)}`, 'Busca-la a internet', 'boto'))
  const ambTrack = teTrack(c)
  const b = el('button', 'boto obre3d', ambTrack ? 'Recorregut en 3D' : 'Relleu en 3D')
  b.type = 'button'
  accions.append(b)
  if (c.data && !passada(c)) {
    const a = el('button', 'boto agenda', 'Afegeix al calendari')
    a.type = 'button'
    accions.append(a)
  }
  mes.append(accions)
  const rutes = c.distancies.filter((d) => d.wikiloc)
  if (rutes.length) {
    const p = el('p', 'nota', 'Recorregut a Wikiloc: ')
    rutes.forEach((d, i) => p.append(i ? ', ' : '', enllac(d.wikiloc!, `${num(d.km)} km`, '')))
    p.append('. Pot ser el d’una edició anterior.')
    mes.append(p)
  }
  if (c.data || c.fitxa) {
    const a = el('a', '', 'Pàgina de la cursa')
    a.href = `/cursa/${c.id}/`
    mes.append(el('p', 'nota', a))
  }
  if (!c.inscripcio && !passada(c)) mes.append(el('p', 'nota', c.data ? 'Encara no hem trobat la inscripció del 2027 oberta. Mira-ho al web de la cursa.' : 'La inscripció del 2027 encara no està publicada.'))
  fila.append(mes)
}

/** Files de les curses sense data: no es creen fins que s'obre el seu grup. */
const pendents = new WeakMap<Element, () => void>()
export function ompleGrup(grup: Element) {
  pendents.get(grup)?.()
  pendents.delete(grup)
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
      const d = el('details', 'sense-data', el('summary', '', n))
      pendents.set(d, () => d.append(el('div', '', ...sense.map((c) => fila(c, trams)))))
      if (obreSenseData || !ambData.length) {
        ompleGrup(d)
        d.open = true
      }
      cos.append(d)
    }
    const s = el('section', 'mes', el('h2', '', MESOS[m - 1][0].toUpperCase() + MESOS[m - 1].slice(1), el('span', '', `${cs.length} ${cs.length === 1 ? 'cursa' : 'curses'}`)), cos)
    s.id = `mes-${m}`
    frag.append(s)
  }
  return frag
}
