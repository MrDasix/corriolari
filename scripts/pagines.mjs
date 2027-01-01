// Després de `vite build`, escriu a dist/ una pàgina HTML per a cada mes, comarca i cursa, i el sitemap.
// Tenen fitxa pròpia les curses amb data del 2027 i les que porten "fitxa": true a curses.json.
import { createHash } from 'node:crypto'
import { mkdir, readdir, readFile, writeFile } from 'node:fs/promises'
import { imatge } from './imatges.mjs'

const WEB = 'https://cursestrail.cat'
const DIST = new URL('../dist/', import.meta.url)
const llegeix = async (f) => JSON.parse(await readFile(new URL(`../src/data/${f}`, import.meta.url)))
const curses = await llegeix('curses.json')
const caixa = await llegeix('caixa.json')

const MESOS = ['gener', 'febrer', 'març', 'abril', 'maig', 'juny', 'juliol', 'agost', 'setembre', 'octubre', 'novembre', 'desembre']
const DIES = ['diumenge', 'dilluns', 'dimarts', 'dimecres', 'dijous', 'divendres', 'dissabte']
const COLORS = [[10, 'verd'], [21.5, 'groc'], [42.5, 'vermell'], [Infinity, 'blanc']]

const h = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c])
const maj = (s) => s[0].toUpperCase() + s.slice(1)
const num = (n) => n.toLocaleString('ca-ES', { maximumFractionDigits: 1 })
const slug = (s) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')
const deMes = (m) => (/^[ao]/.test(MESOS[m - 1]) ? `d'${MESOS[m - 1]}` : `de ${MESOS[m - 1]}`)
const quantes = (n) => `${n} ${n === 1 ? 'cursa' : 'curses'}`

const FEMENINES = ['Selva', 'Garrotxa', 'Noguera', 'Cerdanya', 'Conca de Barberà', 'Segarra', 'Terra Alta', "Ribera d'Ebre"]
function aComarca(c) {
  if (c === 'Osona') return 'a Osona'
  if (c === 'Aran') return "a l'Aran"
  if (c === 'Garrigues') return 'a les Garrigues'
  if (/^[AEIOUÀÈÉÍÒÓÚ]/.test(c)) return `a l'${c}`
  return FEMENINES.includes(c) ? `a la ${c}` : `al ${c}`
}

const dia = (iso) => new Date(`${iso}T12:00:00Z`)
const curta = (iso) => `${dia(iso).getUTCDate()} ${deMes(dia(iso).getUTCMonth() + 1)}`
function data(c, setmana = false) {
  if (!c.data) return ''
  if (!c.dataFi) return `${setmana ? `${DIES[dia(c.data).getUTCDay()]} ` : ''}${curta(c.data)}`
  const mateix = c.data.slice(0, 7) === c.dataFi.slice(0, 7)
  return mateix ? `${dia(c.data).getUTCDate()}–${curta(c.dataFi)}` : `${curta(c.data)} – ${curta(c.dataFi)}`
}

const teFitxa = (c) => !!c.data || c.fitxa === true
const ordena = (l) => [...l].sort((a, b) => a.mes - b.mes || (a.data ?? '9').localeCompare(b.data ?? '9') || a.nom.localeCompare(b.nom, 'ca'))
const comarques = Map.groupBy(ordena(curses), (c) => c.comarca)
// Amb una o dues curses, una pàgina de comarca no aporta res.
const ambPagina = [...comarques.keys()].filter((k) => comarques.get(k).length >= 3).sort((a, b) => a.localeCompare(b, 'ca'))
const urlComarca = (c) => `/comarca/${slug(c)}/`
const urlMes = (m) => `/mes/${slug(MESOS[m - 1])}/`

const tipus = (await readdir(new URL('assets/', DIST))).find((f) => /^hanken-grotesk-latin-wght-normal.*\.woff2$/.test(f))
if (!tipus) throw new Error('No trobo la tipografia a dist/assets')

