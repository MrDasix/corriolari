import '@fontsource-variable/hanken-grotesk/wght.css'
import './style.css'
import { afegeixAlCalendari } from './agenda'
import { llista, omple, ompleGrup, passada, pintaCor } from './calendari'
import { curses, MESOS, TRAMS, type Cursa } from './dades'
import { escriuURL, filtra, llegeixURL, zones } from './filtres'
import { Mapa } from './mapa'
import { alterna, enCanviar, preferits } from './preferits'

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T
const form = $<HTMLFormElement>('filtres')
const cerca = form.elements.namedItem('q') as HTMLInputElement
const zona = $<HTMLSelectElement>('zona')
const nomes = form.elements.namedItem('data') as HTMLInputElement
const nomes3D = form.elements.namedItem('tresd') as HTMLInputElement
const meves = form.elements.namedItem('meves') as HTMLInputElement
const contenidor = $('llista')
const perId = new Map(curses.map((c) => [c.id, c]))

const entrada = new URLSearchParams(location.search)
let f = llegeixURL()
let mostraPassades = false

// --- Controls ---
TRAMS.forEach((t, i) => {
  const l = document.createElement('label')
  l.innerHTML = `<input type="checkbox" value="${i}" /><i class="marca ${t.color}" aria-hidden="true"></i>${t.nom}`
  $('distancies').append(l)
})
for (const [z, cs] of [...zones].sort(([a], [b]) => a.localeCompare(b, 'ca'))) {
  const g = document.createElement('optgroup')
  g.label = z
  g.append(new Option(`${z}: tot`, `z:${z}`), ...cs.map((c) => new Option(c, `c:${c}`)))
  zona.append(g)
}
const mesos = MESOS.map((nom, i) => {
  const b = document.createElement('button')
  b.type = 'button'
  b.textContent = nom.slice(0, 3)
  b.addEventListener('click', () => {
    if (!f.mesos.delete(i + 1)) f.mesos.add(i + 1)
    pinta()
  })
  $('mesos').append(b)
  return b
})

// --- Mapa ---
const ample = matchMedia('(min-width: 901px)')
const marge = () => (ample.matches ? { dalt: 84, dreta: $('full').offsetWidth + 34, baix: 84, esquerra: 34 } : { dalt: 62, dreta: 14, baix: 86, esquerra: 14 })
const mapa = new Mapa($('mapa'), marge, {
  comarca: (nom) => {
    const v = `c:${nom}`
    if (![...zona.options].some((o) => o.value === v)) return
    f.zona = f.zona === v ? '' : v
    f.area = []
    pinta()
  },
  cursa: (c) => obre(c),
  area: (area) => {
    f = { ...f, area, zona: '' }
    pinta()
  },
})

let triada = ''

/** Deixa marcada a la llista una sola cursa: l'última que s'ha triat, al mapa o a la llista. */
function marca(id: string) {
  triada = id
  contenidor.querySelector('.triada')?.classList.remove('triada')
  if (id) document.getElementById(id)?.classList.add('triada')
}

function obre(c: Cursa) {
  if (passada(c) && !mostraPassades) {
    mostraPassades = true
    pinta()
  }
  if (!c.data) document.querySelectorAll(`#mes-${c.mes} .sense-data`).forEach(ompleGrup)
  const d = document.getElementById(c.id) as HTMLDetailsElement | null
  if (!d) return
  // Es tanca l'anterior, perquè no s'acumulin fitxes obertes.
  if (triada && triada !== c.id) document.getElementById(triada)?.removeAttribute('open')
  const grup = d.closest<HTMLDetailsElement>('.sense-data')
  if (grup) grup.open = true
  omple(d, c)
  d.open = true
  marca(c.id)
  mapa.mostra(c)
  d.querySelector('summary')!.focus({ preventScroll: true })
  ensenya(d)
}

/** Porta la cursa sencera a la vista, sempre per sota de la barra dels mesos. Si ja s'hi veu, no mou res. */
function ensenya(d: HTMLElement) {
  const caixa = ample.matches ? calendari : document.scrollingElement!
  // Al mòbil la barra s'enganxa a dalt a mesura que es baixa: compta on quedarà, no on és ara.
  const barra = $('mesos').parentElement!
  const dalt = ample.matches ? calendari.getBoundingClientRect().top : barra.offsetHeight + parseFloat(getComputedStyle(barra).top)
  const baix = innerHeight - (ample.matches ? 0 : 72)
  const r = d.getBoundingClientRect()
  const aire = 14
  if (r.top >= dalt + aire && r.bottom <= baix - aire) return
  const desti = caixa.scrollTop + r.top - dalt - Math.max(aire, (baix - dalt - r.height) / 2)
  const suau = !matchMedia('(prefers-reduced-motion: reduce)').matches
  // Si és lluny, s'hi salta i només s'anima el tros final.
  const lluny = innerHeight * 0.8
  const salt = desti - caixa.scrollTop
  if (Math.abs(salt) > lluny) caixa.scrollTop = desti - Math.sign(salt) * lluny
  caixa.scrollTo({ top: desti, behavior: suau ? 'smooth' : 'instant' })
}

