import { geoMercator, geoPath } from 'd3-geo'
import { select } from 'd3-selection'
import { zoom, zoomIdentity, type D3ZoomEvent, type ZoomTransform } from 'd3-zoom'
import comarquesJSON from './data/comarques.json'
import relleu from './data/relleu.json'
import { dataLlarga, MESOS, TRAMS, type Cursa } from './dades'
import { tramPrincipal } from './filtres'

const NS = 'http://www.w3.org/2000/svg'
const comarques = comarquesJSON as unknown as GeoJSON.FeatureCollection<GeoJSON.MultiPolygon, { nom: string }>
const RADI = [4, 5, 6, 7]
const suau = !matchMedia('(prefers-reduced-motion: reduce)').matches

interface Punt {
  clau: string
  lloc: string
  lon: number
  lat: number
  curses: Cursa[]
  tram: number
  ambData: boolean
  x: number
  y: number
  el: SVGGElement
  text: SVGTextElement
}

export class Mapa {
  private svg: SVGSVGElement
  private terra: SVGGElement
  private capa: SVGGElement
  private fitxa: HTMLElement
  private etiqueta: HTMLElement
  private t: ZoomTransform = zoomIdentity
  private w = 0
  private h = 0
  private proj = geoMercator()
  private punts: Punt[] = []
  private triat = ''
  private comarca = ''
  private z = zoom<SVGSVGElement, unknown>()

  constructor(
    private arrel: HTMLElement,
    private accions: { comarca: (nom: string) => void; cursa: (c: Cursa) => void },
  ) {
    arrel.innerHTML = `
      <svg role="group" aria-label="Catalunya, amb un punt a cada lloc on hi ha cursa">
        <defs><clipPath id="terra-clip"><path></path></clipPath></defs>
        <g class="terra">
          <image href="./relleu.webp" preserveAspectRatio="none" clip-path="url(#terra-clip)"></image>
          <g class="comarques"></g>
        </g>
        <g class="punts"></g>
      </svg>
      <div class="etiqueta" hidden></div>
      <div class="zoom">
        <button type="button" data-z="1.8" aria-label="Apropa">+</button>
        <button type="button" data-z="0.5555" aria-label="Allunya">−</button>
        <button type="button" data-z="0" aria-label="Mostra tot Catalunya">Tot</button>
      </div>
      <div class="peu">
        <div class="fitxa" hidden></div>
        <p class="llegenda">
          ${TRAMS.map((t) => `<span><i class="punt ${t.color}"></i>${t.nom}</span>`).join('')}
          <span><i class="punt gris"></i>Distància per publicar</span>
          <span><i class="punt buit"></i>Sense data</span>
        </p>
      </div>`
    this.svg = arrel.querySelector('svg')!
    this.terra = arrel.querySelector('.terra')!
    this.capa = arrel.querySelector('.punts')!
    this.fitxa = arrel.querySelector('.fitxa')!
    this.etiqueta = arrel.querySelector('.etiqueta')!

    const g = arrel.querySelector('.comarques')!
    for (const f of comarques.features) {
      const p = document.createElementNS(NS, 'path')
      p.dataset.nom = f.properties.nom
      p.addEventListener('click', () => this.accions.comarca(f.properties.nom))
      p.addEventListener('pointermove', (e) => e.pointerType === 'mouse' && this.mostraEtiqueta(f.properties.nom, e))
      p.addEventListener('pointerleave', () => (this.etiqueta.hidden = true))
      g.append(p)
    }

    this.z
      .scaleExtent([1, 12])
      // Amb un dit es fa scroll de la pàgina; el mapa es mou amb dos, o amb un si ja està ampliat.
      .filter((e: MouseEvent | TouchEvent) => !('touches' in e && e.touches.length < 2 && this.t.k === 1) && !(e as MouseEvent).button)
      .on('zoom', (e: D3ZoomEvent<SVGSVGElement, unknown>) => {
        this.t = e.transform
        this.svg.classList.toggle('ampliat', this.t.k > 1)
        this.colloca()
      })
    select(this.svg).call(this.z).on('dblclick.zoom', null)

    arrel.querySelectorAll<HTMLButtonElement>('.zoom button').forEach((b) =>
      b.addEventListener('click', () => {
        const k = Number(b.dataset.z)
        const [x, y] = this.t.invert([this.w / 2, this.h / 2])
        this.anima(k ? this.centra(x, y, this.limita(this.t.k * k)) : zoomIdentity)
      }),
    )
    this.fitxa.addEventListener('click', (e) => {
      const b = (e.target as HTMLElement).closest('button')
      if (!b) return
      if (b.dataset.id) {
        const c = this.punts.flatMap((p) => p.curses).find((x) => x.id === b.dataset.id)
        if (c) this.accions.cursa(c)
      } else this.tria('')
    })
    new ResizeObserver(() => this.mida()).observe(arrel)
  }