const ESTIL = `
@font-face{font-family:H;src:url(/assets/${tipus}) format('woff2');font-weight:100 900;font-display:swap}
*{box-sizing:border-box}
body{margin:0;font:400 16px/1.5 H,system-ui,sans-serif;color:#12201c;background:#fff}
a{color:inherit;text-underline-offset:3px;text-decoration-color:#9aa7a1}a:hover{text-decoration-color:currentColor}
:focus-visible{outline:2px solid currentColor;outline-offset:3px}
h1,h2,p,ul,dl,dd,table{margin:0;padding:0}
.cap{position:relative;overflow:hidden;background:#0d2230;color:#fff}
.cap img{position:absolute;width:1500px;height:1500px;max-width:none;left:calc(72% - var(--x)*15px);top:calc(50% - var(--y)*15px)}
.cap i{position:absolute;left:72%;top:50%;width:22px;height:22px;margin:-11px;border-radius:50%;background:var(--p);border:4px solid #0b1714;box-shadow:0 0 0 3px #fff}
.dins{position:relative;max-width:1040px;margin:0 auto;padding:0 24px}
.cap .dins{padding-top:22px;padding-bottom:34px}
.foto .dins{min-height:360px;display:flex;flex-direction:column}
.foto::after{content:'';position:absolute;inset:0;background:linear-gradient(90deg,#0d2230 25%,#0d223000 65%)}
.foto .dins,.foto i{z-index:1}
.marca{font-size:20px;font-weight:800;letter-spacing:-.03em;text-decoration:none}
h1{font-size:clamp(34px,5.4vw,56px);font-weight:800;letter-spacing:-.035em;line-height:1.04;max-width:13em;text-wrap:balance}
.foto h1{margin-top:auto;padding-top:60px;max-width:min(11em,64%)}
.cap:not(.foto) h1{margin-top:44px}
.cap p{margin-top:10px;font-size:18px;max-width:36em}.foto p{max-width:60%}
main{padding:32px 0 56px}
h2{font-size:26px;font-weight:800;letter-spacing:-.03em;line-height:1.2;margin:38px 0 8px}
h2:first-child{margin-top:0}
.botons{display:flex;flex-wrap:wrap;gap:8px;margin:22px 0 0}
.boto{display:inline-flex;align-items:center;min-height:44px;padding:8px 20px;border-radius:99px;background:#eef2f0;font-weight:650;text-decoration:none}
.boto:hover{background:#dfe6e3}.ple{background:#12201c;color:#fff}button.boto{border:0;font:inherit;font-weight:650;cursor:pointer}.ple:hover{background:#30443d}
table{border-collapse:collapse;width:100%;max-width:560px;font-variant-numeric:tabular-nums}
th{font-size:14px;font-weight:500;color:#5a6963;text-align:left;padding:6px 16px 6px 0}
td{border-top:1px solid #e3e8e6;padding:11px 16px 11px 0}td:first-child{font-size:19px;font-weight:700}
b.m{display:inline-block;width:13px;height:13px;margin-right:9px;border-radius:50%;border:1.5px solid #0b1714}
.verd{background:#3ddc84}.groc{background:#ffd32a}.vermell{background:#ff4d3d}.blanc{background:#fff}
.nota{color:#5a6963;margin-top:14px;max-width:42em}
.l{list-style:none}
.l li{display:grid;grid-template-columns:128px 1fr;gap:16px;border-top:1px solid #e3e8e6;padding:12px 0}
.l time,.l .sd{color:#5a6963}.l a,.l strong{font-size:18px;font-weight:700}
.l small{display:block;font-size:15px;color:#5a6963}
.t{display:flex;flex-wrap:wrap;gap:4px 18px;list-style:none;line-height:1.9}
footer{border-top:1px solid #e3e8e6;padding:24px 0 48px;color:#5a6963;font-size:14px}footer p+p{margin-top:8px}
@media(max-width:640px){.dins{padding-left:16px;padding-right:16px}.foto .dins{min-height:380px}.cap img{left:calc(76% - var(--x)*15px);top:calc(30% - var(--y)*15px)}.cap i{left:76%;top:30%}.foto h1,.foto p{max-width:none}.foto::after{background:linear-gradient(0deg,#0d2230 38%,#0d223000 80%)}.l li{grid-template-columns:88px 1fr;gap:12px}}
`.replace(/\n/g, '')

