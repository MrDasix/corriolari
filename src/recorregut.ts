import 'maplibre-gl/dist/maplibre-gl.css'
import * as maplibregl from 'maplibre-gl'
import { type GeoJSONSource, type LngLatBoundsLike, type StyleSpecification } from 'maplibre-gl'
import worker from 'maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url'
import { num, tram, TRAMS, type Cursa } from './dades'

maplibregl.setWorkerUrl(worker)

const ICGC = 'https://geoserveis.icgc.cat/servei/catalunya/mapa-base/wmts'
const COLORS = ['#3ddc84', '#ffd32a', '#ff4d3d', '#ffffff']
const suau = !matchMedia('(prefers-reduced-motion: reduce)').matches

/** Punts del track: [lon, lat, altitud en metres]. */
type Track = [number, number, number][]

const estil: StyleSpecification = {
  version: 8,
  sources: {
    orto: { type: 'raster', tiles: [`${ICGC}/orto/MON3857NW/{z}/{x}/{y}.png`], tileSize: 256, maxzoom: 18, attribution: '© <a href="https://www.icgc.cat/">ICGC</a>' },
    topo: { type: 'raster', tiles: [`${ICGC}/topografic/MON3857NW/{z}/{x}/{y}.png`], tileSize: 256, maxzoom: 18, attribution: '© <a href="https://www.icgc.cat/">ICGC</a>' },
    alt: {
      type: 'raster-dem',
      tiles: ['https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png'],
      encoding: 'terrarium',
      tileSize: 256,
      maxzoom: 14,
      attribution: '<a href="https://github.com/tilezen/joerd/blob/master/docs/attribution.md">Terrain Tiles</a>',
    },
  },
  layers: [
    { id: 'fons', type: 'background', paint: { 'background-color': '#dbe5e8' } },
    { id: 'orto', type: 'raster', source: 'orto' },
    { id: 'topo', type: 'raster', source: 'topo', layout: { visibility: 'none' } },
  ],
  terrain: { source: 'alt', exaggeration: 1.3 },
  sky: { 'sky-color': '#8fb4cc', 'horizon-color': '#dde8ec', 'fog-color': '#dde8ec', 'sky-horizon-blend': 0.6, 'horizon-fog-blend': 0.6, 'fog-ground-blend': 0.85 },
}

const rad = Math.PI / 180
function metres([a, b]: number[], [c, d]: number[]) {
  const h = Math.sin(((d - b) * rad) / 2) ** 2 + Math.cos(b * rad) * Math.cos(d * rad) * Math.sin(((c - a) * rad) / 2) ** 2
  return 12742000 * Math.asin(Math.sqrt(h))
}
function rumb([a, b]: number[], [c, d]: number[]) {
  const y = Math.sin((c - a) * rad) * Math.cos(d * rad)
  const x = Math.cos(b * rad) * Math.sin(d * rad) - Math.sin(b * rad) * Math.cos(d * rad) * Math.cos((c - a) * rad)
  return Math.atan2(y, x) / rad
}