// --- Compte ---
// El codi de Supabase només es baixa si s'ha entrat abans o si algú ho demana.
const teCompte = () => {
  try {
    return !!localStorage.getItem('compte')
  } catch {
    return false
  }
}
const compte = () => import('./compte')
const diuCompte = () => ($('entra').textContent = teCompte() ? 'Compte' : 'Entra')
diuCompte()
document.addEventListener('compte', diuCompte)
document.addEventListener('click', async (e) => {
  const b = (e.target as HTMLElement).closest<HTMLButtonElement>('.obre-compte, .avisam')
  if (!b) return
  b.disabled = true
  const avisam = b.classList.contains('avisam')
  const id = b.closest('details')?.id
  if (avisam && id && !preferits().has(id)) alterna(id)
  await compte().then((m) => (avisam ? m.obreAvisos() : m.obreCompte())).catch(() => alert('No s’ha pogut obrir el compte. Mira la connexió i torna-ho a provar.'))
  b.disabled = false
})

// --- Estat → pantalla ---
function pinta() {
  const filtre = location.search
  escriuURL(f)
  if (cerca.value !== f.q) cerca.value = f.q
  zona.value = f.zona
  nomes.checked = f.nomesData
  nomes3D.checked = f.nomes3D
  meves.checked = f.meves
  $('distancies').querySelectorAll<HTMLInputElement>('input').forEach((x) => (x.checked = f.trams.has(Number(x.value))))
  const actius = !!(f.q || f.trams.size || f.mesos.size || f.zona || f.nomesData || f.nomes3D || f.meves || f.area.length)
  $('neteja').hidden = !actius

  const compte = Array<number>(13).fill(0)
  for (const c of filtra(f, true)) compte[c.mes]++
  mesos.forEach((b, i) => {
    const n = compte[i + 1]
    b.classList.toggle('cap-cursa', !n)
    b.setAttribute('aria-pressed', String(f.mesos.has(i + 1)))
    b.setAttribute('aria-label', `${MESOS[i]}, ${n} ${n === 1 ? 'cursa' : 'curses'}`)
    b.title = `${n} ${n === 1 ? 'cursa' : 'curses'}`
  })

  const res = filtra(f)
  const fetes = res.filter(passada).length
  const visibles = mostraPassades ? res : res.filter((c) => !passada(c))
  const ambData = visibles.filter((c) => c.data).length
  const r = $('recompte')
  if (f.meves && !preferits().size) r.textContent = 'Encara no n’has desat cap. Toca el cor d’una cursa i la trobaràs aquí.'
  else if (!visibles.length) r.textContent = fetes ? 'Totes les curses d’aquesta cerca ja s’han fet.' : 'Cap cursa amb aquests filtres. Prova de treure’n algun.'
  else r.textContent = `${visibles.length} ${visibles.length === 1 ? 'cursa' : 'curses'}, ${ambData} amb data publicada`
  if (fetes) {
    const b = document.createElement('button')
    b.type = 'button'
    b.textContent = mostraPassades ? 'Amaga les ja fetes' : `Mostra les ${fetes} ja fetes`
    b.addEventListener('click', () => {
      mostraPassades = !mostraPassades
      pinta()
    })
    r.append(' ', b)
  }
  if (f.meves && !teCompte()) {
    const b = document.createElement('button')
    b.type = 'button'
    b.className = 'obre-compte'
    b.textContent = 'Entra per tenir-les a tots els dispositius'
    r.append(' ', b)
  }
  contenidor.replaceChildren(llista(visibles, f.trams, !!f.q || visibles.length <= 25))
  if (triada) marca(visibles.some((c) => c.id === triada) ? triada : '')
  if (filtre !== location.search) calendari.scrollTop = 0
  requestAnimationFrame(segueix)
  mapa.pinta(visibles, f.trams, f.zona.startsWith('c:') ? f.zona.slice(2) : '', f.area)
}