const PEU = `<footer><div class="dins"><p>Confirma sempre la data al web de la cursa abans d'inscriure't. <a href="https://github.com/MrDasix/cursestrail.cat/issues/new/choose">Avisa'ns si hi ha cap error</a>.</p><p>Foto aèria: ICGC, CC BY 4.0. <a href="/">Mapa i calendari de totes les curses</a></p><p><a href="/privacitat/">Privacitat</a></p></div></footer>`

/** Posició d'un punt dins la foto aèria (Mercator), en percentatge. */
function posicio({ lon, lat }) {
  const y = (l) => Math.log(Math.tan(Math.PI / 4 + (l * Math.PI) / 360))
  return [((lon - caixa.oest) / (caixa.est - caixa.oest)) * 100, ((y(caixa.nord) - y(lat)) / (y(caixa.nord) - y(caixa.sud))) * 100]
}

const HEX = { verd: '#3ddc84', groc: '#ffd32a', vermell: '#ff4d3d', blanc: '#fff' }
const color = (c) => (c.distancies.length ? COLORS.find(([m]) => Math.max(...c.distancies.map((d) => d.km)) <= m)[1] : 'blanc')
const punt = (c) => [...posicio(c), HEX[color(c)]]
const TOT = { centre: [50, 53], z: 660, radi: 5, sobre: [870, 325], max: 530 }

// Les imatges es fan totes al final. Les que no han canviat surten de .cache/.
const CACHE = new URL('../.cache/imatges/', import.meta.url)
const codi = await readFile(new URL('./imatges.mjs', import.meta.url), 'utf8')
const cua = []
function demanaImatge(url, dades) {
  const v = createHash('sha256').update(codi).update(JSON.stringify(dades)).digest('hex').slice(0, 16)
  const fitxer = `/imatge${url === '/' ? '/portada' : url.replace(/\/$/, '')}.jpg`
  cua.push({ fitxer, v, dades })
  return `${WEB}${fitxer}?v=${v.slice(0, 8)}`
}
async function fesImatges() {
  await mkdir(CACHE, { recursive: true })
  let noves = 0
  const treballa = async () => {
    for (let t; (t = cua.pop()); ) {
      const desada = new URL(`${t.v}.jpg`, CACHE)
      let b = await readFile(desada).catch(() => null)
      if (!b) {
        b = await imatge(t.dades)
        await writeFile(desada, b)
        noves++
      }
      const f = new URL(`.${t.fitxer}`, DIST)
      await mkdir(new URL('.', f), { recursive: true })
      await writeFile(f, b)
    }
  }
  const total = cua.length
  await Promise.all([1, 2, 3, 4].map(treballa))
  console.log(`${total} imatges per compartir, ${noves} de noves`)
}

function metaImatge(src, alt) {
  return `<meta property="og:image" content="${src}"><meta property="og:image:type" content="image/jpeg"><meta property="og:image:width" content="1200"><meta property="og:image:height" content="630"><meta property="og:image:alt" content="${h(alt)}"><meta name="twitter:card" content="summary_large_image">`
}
const molles = (...l) => ({
  '@type': 'BreadcrumbList',
  itemListElement: [['Curses Trail', '/'], ...l].map(([name, u], i) => ({ '@type': 'ListItem', position: i + 1, name, item: WEB + u })),
})