  private limita = (k: number) => Math.min(12, Math.max(1, k))
  private centra = (x: number, y: number, k: number) => zoomIdentity.translate(this.w / 2, this.h / 2).scale(k).translate(-x, -y)

  private mida() {
    const { clientWidth: w, clientHeight: h } = this.arrel
    if (!w || !h || (w === this.w && h === this.h)) return
    this.w = w
    this.h = h
    this.svg.setAttribute('viewBox', `0 0 ${w} ${h}`)
    this.proj = geoMercator().fitExtent([[14, 14], [w - 14, h - 44]], comarques)
    const cami = geoPath(this.proj)
    const ds = new Map(comarques.features.map((f) => [f.properties.nom, cami(f) ?? '']))
    this.arrel.querySelectorAll<SVGPathElement>('.comarques path').forEach((p) => p.setAttribute('d', ds.get(p.dataset.nom!)!))
    this.arrel.querySelector('clipPath path')!.setAttribute('d', [...ds.values()].join(''))
    const [x0, y0] = this.proj([relleu.oest, relleu.nord])!
    const [x1, y1] = this.proj([relleu.est, relleu.sud])!
    const im = this.arrel.querySelector('image')!
    for (const [k, v] of Object.entries({ x: x0, y: y0, width: x1 - x0, height: y1 - y0 })) im.setAttribute(k, String(v))
    this.z.extent([[0, 0], [w, h]]).translateExtent([[0, 0], [w, h]])
    for (const p of this.punts) [p.x, p.y] = this.proj([p.lon, p.lat])!
    select(this.svg).call(this.z.transform, zoomIdentity)
    if (this.comarca) this.enquadra(this.comarca)
  }

  /** Transició pròpia: d3-transition pesa massa per a una sola animació. */
  private anima(fi: ZoomTransform) {
    const ini = this.t
    const [w, h] = [this.w, this.h]
    const lim = this.z.constrain()(fi, [[0, 0], [w, h]], [[0, 0], [w, h]])
    const t0 = performance.now()
    const pas = (ara: number) => {
      const p = suau ? Math.min(1, (ara - t0) / 350) : 1
      const e = 1 - (1 - p) ** 3
      const k = ini.k + (lim.k - ini.k) * e
      const mig = (a: number, b: number) => a + (b - a) * e
      select(this.svg).call(this.z.transform, zoomIdentity.translate(mig(ini.x, lim.x), mig(ini.y, lim.y)).scale(k))
      if (p < 1) requestAnimationFrame(pas)
    }
    requestAnimationFrame(pas)
  }

  private mostraEtiqueta(text: string, e: PointerEvent) {
    const r = this.arrel.getBoundingClientRect()
    this.etiqueta.hidden = false
    this.etiqueta.textContent = text
    const x = Math.min(e.clientX - r.left + 12, r.width - this.etiqueta.offsetWidth - 6)
    this.etiqueta.style.transform = `translate(${x}px, ${e.clientY - r.top + 14}px)`
  }

