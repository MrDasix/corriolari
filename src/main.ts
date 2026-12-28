import '@fontsource-variable/archivo/wdth.css'
import './style.css'
import { llista, passada } from './calendari'
import { curses, MESOS, TRAMS, type Cursa } from './dades'
import { escriuURL, filtra, llegeixURL, zones } from './filtres'
import { Mapa } from './mapa'

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T
const form = $<HTMLFormElement>('filtres')
const cerca = form.elements.namedItem('q') as HTMLInputElement
const zona = $<HTMLSelectElement>('zona')
const nomes = form.elements.namedItem('data') as HTMLInputElement
const nomes3D = form.elements.namedItem('tresd') as HTMLInputElement
const contenidor = $('llista')
const perId = new Map(curses.map((c) => [c.id, c]))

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
  b.innerHTML = `<i></i><span>${nom.slice(0, nom === 'març' || nom === 'maig' || nom === 'juny' ? 4 : 3)}</span>`
  b.addEventListener('click', () => {
    if (!f.mesos.delete(i + 1)) f.mesos.add(i + 1)
    pinta()
  })
  $('mesos').append(b)
  return b
})

// --- Mapa ---
const mapa = new Mapa($('mapa'), {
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

function obre(c: Cursa) {
  if (passada(c) && !mostraPassades) {
    mostraPassades = true
    pinta()
  }
  const d = $<HTMLDetailsElement>(c.id)
  if (!d) return
  const grup = d.closest<HTMLDetailsElement>('.sense-data')
  if (grup) grup.open = true
  d.open = true
  d.scrollIntoView({ block: 'center', behavior: 'smooth' })
  d.querySelector('summary')!.focus({ preventScroll: true })
}

// --- Estat → pantalla ---
function pinta() {
  escriuURL(f)
  if (cerca.value !== f.q) cerca.value = f.q
  zona.value = f.zona
  nomes.checked = f.nomesData
  nomes3D.checked = f.nomes3D
  form.querySelectorAll<HTMLInputElement>('#distancies input').forEach((x) => (x.checked = f.trams.has(Number(x.value))))
  const actius = !!(f.q || f.trams.size || f.mesos.size || f.zona || f.nomesData || f.nomes3D || f.area.length)
  $('neteja').hidden = !actius

  const compte = Array<number>(13).fill(0)
  for (const c of filtra(f, true)) compte[c.mes]++
  const max = Math.max(...compte, 1)
  mesos.forEach((b, i) => {
    const n = compte[i + 1]
    b.style.setProperty('--n', String(n / max))
    b.setAttribute('aria-pressed', String(f.mesos.has(i + 1)))
    b.setAttribute('aria-label', `${MESOS[i]}, ${n} ${n === 1 ? 'cursa' : 'curses'}`)
    b.title = `${n} ${n === 1 ? 'cursa' : 'curses'}`
  })

  const res = filtra(f)
  const fetes = res.filter(passada).length
  const visibles = mostraPassades ? res : res.filter((c) => !passada(c))
  const ambData = visibles.filter((c) => c.data).length
  const r = $('recompte')
  if (!visibles.length) r.textContent = fetes ? 'Totes les curses d’aquesta cerca ja s’han fet.' : 'Cap cursa amb aquests filtres. Prova de treure’n algun.'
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
  contenidor.replaceChildren(llista(visibles, f.trams, !!f.q || visibles.length <= 25))
  mapa.pinta(visibles, f.trams, f.zona.startsWith('c:') ? f.zona.slice(2) : '', f.area)
}

form.addEventListener('submit', (e) => e.preventDefault())
form.addEventListener('input', () => {
  f = {
    ...f,
    q: cerca.value,
    zona: zona.value,
    area: zona.value ? [] : f.area,
    nomesData: nomes.checked,
    nomes3D: nomes3D.checked,
    trams: new Set([...form.querySelectorAll<HTMLInputElement>('#distancies input:checked')].map((x) => Number(x.value))),
  }
  pinta()
})
form.addEventListener('reset', (e) => {
  e.preventDefault()
  f = { q: '', trams: new Set(), mesos: new Set(), zona: '', nomesData: false, nomes3D: false, area: [] }
  pinta()
  cerca.focus()
})

const cursaDe = (e: Event) => perId.get((e.target as HTMLElement).closest?.('.cursa')?.id ?? '') ?? null
contenidor.addEventListener('pointerover', (e) => mapa.ressalta(cursaDe(e)))
contenidor.addEventListener('pointerleave', () => mapa.ressalta(null))
contenidor.addEventListener('click', async (e) => {
  const boto = (e.target as HTMLElement).closest<HTMLButtonElement>('.obre3d')
  if (boto) {
    const c = cursaDe(e)
    if (!c) return
    boto.disabled = true
    try {
      const { obre3D } = await import('./recorregut')
      obre3D(c)
    } catch {
      boto.after(' No s’ha pogut carregar el mapa 3D.')
    }
    boto.disabled = false
    return
  }
  const dia = (e.target as HTMLElement).closest<HTMLElement>('button.dia')?.dataset.dia
  if (dia) {
    // Una cursa de diversos dies surt al dia que comença.
    const blocs = [...contenidor.querySelectorAll<HTMLElement>('.dia-bloc')].filter((b) => b.dataset.dia! <= dia)
    blocs.at(-1)?.scrollIntoView({ block: 'start', behavior: 'smooth' })
    return
  }
  const s = (e.target as HTMLElement).closest('.cursa > summary')
  const c = s && cursaDe(e)
  if (c && !(s.parentElement as HTMLDetailsElement).open) mapa.mostra(c)
})

pinta()