// Google Tag Manager, amb GA4 a dins. Només estadístiques: la part de publicitat queda denegada.
// No es carrega si l'usuari l'ha desactivat a /privacitat/.
const GTM = 'GTM-KKX4STM8'
// Abans de res es treu de l'adreça el codi dels enllaços dels correus, perquè Google no el vegi.
const MESURA = `<script>try{var e=location.hash.match(/^#(entra|baixa)=([\\w-]+)$/);if(e){sessionStorage.setItem(e[1],e[2]);history.replaceState(null,'',location.pathname)}}catch(_){}
window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments)}
gtag('consent','default',{analytics_storage:'granted',ad_storage:'denied',ad_user_data:'denied',ad_personalization:'denied'});
try{var noMesuris=localStorage.getItem('estadistiques')==='no'}catch(e){}
noMesuris||(function(w,d,s,l,i){w[l]=w[l]||[];w[l].push({'gtm.start':new Date().getTime(),event:'gtm.js'});var f=d.getElementsByTagName(s)[0],j=d.createElement(s),dl=l!='dataLayer'?'&l='+l:'';j.async=true;j.src='https://www.googletagmanager.com/gtm.js?id='+i+dl;f.parentNode.insertBefore(j,f);})(window,document,'script','dataLayer','${GTM}');</script>`
const ldjson = (graf) => `<script type="application/ld+json">${JSON.stringify({ '@context': 'https://schema.org', '@graph': graf }).replace(/</g, '\\u003c')}</script>`
const urls = ['/']
/** Google talla les descripcions cap als 160 caràcters: es treuen frases del final fins que hi cap. */
function escurca(t) {
  const frases = t.split(/(?<=\.) (?=[A-Z])/)
  while (frases.length > 1 && frases.join(' ').length > 165) frases.pop()
  return frases.join(' ')
}
async function escriu(url, { titol, descripcio, cap, cos, foto, dades = [], compartir, index = true }) {
  descripcio = escurca(descripcio)
  const json = dades.length ? ldjson(dades) : ''
  const src = demanaImatge(url, compartir)
  const [x, y] = foto ? posicio(foto) : []
  const fons = foto ? `<img src="/orto.webp" alt="" width="1500" height="1500"><i></i>` : ''
  const mida = foto ? ` foto" style="--x:${x.toFixed(2)};--y:${y.toFixed(2)};--p:${foto.punt}` : ''
  const html = `<!doctype html>
<html lang="ca"><head><meta charset="utf-8">${MESURA}<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${h(titol)}</title><meta name="description" content="${h(descripcio)}"><link rel="canonical" href="${WEB}${url}">
<meta property="og:title" content="${h(titol)}"><meta property="og:description" content="${h(descripcio)}"><meta property="og:url" content="${WEB}${url}"><meta property="og:site_name" content="Curses Trail"><meta property="og:locale" content="ca_ES"><meta property="og:type" content="website">
${metaImatge(src, `${compartir.titol}. ${compartir.sota.join(". ")}`)}<meta name="robots" content="${index ? "index, follow, max-image-preview:large" : "noindex, follow"}">
<meta name="theme-color" content="#0d2230"><link rel="icon" href="/favicon.svg" type="image/svg+xml"><link rel="icon" href="/icona-96.png" sizes="96x96" type="image/png"><link rel="apple-touch-icon" href="/apple-touch-icon.png"><link rel="manifest" href="/manifest.webmanifest"><link rel="preload" href="/assets/${tipus}" as="font" type="font/woff2" crossorigin><style>${ESTIL}</style>${json}</head>
<body><header class="cap${mida}">${fons}<div class="dins"><a class="marca" href="/">Curses Trail</a>${cap}</div></header>
<main><div class="dins">${cos}</div></main>${PEU}</body></html>
`
  const dir = new URL(`.${url}`, DIST)
  await mkdir(dir, { recursive: true })
  await writeFile(new URL('index.html', dir), html)
  if (index) urls.push(url)
}

const kms = (c) => c.distancies.map((d) => `${num(d.km)} km`).join(', ')
const nom = (c) => (teFitxa(c) ? `<a href="/cursa/${c.id}/">${h(c.nom)}</a>` : `<strong>${h(c.nom)}</strong>`)
const fila = (c) =>
  `<li>${c.data ? `<time datetime="${c.data}">${data(c)}</time>` : `<span class="sd">${maj(MESOS[c.mes - 1])}, sense data</span>`}<div>${nom(c)}<small>${h([`${c.lloc}, ${c.comarca}`, kms(c)].filter(Boolean).join(' · '))}</small></div></li>`