export function obre3D(c: Cursa) {
  const tracks = c.distancies.filter((d) => d.track)
  const d = document.createElement('dialog')
  d.className = 'tresd'
  d.setAttribute('aria-label', `${c.nom} en 3D`)
  d.innerHTML = `
    <div class="escena"></div>
    <header><h2></h2><p></p><div class="opcions" role="group" aria-label="Distància"></div></header>
    <button type="button" class="tanca3d">Tanca</button>
    <div class="base" role="group" aria-label="Fons">
      <button type="button" data-b="orto" aria-pressed="true">Satèl·lit</button><button type="button" data-b="topo" aria-pressed="false">Topogràfic</button>
    </div>
    <div class="sota"></div>`
  const $ = <T extends Element>(s: string) => d.querySelector<T>(s)!
  $('h2').textContent = c.nom
  $('header p').textContent = `${c.lloc}, ${c.comarca}`
  document.body.append(d)
  d.showModal()

  let map: maplibregl.Map
  try {
    map = new maplibregl.Map({ container: $<HTMLElement>('.escena'), style: estil, center: [c.lon, c.lat], zoom: 12.3, pitch: 62, bearing: -20, maxPitch: 80, attributionControl: { compact: true } })
  } catch {
    $('.sota').innerHTML = '<p>Aquest navegador no pot mostrar mapes en 3D.</p>'
    map = null as unknown as maplibregl.Map
  }
  let vol = 0
  const atura = () => {
    cancelAnimationFrame(vol)
    vol = 0
    const b = d.querySelector('.vola')
    if (b) b.textContent = 'Vola pel recorregut'
  }
  d.addEventListener('close', () => {
    atura()
    map?.remove()
    d.remove()
  })
  $('.tanca3d').addEventListener('click', () => d.close())
  if (!map) return
  map.addControl(new maplibregl.NavigationControl({ visualizePitch: true }), 'bottom-right')
  map.on('dragstart', atura)

  d.querySelectorAll<HTMLButtonElement>('.base button').forEach((b) =>
    b.addEventListener('click', () => {
      for (const id of ['orto', 'topo']) map.setLayoutProperty(id, 'visibility', id === b.dataset.b ? 'visible' : 'none')
      d.querySelectorAll('.base button').forEach((x) => x.setAttribute('aria-pressed', String(x === b)))
    }),
  )

  if (!tracks.length) {
    new maplibregl.Marker({ color: '#d0261b' }).setLngLat([c.lon, c.lat]).addTo(map)
    const p = document.createElement('p')
    p.className = 'avis'
    p.textContent = `No hem trobat cap track oficial d'aquesta cursa. Això és el relleu al voltant de ${c.lloc}, sense el recorregut.`
    $('.sota').append(p)
    return
  }

  const llest = new Promise<void>((ok) => map.once('style.load', () => ok()))
  const mou = (p: number[]) => (map.getSource('ara') as GeoJSONSource | undefined)?.setData({ type: 'Point', coordinates: p.slice(0, 2) })

  let torn = 0
  async function mostra(i: number) {
    const jo = ++torn
    atura()
    const dist = tracks[i]
    $('.opcions').querySelectorAll('button').forEach((b, j) => b.setAttribute('aria-pressed', String(i === j)))
    let t: Track
    try {
      const r = await fetch(`./tracks/${dist.track}.json`)
      if (!r.ok) throw new Error(String(r.status))
      t = await r.json()
      await llest
    } catch {
      if (jo === torn) $('.sota').innerHTML = '<p class="avis">No s’ha pogut carregar el recorregut. Torna-ho a provar.</p>'
      return
    }
    if (jo !== torn || !d.isConnected) return
    const linia: GeoJSON.Feature = { type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: t.map((p) => [p[0], p[1]]) } }
    if (map.getSource('ruta')) (map.getSource('ruta') as GeoJSONSource).setData(linia)
    else {
      map.addSource('ruta', { type: 'geojson', data: linia })
      map.addSource('ara', { type: 'geojson', data: { type: 'Point', coordinates: t[0].slice(0, 2) } })
      const forma = { 'line-join': 'round', 'line-cap': 'round' } as const
      map.addLayer({ id: 'ruta-vora', type: 'line', source: 'ruta', layout: forma, paint: { 'line-color': '#17211b', 'line-width': 8 } })
      map.addLayer({ id: 'ruta', type: 'line', source: 'ruta', layout: forma, paint: { 'line-width': 4.5 } })
      map.addLayer({ id: 'ara', type: 'circle', source: 'ara', paint: { 'circle-radius': 8, 'circle-color': '#fff', 'circle-stroke-color': '#17211b', 'circle-stroke-width': 3 } })
    }
    map.setPaintProperty('ruta', 'line-color', COLORS[tram(dist.km)])
    mou(t[0])

    const xs = t.map((p) => p[0])
    const ys = t.map((p) => p[1])
    const caixa: LngLatBoundsLike = [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)]
    const estret = d.clientWidth < 700
    map.fitBounds(caixa, { padding: estret ? { top: 150, bottom: 230, left: 30, right: 30 } : { top: 110, bottom: 220, left: 80, right: 80 }, pitch: 58, bearing: -20, duration: suau ? 1600 : 0 })
    perfil(t, dist.track!)
  }

  function perfil(t: Track, id: string) {
    const acum = [0]
    for (let i = 1; i < t.length; i++) acum.push(acum[i - 1] + metres(t[i - 1], t[i]))
    const total = acum[acum.length - 1]
    const alts = t.map((p) => p[2])
    const [min, max] = [Math.min(...alts), Math.max(...alts)]
    const y = (h: number) => 88 - ((h - min) / Math.max(max - min, 120)) * 78
    const cami = t.map((p, i) => `${((acum[i] / total) * 1000).toFixed(1)},${y(p[2]).toFixed(1)}`).join('L')
    const sota = $('.sota')
    sota.innerHTML = `
      <div class="perfil-cap"><button type="button" class="vola">Vola pel recorregut</button><span class="lectura"></span></div>
      <svg class="perfil" viewBox="0 0 1000 90" preserveAspectRatio="none" role="img" aria-label="Perfil: de ${num(Math.round(min))} a ${num(Math.round(max))} metres d'altitud">
        <path class="ple" d="M0,90L${cami}L1000,90Z"></path><path class="linia" d="M${cami}"></path><line y1="0" y2="90"></line>
      </svg>
      <p class="font-track"></p>`
    const font = c.distancies.find((x) => x.track === id)!
    const peu = $('.font-track')
    peu.append('Track publicat per l’organització. Pot ser el d’una edició anterior. ')
    if (font.trackWeb) {
      const a = document.createElement('a')
      a.href = font.trackWeb
      a.target = '_blank'
      a.rel = 'noopener'
      a.textContent = font.trackWeb.includes('google.com/maps') ? 'Mapa original' : 'Baixa el GPX'
      peu.append(a)
    }
    const ratlla = $<SVGLineElement>('.perfil line')
    const lectura = $('.lectura')
    const resum = `${num(total / 1000)} km, de ${num(Math.round(min))} a ${num(Math.round(max))} m`
    lectura.textContent = resum
    const a = (m: number): [number, number, number] => {
      let lo = 0
      let hi = acum.length - 1
      while (hi - lo > 1) {
        const q = (lo + hi) >> 1
        if (acum[q] <= m) lo = q
        else hi = q
      }
      const f = (m - acum[lo]) / (acum[hi] - acum[lo] || 1)
      return [0, 1, 2].map((k) => t[lo][k] + (t[hi][k] - t[lo][k]) * f) as [number, number, number]
    }
    const senyala = (m: number) => {
      const p = a(m)
      mou(p)
      const x = String((m / total) * 1000)
      ratlla.setAttribute('x1', x)
      ratlla.setAttribute('x2', x)
      ratlla.style.opacity = '1'
      lectura.textContent = `km ${num(m / 1000)}, ${num(Math.round(p[2]))} m`
      return p
    }
    const svg = $<SVGSVGElement>('.perfil')
    svg.addEventListener('pointermove', (e) => {
      if (vol) return
      const r = svg.getBoundingClientRect()
      senyala(Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)) * total)
    })
    svg.addEventListener('pointerleave', () => {
      if (vol) return
      ratlla.style.opacity = '0'
      lectura.textContent = resum
    })
    $('.vola').addEventListener('click', () => {
      if (vol) return atura()
      $('.vola').textContent = 'Atura'
      map.stop()
      const durada = Math.min(75000, Math.max(25000, total * 1.6))
      const davant = Math.max(500, total * 0.02)
      let mirant = rumb(a(0), a(davant))
      let t0 = 0
      const pas = (ara: number) => {
        t0 ||= ara
        const f = Math.min(1, (ara - t0) / durada)
        const p = senyala(f * total)
        const cap = rumb(p, a(Math.min(total, f * total + davant)))
        // Gira a poc a poc cap on va el camí, pel costat més curt.
        if (f < 0.98) mirant += ((((cap - mirant) % 360) + 540) % 360 - 180) * 0.025
        const entra = Math.min(1, (ara - t0) / 1800)
        map.jumpTo({
          center: [map.getCenter().lng + (p[0] - map.getCenter().lng) * Math.max(0.06, entra * 0.25), map.getCenter().lat + (p[1] - map.getCenter().lat) * Math.max(0.06, entra * 0.25)],
          zoom: map.getZoom() + (14.1 - map.getZoom()) * 0.03,
          pitch: map.getPitch() + (66 - map.getPitch()) * 0.03,
          bearing: map.getBearing() + ((((mirant - map.getBearing()) % 360) + 540) % 360 - 180) * 0.05,
        })
        if (f < 1) vol = requestAnimationFrame(pas)
        else atura()
      }
      vol = requestAnimationFrame(pas)
    })
  }

  tracks.forEach((x, i) => {
    const b = document.createElement('button')
    b.type = 'button'
    b.innerHTML = `<i class="marca ${TRAMS[tram(x.km)].color}"></i>${num(x.km)} km`
    b.addEventListener('click', () => mostra(i))
    $('.opcions').append(b)
  })
  mostra(tracks.length - 1)
}