form.addEventListener('submit', (e) => e.preventDefault())
const llegeixFormulari = () => {
  f = {
    ...f,
    q: cerca.value,
    zona: zona.value,
    area: zona.value ? [] : f.area,
    nomesData: nomes.checked,
    nomes3D: nomes3D.checked,
    meves: meves.checked,
    trams: new Set([...$('distancies').querySelectorAll<HTMLInputElement>('input:checked')].map((x) => Number(x.value))),
  }
  pinta()
}
form.addEventListener('input', llegeixFormulari)
$('distancies').addEventListener('input', llegeixFormulari)
form.addEventListener('reset', (e) => {
  e.preventDefault()
  f = { q: '', trams: new Set(), mesos: new Set(), zona: '', nomesData: false, nomes3D: false, meves: false, area: [] }
  pinta()
  cerca.focus()
})

const cursaDe = (e: Event) => perId.get((e.target as HTMLElement).closest?.('.fila')?.querySelector('.cursa')?.id ?? '') ?? null
contenidor.addEventListener('pointerover', (e) => mapa.ressalta(cursaDe(e)))
contenidor.addEventListener('pointerleave', () => mapa.ressalta(null))
async function veu3D(c: Cursa, boto: HTMLButtonElement) {
  boto.disabled = true
  try {
    const { obre3D } = await import('./recorregut')
    obre3D(c)
  } catch {
    boto.after(' No s’ha pogut carregar el mapa 3D.')
  }
  boto.disabled = false
}
contenidor.addEventListener('click', (e) => {
  const cor = (e.target as HTMLElement).closest<HTMLElement>('.cor')
  if (cor) return void alterna(cor.dataset.cursa!)
  if ((e.target as HTMLElement).closest('.agenda')) return afegeixAlCalendari(cursaDe(e)!)
  const boto = (e.target as HTMLElement).closest<HTMLButtonElement>('.obre3d')
  if (boto) {
    const c = cursaDe(e)
    if (!c) return
    return veu3D(c, boto)
  }
  const s = (e.target as HTMLElement).closest('.cursa > summary')
  const c = s && cursaDe(e)
  if (!c) return
  omple(s.parentElement!, c)
  if (!(s.parentElement as HTMLDetailsElement).open) {
    marca(c.id)
    mapa.mostra(c)
  } else if (c.id === triada) marca('')
})

// També quan l'obre el navegador, per exemple amb la cerca de text.
contenidor.addEventListener(
  'toggle',
  (e) => {
    const d = e.target as HTMLDetailsElement
    const c = perId.get(d.id)
    if (c && d.open) omple(d, c)
    if (d.matches('.sense-data')) {
      ompleGrup(d)
      if (triada) marca(triada)
    }
  },
  true,
)

enCanviar(() => {
  if (f.meves) pinta()
  else contenidor.querySelectorAll<HTMLElement>('.cor').forEach(pintaCor)
})

// Marca el mes que s'està llegint i, al mòbil, ofereix tornar al mapa.
const calendari = $('calendari')
const segueix = () => {
  const dalt = $('mesos').getBoundingClientRect().bottom + 30
  const blocs = [...contenidor.querySelectorAll('.mes')]
  const mes = (blocs.filter((m) => m.getBoundingClientRect().top < dalt).at(-1) ?? blocs[0])?.id
  mesos.forEach((b, i) => b.classList.toggle('ara', mes === `mes-${i + 1}`))
  $('alMapa').hidden = ample.matches || scrollY < innerHeight * 0.45
}
calendari.addEventListener('scroll', segueix, { passive: true })
addEventListener('scroll', segueix, { passive: true })
$('alMapa').addEventListener('click', () => scrollTo({ top: 0, behavior: 'smooth' }))

pinta()

// Els enllaços dels correus porten un codi que el <head> ja ha tret de l'adreça (vegeu scripts/pagines.mjs).
const entra = sessionStorage.getItem('entra')
const baixa = sessionStorage.getItem('baixa')
if (baixa) {
  sessionStorage.removeItem('baixa')
  void compte().then((m) => m.confirmaBaixa(baixa))
}
if (entra) {
  sessionStorage.removeItem('entra')
  void compte().then((m) => m.confirma(entra))
} else if (teCompte()) void compte().then((m) => m.arrenca())

// Les pàgines de cada cursa enllacen aquí amb ?cursa=<id> i, si se'n vol veure el recorregut, &veure=3d.
const demanada = perId.get(entrada.get('cursa') ?? '')
if (demanada)
  document.fonts.ready.then(() => {
    obre(demanada)
    const boto = document.getElementById(demanada.id)?.querySelector<HTMLButtonElement>('.obre3d')
    if (boto && entrada.get('veure') === '3d') veu3D(demanada, boto)
  })