const llista = (l) => `<ul class="l">${l.map(fila).join('')}</ul>`
const enllacos = (l) => `<ul class="t">${l.map(([u, t]) => `<li><a href="${u}">${h(t)}</a></li>`).join('')}</ul>`
const altresMesos = enllacos(MESOS.map((m, i) => [urlMes(i + 1), maj(m)]))
const altresComarques = enllacos(ambPagina.map((c) => [urlComarca(c), c]))

// --- Curses ---
for (const c of curses.filter(teFitxa)) {
  const quan = c.data ? `${maj(data(c, true))} de 2027` : 'Data del 2027 per publicar'
  const cap = `<h1>${h(c.nom)}</h1><p>${quan}<br>${h(c.lloc)}, ${ambPagina.includes(c.comarca) ? `<a href="${urlComarca(c.comarca)}">${h(c.comarca)}</a>` : h(c.comarca)}</p>`
  const ambDesnivell = c.distancies.some((d) => d.desnivell)
  const ambRuta = c.distancies.some((d) => d.wikiloc)
  const taula = c.distancies.length
    ? `<h2>Distàncies</h2><table><thead><tr><th>Distància</th>${ambDesnivell ? '<th>Desnivell positiu</th>' : ''}${ambRuta ? '<th>Recorregut</th>' : ''}</tr></thead><tbody>${c.distancies
        .map((d) => `<tr><td><b class="m ${COLORS.find(([m]) => d.km <= m)[1]}"></b>${num(d.km)} km</td>${ambDesnivell ? `<td>${d.desnivell ? `${num(d.desnivell)} m` : 'Per publicar'}</td>` : ''}${ambRuta ? `<td>${d.wikiloc ? `<a href="${h(d.wikiloc)}">Wikiloc</a>` : ''}</td>` : ''}</tr>`)
        .join('')}</tbody></table>${ambRuta ? '<p class="nota">El recorregut de Wikiloc és el que enllaça el web de la cursa. Pot ser el d’una edició anterior.</p>' : ''}`
    : '<h2>Distàncies</h2><p>Encara no estan publicades.</p>'
  const botons = [
    c.inscripcio && `<a class="boto ple" href="${h(c.inscripcio)}">Inscripció</a>`,
    c.web && `<a class="boto" href="${h(c.web)}">Web de la cursa</a>`,
    `<a class="boto" href="/?cursa=${c.id}">Mira-la al mapa</a>`,
    c.distancies.some((d) => d.track) && `<a class="boto" href="/?cursa=${c.id}&amp;veure=3d">Recorregut en 3D</a>`,
  ].filter(Boolean)
  const notes = [
    !c.data && c.edicio2026 && `L'edició de 2026 estava prevista per al ${curta(c.edicio2026)}. Quan es publiqui la data del 2027, sortirà aquí.`,
    c.data && `Font de la data: ${c.font === 'Web oficial' ? 'web de la cursa' : h(c.font)}.`,
    c.data && !c.inscripcio && 'Encara no hem trobat la inscripció del 2027 oberta.',
  ].filter(Boolean)
  const t = c.data && dia(c.data).getTime()
  const aProp = t ? ordena(curses.filter((o) => o !== c && o.data && Math.abs(dia(o.data) - t) <= 3 * 864e5)).slice(0, 8) : []
  const veines = comarques.get(c.comarca).filter((o) => o !== c && !aProp.includes(o)).slice(0, 8)
  const cos =
    `<div class="botons" style="margin-top:0">${botons.join('')}</div><p class="nota">${notes.join(' ')}</p>${taula}` +
    (aProp.length ? `<h2>Curses els mateixos dies</h2>${llista(aProp)}<p class="nota"><a href="${urlMes(c.mes)}">Totes les curses ${deMes(c.mes)}</a></p>` : '') +
    (veines.length ? `<h2>Més curses ${h(aComarca(c.comarca))}</h2>${llista(veines)}` : '') +
    (ambPagina.includes(c.comarca) ? `<p class="nota"><a href="${urlComarca(c.comarca)}">Totes les curses ${h(aComarca(c.comarca))}</a></p>` : '')
  const dist = kms(c)
  await escriu(`/cursa/${c.id}/`, {
    titol: [`${c.nom} 2027 (${c.lloc}): data, distàncies i inscripció`, `${c.nom} 2027 (${c.lloc}): data i distàncies`, `${c.nom} 2027 (${c.lloc})`].find((t, i) => t.length <= 70 || i === 2),
    descripcio: `${c.nom}, cursa de muntanya ${aComarca(c.comarca)} (${c.lloc}). ${quan}.${dist ? ` Distàncies: ${dist}.` : ''} Web, mapa i inscripció.`,
    cap,
    cos,
    foto: { ...c, punt: HEX[color(c)] },
    compartir: { titol: c.nom, sota: [quan, `${c.lloc}, ${c.comarca}`], punts: [punt(c)], centre: posicio(c), z: 2000, radi: 15 },
    dades: [
      molles(...(ambPagina.includes(c.comarca) ? [[c.comarca, urlComarca(c.comarca)]] : []), [c.nom, `/cursa/${c.id}/`]),
      ...(c.data ? [{
        '@type': 'SportsEvent',
        name: `${c.nom} 2027`,
        description: `Cursa de muntanya ${aComarca(c.comarca)}${dist ? `, amb distàncies de ${dist}` : ''}.`,
        sport: 'Trail running',
        startDate: c.data,
        endDate: c.dataFi ?? c.data,
        eventStatus: 'https://schema.org/EventScheduled',
        eventAttendanceMode: 'https://schema.org/OfflineEventAttendanceMode',
        url: `${WEB}/cursa/${c.id}/`,
        image: `${WEB}/imatge/cursa/${c.id}.jpg`,
        ...(c.web && { sameAs: c.web }),
        location: {
          '@type': 'Place',
          name: c.lloc,
          address: { '@type': 'PostalAddress', addressLocality: c.municipi, addressRegion: 'Catalunya', addressCountry: 'ES' },
        },
      }] : []),
    ],
  })
}

