// Genera els fitxers del mapa: límits de comarca (ICGC) i relleu ombrejat (Terrain Tiles).
// Només cal tornar-lo a executar si es vol canviar l'aspecte del relleu: npm run map
import { writeFile } from 'node:fs/promises'
import sharp from 'sharp'

const ICGC =
  'https://datacloud.icgc.cat/datacloud/divisions-administratives/json_unzip/divisions-administratives-v2r2-comarques-1000000-20260120.json'
const TILES = 'https://s3.amazonaws.com/elevation-tiles-prod/terrarium'
const Z = 10
const N = 2 ** Z
const BOX = { oest: 0.1, est: 3.38, nord: 42.92, sud: 40.48 }

const lonToX = (lon) => ((lon + 180) / 360) * N
const latToY = (lat) => {
  const r = (lat * Math.PI) / 180
  return ((1 - Math.asinh(Math.tan(r)) / Math.PI) / 2) * N
}
const xToLon = (x) => (x / N) * 360 - 180
const yToLat = (y) => (Math.atan(Math.sinh(Math.PI * (1 - (2 * y) / N))) * 180) / Math.PI

// --- Comarques ---
// Arrodonir i treure punts repetits aprima el fitxer sense obrir forats entre veïnes.
const arrodoneix = (poli) =>
  poli
    .map((r) => r.map(([x, y]) => [+x.toFixed(3), +y.toFixed(3)]).filter((p, i, a) => !i || p[0] !== a[i - 1][0] || p[1] !== a[i - 1][1]))
    .filter((r) => r.length > 3)
const geo = await (await fetch(ICGC)).json()
// d3-geo vol els anells exteriors en sentit horari; GeoJSON els dona al revés.
const area = (r) => r.reduce((s, [x, y], i) => { const [a, b] = r[(i + 1) % r.length]; return s + x * b - a * y }, 0)
const orienta = (p) => p.map((r, i) => (area(r) > 0 === (i === 0) ? [...r].reverse() : r))
const comarques = geo.features.map((f) => {
  const polis = f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.coordinates
  return {
    type: 'Feature',
    properties: { nom: f.properties.NOMCOMAR.replace(/^.*\bAran$/, 'Aran') },
    geometry: { type: 'MultiPolygon', coordinates: polis.map((p) => orienta(arrodoneix(p))).filter((p) => p.length) },
  }
})
await writeFile('src/data/comarques.json', JSON.stringify({ type: 'FeatureCollection', features: comarques }))
console.log(comarques.length, 'comarques')

// --- Relleu ---
const [x0, x1] = [Math.floor(lonToX(BOX.oest)), Math.floor(lonToX(BOX.est))]
const [y0, y1] = [Math.floor(latToY(BOX.nord)), Math.floor(latToY(BOX.sud))]
const W = (x1 - x0 + 1) * 256
const H = (y1 - y0 + 1) * 256
const alt = new Float32Array(W * H)
const feines = []
for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) feines.push([x, y])
await Promise.all(
  Array.from({ length: 12 }, async () => {
    for (let t; (t = feines.pop()); ) {
      const [x, y] = t
      const r = await fetch(`${TILES}/${Z}/${x}/${y}.png`)
      if (!r.ok) throw new Error(`Tessel·la ${x}/${y}: ${r.status}`)
      const px = await sharp(Buffer.from(await r.arrayBuffer())).removeAlpha().raw().toBuffer()
      for (let j = 0; j < 256; j++)
        for (let i = 0; i < 256; i++) {
          const k = (j * 256 + i) * 3
          alt[((y - y0) * 256 + j) * W + (x - x0) * 256 + i] = px[k] * 256 + px[k + 1] + px[k + 2] / 256 - 32768
        }
    }
  }),
)

const RAMPA = [
  [0, [231, 236, 222]],
  [300, [221, 229, 208]],
  [800, [205, 216, 188]],
  [1400, [205, 205, 178]],
  [2000, [220, 214, 197]],
  [2600, [240, 238, 232]],
  [3200, [255, 255, 255]],
]
const color = (h) => {
  const i = Math.max(0, RAMPA.findIndex(([a]) => a >= h) - 1)
  const [[a, ca], [b, cb]] = [RAMPA[i], RAMPA[i + 1] ?? RAMPA[i]]
  const t = Math.min(1, Math.max(0, (h - a) / (b - a || 1)))
  return ca.map((v, k) => v + (cb[k] - v) * t)
}
const metres = (40075016 * Math.cos((41.7 * Math.PI) / 180)) / (N * 256)
const out = Buffer.alloc(W * H * 3)
const az = (315 * Math.PI) / 180
const el = (45 * Math.PI) / 180
for (let y = 0; y < H; y++)
  for (let x = 0; x < W; x++) {
    const at = (i, j) => alt[Math.min(H - 1, Math.max(0, j)) * W + Math.min(W - 1, Math.max(0, i))]
    const dx = ((at(x + 1, y) - at(x - 1, y)) / (2 * metres)) * 1.6
    const dy = ((at(x, y + 1) - at(x, y - 1)) / (2 * metres)) * 1.6
    const n = Math.hypot(dx, dy, 1)
    const llum = (-dx * Math.sin(az) * Math.cos(el) + dy * Math.cos(az) * Math.cos(el) + Math.sin(el)) / n
    const f = 0.42 + 0.82 * Math.max(0, llum)
    const c = color(at(x, y))
    for (let k = 0; k < 3; k++) out[(y * W + x) * 3 + k] = Math.min(255, c[k] * f)
  }
await sharp(out, { raw: { width: W, height: H, channels: 3 } }).webp({ quality: 72 }).toFile('public/relleu.webp')
await writeFile(
  'src/data/relleu.json',
  JSON.stringify({ oest: xToLon(x0), est: xToLon(x1 + 1), nord: yToLat(y0), sud: yToLat(y1 + 1), W, H }),
)
console.log('relleu', W, H)
