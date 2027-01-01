import { geoMercator, geoPath } from 'd3-geo'
import { select } from 'd3-selection'
import { zoom, zoomIdentity, type D3ZoomEvent, type ZoomTransform } from 'd3-zoom'
import comarquesJSON from './data/comarques.json'
import caixa from './data/caixa.json'
import { dataLlarga, MESOS, TRAMS, type Cursa } from './dades'
import { tramPrincipal, type Punt as LonLat } from './filtres'

const NS = 'http://www.w3.org/2000/svg'
const comarques = comarquesJSON as unknown as GeoJSON.FeatureCollection<GeoJSON.MultiPolygon, { nom: string }>
const RADI = [5, 6, 7, 8]
const FOTO = 'https://geoserveis.icgc.cat/servei/catalunya/mapa-base/wmts/orto/MON3857NW'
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
  /** Cursa demanada abans que el mapa tingués mida. */
  private pendent: Cursa | null = null
  private comarca = ''
  private area: LonLat[] = []
  private enquadrat = ''
  private dibuixant = false
  private detall = 0
  private neteja = 0
  private z = zoom<SVGSVGElement, unknown>()

  constructor(
    private arrel: HTMLElement,
    private marge: () => { dalt: number; dreta: number; baix: number; esquerra: number },
    private accions: { comarca: (nom: string) => void; cursa: (c: Cursa) => void; area: (area: LonLat[]) => void },
  ) {
    arrel.innerHTML = `
      <svg role="group" aria-label="Catalunya, amb un punt a cada lloc on hi ha cursa">
        <defs><clipPath id="terra-clip"><path></path></clipPath></defs>
        <g class="terra">
          <image href="./orto.webp" preserveAspectRatio="none"></image>
          <g class="tessel" clip-path="url(#terra-clip)"></g>
          <g class="comarques"></g>
          <path class="area" fill-rule="evenodd"></path>
        </g>
        <g class="punts"></g>
        <path class="trac"></path>
        <rect class="paper" width="100%" height="100%"></rect>
      </svg>
      <button type="button" class="dibuixa"></button>
      <div class="etiqueta" hidden></div>
      <div class="zoom">
        <button type="button" data-z="1.8" aria-label="Apropa">+</button>
        <button type="button" data-z="0.5555" aria-label="Allunya">−</button>
        <button type="button" data-z="0" aria-label="Mostra tot Catalunya">Tot</button>
      </div>
      <div class="peu">
        <div class="fitxa" hidden></div>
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
      .filter((e: MouseEvent | TouchEvent) => !this.dibuixant && !('touches' in e && e.touches.length < 2 && this.t.k === 1) && !(e as MouseEvent).button)
      .on('zoom', (e: D3ZoomEvent<SVGSVGElement, unknown>) => {
        this.t = e.transform
        this.svg.classList.toggle('ampliat', this.t.k > 1)
        this.colloca()
      })
    select(this.svg).call(this.z).on('dblclick.zoom', null)

    arrel.querySelectorAll<HTMLButtonElement>('.zoom button').forEach((b) =>
      b.addEventListener('click', () => {
        const k = Number(b.dataset.z)
        const [x, y] = this.t.invert(this.centre())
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
    this.preparaDibuix()
    new ResizeObserver(() => this.mida()).observe(arrel)
  }

  private limita = (k: number) => Math.min(12, Math.max(1, k))
  /** Centre de la part del mapa que no tapa el calendari. */
  private centre(): [number, number] {
    const m = this.marge()
    return [(m.esquerra + this.w - m.dreta) / 2, (m.dalt + this.h - m.baix) / 2]
  }
  private limits = (): [[number, number], [number, number]] => [[-this.w / 2, -this.h / 2], [this.w * 1.5, this.h * 1.5]]
  private centra = (x: number, y: number, k: number) => zoomIdentity.translate(...this.centre()).scale(k).translate(-x, -y)

  private mida() {
    const { clientWidth: w, clientHeight: h } = this.arrel
    if (!w || !h || (w === this.w && h === this.h)) return
    this.w = w
    this.h = h
    this.svg.setAttribute('viewBox', `0 0 ${w} ${h}`)
    const m = this.marge()
    this.proj = geoMercator().fitExtent([[m.esquerra, m.dalt], [w - m.dreta, h - m.baix]], comarques)
    const cami = geoPath(this.proj)
    const ds = new Map(comarques.features.map((f) => [f.properties.nom, cami(f) ?? '']))
    this.arrel.querySelectorAll<SVGPathElement>('.comarques path').forEach((p) => p.setAttribute('d', ds.get(p.dataset.nom!)!))
    this.arrel.querySelector('clipPath path')!.setAttribute('d', [...ds.values()].join(''))
    const [x0, y0] = this.proj([caixa.oest, caixa.nord])!
    const [x1, y1] = this.proj([caixa.est, caixa.sud])!
    const im = this.arrel.querySelector('image')!
    for (const [k, v] of Object.entries({ x: x0, y: y0, width: x1 - x0, height: y1 - y0 })) im.setAttribute(k, String(v))
    this.z.extent([[0, 0], [w, h]]).translateExtent(this.limits())
    for (const p of this.punts) [p.x, p.y] = this.proj([p.lon, p.lat])!
    select(this.svg).call(this.z.transform, zoomIdentity)
    this.pintaArea()
    if (this.enquadrat) this.enquadra()
    if (this.pendent) this.mostra(this.pendent)
    this.pendent = null
  }

  /** Transició pròpia: d3-transition pesa massa per a una sola animació. */
  private anima(fi: ZoomTransform) {
    const ini = this.t
    const [w, h] = [this.w, this.h]
    const lim = this.z.constrain()(fi, [[0, 0], [w, h]], this.limits())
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

  pinta(curses: Cursa[], trams: Set<number>, comarca: string, area: LonLat[]) {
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
      el.addEventListener('click', () => {
        // Si al poble només hi ha una cursa i el calendari és al costat, s'obre directament.
        if (cs.length === 1 && this.marge().dreta > 200) this.accions.cursa(cs[0])
        else this.tria(this.triat === clau ? '' : clau)
      })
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
    this.comarca = comarca
    this.area = area
    this.pintaArea()
    const zona = comarca || area.join('_')
    if (zona !== this.enquadrat) {
      this.enquadrat = zona
      if (this.w) this.enquadra()
    }
    this.tria(grups.has(this.triat) ? this.triat : '')
    this.colloca()
  }

  /** Dibuix a mà alçada: s'arrossega el dit o el ratolí i, en deixar-lo anar, es tanca la forma. */
  private preparaDibuix() {
    const boto = this.arrel.querySelector<HTMLButtonElement>('.dibuixa')!
    const paper = this.arrel.querySelector<SVGRectElement>('.paper')!
    const trac = this.arrel.querySelector('.trac')!
    let punts: [number, number][] = []
    const mode = (si: boolean) => {
      this.dibuixant = si
      punts = []
      trac.setAttribute('d', '')
      this.arrel.classList.toggle('dibuixant', si)
      if (si) this.tria('')
      this.textBoto()
    }
    boto.addEventListener('click', () => {
      if (!this.dibuixant && this.area.length) this.accions.area([])
      else mode(!this.dibuixant)
    })
    addEventListener('keydown', (e) => e.key === 'Escape' && this.dibuixant && mode(false))
    const on = (e: PointerEvent): [number, number] => {
      const r = this.svg.getBoundingClientRect()
      return [e.clientX - r.left, e.clientY - r.top]
    }
    paper.addEventListener('pointerdown', (e) => {
      if (!e.isPrimary || e.button) return
      paper.setPointerCapture(e.pointerId)
      punts = [on(e)]
    })
    paper.addEventListener('pointermove', (e) => {
      if (!punts.length || !e.isPrimary) return
      const [x, y] = on(e)
      const [a, b] = punts[punts.length - 1]
      if (Math.hypot(x - a, y - b) < 4) return
      punts.push([x, y])
      trac.setAttribute('d', `M${punts.map((p) => p.map(Math.round).join(',')).join('L')}`)
    })
    paper.addEventListener('pointercancel', () => mode(true))
    paper.addEventListener('pointerup', () => {
      const xs = punts.map((p) => p[0])
      const ys = punts.map((p) => p[1])
      // Un toc sense arrossegar no és una zona.
      if (punts.length < 4 || Math.max(...xs) - Math.min(...xs) < 15 || Math.max(...ys) - Math.min(...ys) < 15) return mode(true)
      const pas = Math.max(1, punts.length / 48)
      const area: LonLat[] = []
      for (let i = 0; i < punts.length; i += pas) {
        const [lon, lat] = this.proj.invert!(this.t.invert(punts[Math.floor(i)]))!
        area.push([+lon.toFixed(3), +lat.toFixed(3)])
      }
      // El clic que ve just després ha de caure encara sobre el paper, no sobre una comarca.
      setTimeout(() => {
        mode(false)
        this.accions.area(area)
      })
    })
    this.textBoto()
  }

  private textBoto() {
    const b = this.arrel.querySelector('.dibuixa')!
    // Al mòbil `.llarg` s'amaga, perquè hi càpiga el botó d'entrar.
    b.innerHTML = this.dibuixant ? 'Encercla la zona que vulguis' : this.area.length ? 'Esborra<span class="llarg"> la zona</span>' : 'Dibuixa<span class="llarg"> una zona</span>'
    b.setAttribute('aria-label', b.textContent!)
    b.setAttribute('aria-pressed', String(this.dibuixant))
  }

  private pintaArea() {
    const p = this.arrel.querySelector('.area')!
    const forma = this.area.length && this.w ? `M${this.area.map((x) => this.proj(x)!.map((n) => n.toFixed(1)).join(',')).join('L')}Z` : ''
    // El rectangle exterior aclareix tot el que queda fora de la zona.
    p.setAttribute('d', forma && `M${-this.w},${-this.h}H${this.w * 2}V${this.h * 2}H${-this.w}Z${forma}`)
    this.textBoto()
  }

  /** Acosta el mapa a la zona dibuixada o a la comarca triada; si no n'hi ha, ensenya tot Catalunya. */
  private enquadra() {
    let marc: [[number, number], [number, number]]
    if (this.area.length) {
      const ps = this.area.map((x) => this.proj(x)!)
      const [xs, ys] = [ps.map((p) => p[0]), ps.map((p) => p[1])]
      marc = [[Math.min(...xs), Math.min(...ys)], [Math.max(...xs), Math.max(...ys)]]
    } else {
      const f = comarques.features.find((x) => x.properties.nom === this.comarca)
      if (!f) return this.anima(zoomIdentity)
      marc = geoPath(this.proj).bounds(f)
    }
    const m = this.marge()
    const [[a, b], [c, d]] = marc
    const k = this.limita(Math.min(this.area.length ? 9 : 5, 0.85 * Math.min((this.w - m.esquerra - m.dreta) / (c - a), (this.h - m.dalt - m.baix) / (d - b))))
    this.anima(this.centra((a + c) / 2, (b + d) / 2, k))
  }

  /** A partir d'un cert zoom, la foto base es veu borrosa: es demanen a l'ICGC les tessel·les del tros visible. */
  private detalla() {
    const g = this.arrel.querySelector('.tessel')!
    const costat = (this.proj([caixa.est, caixa.sud])![0] - this.proj([caixa.oest, caixa.sud])![0]) / caixa.tessel
    const dz = Math.min(5, Math.round(Math.log2((costat * this.t.k * Math.min(2, devicePixelRatio)) / 256)))
    if (dz < 1) return g.replaceChildren()
    const [ox, oy] = this.proj([caixa.oest, caixa.nord])!
    const s = costat / 2 ** dz
    const [a, b] = this.t.invert([0, 0])
    const [c, d] = this.t.invert([this.w - Math.max(0, this.marge().dreta - 60), this.h])
    const n = caixa.tessel * 2 ** dz
    const entre = (v: number) => Math.min(n - 1, Math.max(0, Math.floor(v)))
    const ja = new Map([...g.children].map((e) => [(e as SVGElement).dataset.k!, e]))
    const ara = new Set<string>()
    for (let i = entre((a - ox) / s); i <= entre((c - ox) / s); i++)
      for (let j = entre((b - oy) / s); j <= entre((d - oy) / s); j++) {
        const k = `${caixa.z + dz}/${caixa.x0 * 2 ** dz + i}/${caixa.y0 * 2 ** dz + j}`
        ara.add(k)
        if (ja.has(k)) continue
        const im = document.createElementNS(NS, 'image')
        im.dataset.k = k
        im.setAttribute('href', `${FOTO}/${k}.png`)
        // Mig píxel de més perquè no es vegin les juntes.
        for (const [q, v] of Object.entries({ x: ox + i * s, y: oy + j * s, width: s * 1.004, height: s * 1.004 })) im.setAttribute(q, String(v))
        im.addEventListener('error', () => im.remove())
        g.append(im)
      }
    // Les del zoom anterior es queden a sota fins que les noves ja són aquí.
    clearTimeout(this.neteja)
    this.neteja = window.setTimeout(() => [...g.children].forEach((e) => ara.has((e as SVGElement).dataset.k!) || e.remove()), 900)
  }

  private colloca() {
    clearTimeout(this.detall)
    this.detall = window.setTimeout(() => this.w && this.detalla(), 140)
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
      if (!mostra && k > 2 && x > 0 && x < this.w - this.marge().dreta && y > 0 && y < this.h) {
        const c: [number, number, number, number] = [x + 8, y - 7, x + 14 + p.lloc.length * 6.4, y + 7]
        mostra = c[2] < this.w && !caixes.some((o) => c[0] < o[2] && c[2] > o[0] && c[1] < o[3] && c[3] > o[1])
        if (mostra) caixes.push(c)
      }
      p.text.style.display = mostra ? '' : 'none'
    }
  }

  private tria(clau: string, ambFitxa = true) {
    this.triat = clau
    const p = this.punts.find((x) => x.clau === clau)
    for (const q of this.punts) q.el.classList.toggle('triat', q === p)
    if (p) this.capa.append(p.el)
    this.fitxa.hidden = !p || !ambFitxa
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
    if (!this.w) {
      this.pendent = c
      return
    }
    this.tria(`${c.lon},${c.lat}`, false)
    const p = this.punts.find((x) => x.clau === this.triat)
    if (!p) return
    const [x, y] = this.t.apply([p.x, p.y])
    const m = this.marge()
    const fora = x < m.esquerra + 40 || y < 40 || x > this.w - m.dreta - 60 || y > this.h - 120
    if (fora || this.t.k < 2.4) this.anima(this.centra(p.x, p.y, Math.max(2.4, this.t.k)))
  }
}