// --- Comarques i mesos ---
const separa = (l) => {
  const [amb, sense] = [l.filter((c) => c.data), l.filter((c) => !c.data)]
  return (
    (amb.length ? `<h2>Amb data del 2027</h2>${llista(amb)}` : '') +
    (sense.length ? `<h2>Encara sense data</h2><p class="nota" style="margin:0 0 14px">Surten al mes en què es van fer l'última vegada.</p>${llista(sense)}` : '')
  )
}
const intro = (l) => {
  const n = l.filter((c) => c.data).length
  return `${quantes(l.length)}, ${n === l.length ? 'totes' : n || 'cap'} amb la data del 2027 publicada.`
}
/** Enquadra a la imatge tots els punts d'una comarca. */
function marc(l) {
  const ps = l.map(posicio)
  const [xs, ys] = [ps.map((p) => p[0]), ps.map((p) => p[1])]
  const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)]
  const z = Math.round(Math.min(2000, 38000 / Math.max(1, x1 - x0), 42000 / Math.max(1, y1 - y0)))
  return { centre: [(x0 + x1) / 2, (y0 + y1) / 2], z, radi: 11, sobre: [900, 315] }
}
for (const c of ambPagina) {
  const l = comarques.get(c)
  await escriu(urlComarca(c), {
    titol: `Curses trail i de muntanya ${aComarca(c)} 2027`,
    descripcio: `Calendari de curses de muntanya ${aComarca(c)} el 2027: ${l.slice(0, 3).map((x) => x.nom).join(', ')}${l.length > 3 ? ' i més' : ''}. Dates, distàncies i inscripcions.`,
    cap: `<h1>Curses de muntanya ${h(aComarca(c))} 2027</h1><p>${intro(l)}</p>`,
    cos: `<div class="botons" style="margin:0 0 30px"><a class="boto ple" href="/?zona=${encodeURIComponent(`c:${c}`)}">Mira-les al mapa</a></div>${separa(l)}<h2>Altres comarques</h2>${altresComarques}`,
    compartir: { titol: `Curses trail ${aComarca(c)} 2027`, sota: [quantes(l.length)], punts: l.map(punt), ...marc(l) },
    dades: [molles([c, urlComarca(c)])],
  })
}
for (let m = 1; m <= 12; m++) {
  const l = ordena(curses.filter((c) => c.mes === m))
  if (!l.length) continue
  await escriu(urlMes(m), {
    titol: `Curses trail ${deMes(m)} de 2027 a Catalunya: calendari`,
    descripcio: `Totes les curses de muntanya ${deMes(m)} de 2027 a Catalunya, amb dates, distàncies, desnivells i enllaços d'inscripció.`,
    cap: `<h1>Curses trail ${deMes(m)} de 2027 a Catalunya</h1><p>${intro(l)}</p>`,
    cos: `<div class="botons" style="margin:0 0 30px"><a class="boto ple" href="/?mes=${m}">Mira-les al mapa</a></div>${separa(l)}<h2>Altres mesos</h2>${altresMesos}`,
    compartir: { titol: `Curses trail ${deMes(m)} de 2027`, sota: ['Catalunya', quantes(l.length)], punts: l.map(punt), ...TOT, radi: 7 },
    dades: [molles([maj(MESOS[m - 1]), urlMes(m)])],
  })
}

