// Afegeix el recorregut d'una cursa a partir del GPX oficial:
//   npm run track -- <id de la cursa> <km> <fitxer.gpx> <adreça pública del GPX>
import { readFile, writeFile, mkdir } from 'node:fs/promises'
import { pathToFileURL } from 'node:url'
import sharp from 'sharp'

const FITXER = new URL('../src/data/curses.json', import.meta.url)
const CARPETA = new URL('../public/tracks/', import.meta.url)

export const llegeixCurses = async () => JSON.parse(await readFile(FITXER, 'utf8'))
export const desaCurses = (cs) => writeFile(FITXER, `[\n${cs.map((c) => `  ${JSON.stringify(c).replace(/":/g, '": ').replace(/,"/g, ', "').replace(/},{/g, '}, {')}`).join(',\n')}\n]\n`)

const R = Math.PI / 180
export function metres(a, b) {
  const h = Math.sin(((b[1] - a[1]) * R) / 2) ** 2 + Math.cos(a[1] * R) * Math.cos(b[1] * R) * Math.sin(((b[0] - a[0]) * R) / 2) ** 2
  return 12742000 * Math.asin(Math.sqrt(h))
}
export const llargada = (t) => t.reduce((s, p, i) => (i ? s + metres(t[i - 1], p) : 0), 0)

/** Retorna cada <trk> o <rte> com una llista de punts [lon, lat, altitud | null]. */
export function llegeixGPX(xml) {
  const blocs = [...xml.matchAll(/<(trk|rte)\b[\s\S]*?<\/\1>/g)].map((m) => m[0])
  return blocs
    .map((b) =>
      [...b.matchAll(/<(trkpt|rtept)\b([^>]*?)(?:\/>|>([\s\S]*?)<\/\1>)/g)].map((m) => {
        const n = (k) => Number(m[2].match(new RegExp(`\\b${k}\\s*=\\s*["']([^"']+)`))?.[1])
        const e = m[3]?.match(/<ele>\s*([-\d.]+)/)?.[1]
        return [n('lon'), n('lat'), e === undefined ? null : Number(e)]
      }),
    )
    .map((t) => t.filter((p) => Number.isFinite(p[0]) && Number.isFinite(p[1])))
    .filter((t) => t.length > 20)
}

/** Douglas-Peucker en metres, sobre el pla. */
function simplifica(t, tol) {
  const kx = 111320 * Math.cos(t[0][1] * R)
  const xy = t.map((p) => [p[0] * kx, p[1] * 110574])
  const queda = new Uint8Array(t.length)
  queda[0] = queda[t.length - 1] = 1
  const pila = [[0, t.length - 1]]
  while (pila.length) {
    const [a, b] = pila.pop()
    const [dx, dy] = [xy[b][0] - xy[a][0], xy[b][1] - xy[a][1]]
    const l2 = dx * dx + dy * dy
    let [pitjor, k] = [0, 0]
    for (let i = a + 1; i < b; i++) {
      const f = l2 ? Math.max(0, Math.min(1, ((xy[i][0] - xy[a][0]) * dx + (xy[i][1] - xy[a][1]) * dy) / l2)) : 0
      const d = Math.hypot(xy[i][0] - xy[a][0] - f * dx, xy[i][1] - xy[a][1] - f * dy)
      if (d > pitjor) [pitjor, k] = [d, i]
    }
    // Es guarda també un punt cada 60 passos perquè el perfil no quedi pla a les rectes.
    if (pitjor > tol || b - a > 60) {
      if (!k) k = (a + b) >> 1
      queda[k] = 1
      pila.push([a, k], [k, b])
    }
  }
  return t.filter((_, i) => queda[i])
}

const tessel = new Map()
async function altitud([lon, lat]) {
  const n = 2 ** 13
  const x = ((lon + 180) / 360) * n
  const y = ((1 - Math.asinh(Math.tan(lat * R)) / Math.PI) / 2) * n
  const clau = `13/${Math.floor(x)}/${Math.floor(y)}`
  if (!tessel.has(clau))
    tessel.set(
      clau,
      fetch(`https://s3.amazonaws.com/elevation-tiles-prod/terrarium/${clau}.png`)
        .then((r) => r.arrayBuffer())
        .then((b) => sharp(Buffer.from(b)).removeAlpha().raw().toBuffer()),
    )
  const px = await tessel.get(clau)
  const i = (Math.floor((y % 1) * 256) * 256 + Math.floor((x % 1) * 256)) * 3
  return px[i] * 256 + px[i + 1] + px[i + 2] / 256 - 32768
}

export async function desaTrack(curses, id, km, t, web) {
  const c = curses.find((x) => x.id === id)
  const d = c?.distancies.find((x) => x.km === km)
  if (!d) throw new Error(`No hi ha cap distància de ${km} km a «${id}»`)
  const senseAlt = t.filter((p) => !p[2]).length > t.length / 10
  let net = simplifica(t, t.length > 8000 ? 6 : 4)
  if (senseAlt) for (const p of net) p[2] = await altitud(p)
  net = net.map(([x, y, z]) => [+x.toFixed(5), +y.toFixed(5), Math.round(z)])
  await mkdir(CARPETA, { recursive: true })
  d.track = `${id}-${String(km).replace('.', '_')}`
  d.trackWeb = web
  await writeFile(new URL(`${d.track}.json`, CARPETA), JSON.stringify(net))
  return net.length
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [id, km, fitxer, web] = process.argv.slice(2)
  if (!/^https?:/.test(web ?? '')) {
    console.error('Ús: npm run track -- <id> <km> <fitxer.gpx> <adreça pública del GPX>')
    process.exit(1)
  }
  const curses = await llegeixCurses()
  const [t] = llegeixGPX(await readFile(fitxer, 'utf8')).sort((a, b) => llargada(b) - llargada(a))
  if (!t) throw new Error('El fitxer no té cap recorregut')
  const n = await desaTrack(curses, id, Number(km), t, web)
  await desaCurses(curses)
  console.log(`${(llargada(t) / 1000).toFixed(1)} km, ${n} punts desats`)
}