  pinta(curses: Cursa[], trams: Set<number>, comarca: string) {
    const grups = new Map<string, Cursa[]>()
    for (const c of curses) {
      const k = `${c.lon},${c.lat}`
      grups.set(k, [...(grups.get(k) ?? []), c])
    }
    this.punts = [...grups].map(([clau, cs]) => {
      const { lon, lat, lloc } = cs[0]
      const t = Math.max(...cs.map((c) => tramPrincipal(c, trams)))
      const [x, y] = this.w ? this.proj([lon, lat])! : [0, 0]
      const el = document.createElementNS(NS, 'g')
      const ambData = cs.some((c) => c.data)
      el.setAttribute('class', `lloc ${t >= 0 ? TRAMS[t].color : 'gris'}${ambData ? '' : ' buit'}`)
      el.setAttribute('role', 'button')
      el.setAttribute('tabindex', '0')
      el.setAttribute('aria-label', `${lloc}: ${cs.map((c) => c.nom).join(', ')}`)
      const r = RADI[Math.max(0, t)]
      // El cercle transparent fa que el punt sigui fàcil de tocar.
      el.innerHTML = `<circle class="toc" r="${r + 5}"></circle><circle class="p" r="${r}"></circle>`
      const text = document.createElementNS(NS, 'text')
      text.setAttribute('x', String(r + 4))
      text.setAttribute('y', '4')
      text.textContent = lloc
      el.append(text)
      const p: Punt = { clau, lloc, lon, lat, curses: cs, tram: t, ambData, x, y, el, text }
      el.addEventListener('click', () => this.tria(this.triat === clau ? '' : clau))
      el.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault()
          this.tria(clau)
        }
      })
      el.addEventListener('pointermove', (e) => {
        if (e.pointerType === 'mouse') this.mostraEtiqueta(cs.length > 1 ? `${lloc} · ${cs.length} curses` : `${cs[0].nom} · ${lloc}`, e)
      })
      el.addEventListener('pointerleave', () => (this.etiqueta.hidden = true))
      return p
    })
    // Els punts grossos a sota, perquè no tapin els petits.
    this.punts.sort((a, b) => Number(a.ambData) - Number(b.ambData) || b.tram - a.tram)
    this.capa.replaceChildren(...this.punts.map((p) => p.el))
    this.arrel.querySelectorAll<SVGPathElement>('.comarques path').forEach((p) => {
      p.classList.toggle('triada', p.dataset.nom === comarca)
      // A sobre de tot, perquè les veïnes no li tapin la vora.
      if (p.dataset.nom === comarca) p.parentNode!.append(p)
    })
    if (comarca !== this.comarca) {
      this.comarca = comarca
      if (this.w) this.enquadra(comarca)
    }
    this.tria(grups.has(this.triat) ? this.triat : '')
    this.colloca()
  }

  private enquadra(comarca: string) {
    const f = comarques.features.find((x) => x.properties.nom === comarca)
    if (!f) return this.anima(zoomIdentity)
    const [[a, b], [c, d]] = geoPath(this.proj).bounds(f)
    const k = this.limita(Math.min(5, 0.7 * Math.min(this.w / (c - a), this.h / (d - b))))
    this.anima(this.centra((a + c) / 2, (b + d) / 2, k))
  }

  private colloca() {
    this.terra.setAttribute('transform', this.t.toString())
    const { k } = this.t
    const caixes: [number, number, number, number][] = []
    const visibles = this.punts.map((p) => {
      const [x, y] = this.t.apply([p.x, p.y])
      p.el.setAttribute('transform', `translate(${x.toFixed(1)},${y.toFixed(1)})`)
      if (k > 2) caixes.push([x - 6, y - 6, x + 6, y + 6])
      return { p, x, y }
    })
    // Noms dels pobles: només quan hi ha lloc i sense trepitjar-se.
    for (const { p, x, y } of visibles) {
      let mostra = p.clau === this.triat
      if (!mostra && k > 2 && x > 0 && x < this.w && y > 0 && y < this.h) {
        const c: [number, number, number, number] = [x + 8, y - 7, x + 14 + p.lloc.length * 6.4, y + 7]
        mostra = c[2] < this.w && !caixes.some((o) => c[0] < o[2] && c[2] > o[0] && c[1] < o[3] && c[3] > o[1])
        if (mostra) caixes.push(c)
      }
      p.text.style.display = mostra ? '' : 'none'
    }
  }

  private tria(clau: string) {
    this.triat = clau
    const p = this.punts.find((x) => x.clau === clau)
    for (const q of this.punts) q.el.classList.toggle('triat', q === p)
    if (p) this.capa.append(p.el)
    this.fitxa.hidden = !p
    if (p) {
      const tanca = document.createElement('button')
      tanca.type = 'button'
      tanca.className = 'tanca'
      tanca.setAttribute('aria-label', 'Tanca')
      tanca.textContent = '×'
      const h = document.createElement('h2')
      h.textContent = p.lloc
      const small = document.createElement('small')
      small.textContent = p.curses[0].comarca
      h.append(' ', small)
      const ul = document.createElement('ul')
      for (const c of p.curses) {
        const b = document.createElement('button')
        b.type = 'button'
        b.dataset.id = c.id
        const quan = document.createElement('span')
        quan.textContent = c.data ? dataLlarga(c.data, c.dataFi) : `${MESOS[c.mes - 1]}, sense data`
        b.append(c.nom, quan)
        const li = document.createElement('li')
        li.append(b)
        ul.append(li)
      }
      this.fitxa.replaceChildren(h, tanca, ul)
    }
    this.colloca()
  }

  /** Marca al mapa el lloc d'una cursa mentre el cursor és sobre la seva fila. */
  ressalta(c: Cursa | null) {
    const k = c && `${c.lon},${c.lat}`
    for (const p of this.punts) p.el.classList.toggle('ressaltat', p.clau === k)
  }

  mostra(c: Cursa) {
    this.tria(`${c.lon},${c.lat}`)
    const p = this.punts.find((x) => x.clau === this.triat)
    if (!p) return
    const [x, y] = this.t.apply([p.x, p.y])
    const fora = x < 40 || y < 40 || x > this.w - 90 || y > this.h - 160
    if (fora && this.t.k > 1) this.anima(this.centra(p.x, p.y, this.t.k))
  }
}