// --- Privacitat ---
await escriu('/privacitat/', {
  titol: 'Privacitat i galetes · Curses Trail',
  descripcio: 'Quines dades recull cursestrail.cat i com desactivar les estadístiques.',
  index: false,
  cap: '<h1>Privacitat i galetes</h1>',
  compartir: { titol: 'Curses Trail', sota: ['Privacitat i galetes'], punts: [], ...TOT },
  cos: `<div style="max-width:42em"><p>Per fer servir la web no cal registrar-se, i no hi ha publicitat.</p>
<h2>Estadístiques</h2><p>Comptem les visites amb Google Analytics, carregat amb Google Tag Manager. Google rep les pàgines que mires, els enllaços que cliques, el tipus de dispositiu i la ubicació aproximada, i desa al navegador galetes que comencen per <strong>_ga</strong> i duren fins a dos anys. Ho fem servir per saber quines curses i pàgines interessen més.</p><p class="nota">Google pot tractar aquestes dades fora de la Unió Europea. <a href="https://policies.google.com/technologies/partner-sites?hl=ca">Com les fa servir Google</a>.</p>
<div class="botons"><button class="boto ple" id="mesura" type="button">Desactiva les estadístiques</button></div>
<p class="nota">Si les desactives, en aquest navegador no es carregarà res de Google. L'elecció es desa al navegador, no al servidor.</p>
<script>
(function(){var b=document.getElementById('mesura'),no=false;try{no=localStorage.getItem('estadistiques')==='no'}catch(e){}
if(no){b.textContent='Activa les estadístiques';document.cookie.split('; ').forEach(function(g){var n=g.split('=')[0];if(n.indexOf('_ga')===0)['','; domain=.'+location.hostname].forEach(function(d){document.cookie=n+'=; path=/; max-age=0'+d})})}
b.onclick=function(){try{no?localStorage.removeItem('estadistiques'):localStorage.setItem('estadistiques','no')}catch(e){}location.reload()}})()
</script>
<h2>Les teves curses</h2><p>Sense compte, les curses que marques amb el cor es desen només en aquest navegador i no ens arriben.</p>
<h2>Si crees un compte</h2><p>Desem el teu correu, les curses que marques i quan vas entrar l'última vegada. Ho fem servir perquè puguis entrar i trobar les teves curses a tots els dispositius. Les dades són a Supabase, en servidors d'Irlanda. El correu per entrar l'envia Resend, que rep la teva adreça i la pot tractar als Estats Units. No les donem a ningú més. Si actives els avisos, també fem servir el correu per dir-te que s'ha obert la inscripció d'una cursa que tens desada, i apuntem de quines ja t'hem avisat. Els pots desactivar al compte o amb l'enllaç que porta cada avís. Es guarden fins que esborres el compte: ho pots fer tu mateix des de «El meu compte», al peu de la portada, i s'esborra tot a l'instant.</p>
<h2>Registre del servidor</h2><p>Com a qualsevol web, el servidor anota l'adreça IP, l'hora i la pàgina demanada per detectar errors i abusos. Aquests registres s'esborren al cap d'uns quinze dies.</p>
<h2>Mapes</h2><p>En apropar el mapa, el teu navegador demana la foto aèria a l'Institut Cartogràfic i Geològic de Catalunya. Els recorreguts en 3D també demanen el relleu a Terrain Tiles, allotjat a Amazon Web Services. Aquests serveis veuen la teva adreça IP.</p>
<h2>Contacte</h2><p>Per a qualsevol dubte o per exercir els teus drets, <a href="https://github.com/MrDasix/cursestrail.cat/issues">escriu-nos a GitHub</a>. No hi posis dades personals, perquè és públic. També pots reclamar a l'<a href="https://www.aepd.es/">Agència Espanyola de Protecció de Dades</a>.</p></div>`,
})

// --- Inscripcions obertes ---
// Ho llegeix la funció que envia els avisos (supabase/functions/avisos).
const avui = new Date().toISOString().slice(0, 10)
await writeFile(
  new URL('inscripcions.json', DIST),
  JSON.stringify(
    curses
      .filter((c) => c.inscripcio && !(c.data && (c.dataFi ?? c.data) < avui))
      .map((c) => ({ id: c.id, nom: c.nom, quan: c.data ? maj(data(c, true)) : '', lloc: c.lloc, inscripcio: c.inscripcio })),
  ),
)

// --- Portada, sitemap i robots ---
const portada = new URL('index.html', DIST)
let html = await readFile(portada, 'utf8')
const posa = (forat, text) => {
  if (!html.includes(forat)) throw new Error(`A index.html hi falta ${forat}`)
  html = html.replace(forat, () => text)
}
const plega = (t, l) => `<details class="index"><summary>${t}</summary>${l.replace(' class="t"', '')}</details>`
const ambData = curses.filter((c) => c.data).length
posa('<!-- mesura -->', MESURA)
posa('<!-- pagines -->', plega('Curses per mes', altresMesos) + plega('Curses per comarca', altresComarques))
// Sense JavaScript (i per als cercadors que no l'executen), la llista de les curses amb data.
posa('<!-- llista -->', `<noscript><h2>Curses de muntanya de Catalunya amb data del 2027</h2>${llista(ordena(curses.filter((c) => c.data)))}</noscript>`)
const src = demanaImatge('/', { titol: 'Curses trail a Catalunya 2027', sota: [`${curses.length} curses en un mapa`, 'i un calendari'], punts: ordena(curses).map(punt), ...TOT })
posa(
  '<!-- meta -->',
  metaImatge(src, `Mapa de Catalunya amb les ${curses.length} curses de muntanya`) +
    ldjson([
      { '@type': 'WebSite', '@id': `${WEB}/#web`, name: 'Curses Trail', alternateName: 'cursestrail.cat', url: `${WEB}/`, inLanguage: 'ca', description: `Mapa i calendari de ${curses.length} curses de muntanya de Catalunya, ${ambData} amb la data del 2027.` },
    ]),
)
await writeFile(portada, html)
await fesImatges()
await writeFile(new URL('sitemap.xml', DIST), `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.map((u) => `<url><loc>${WEB}${u}</loc></url>`).join('\n')}\n</urlset>\n`)
await writeFile(new URL('robots.txt', DIST), `User-agent: *\nAllow: /\n\nSitemap: ${WEB}/sitemap.xml\n`)
console.log(`${urls.length - 1} pàgines: ${curses.filter(teFitxa).length} curses, ${ambPagina.length} comarques i els mesos`)
