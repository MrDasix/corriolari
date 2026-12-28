// Genera els fitxers del mapa: límits de comarca (ICGC) i foto aèria.
// Només cal tornar-lo a executar si es vol canviar l'aspecte de la foto: npm run map
import { writeFile } from 'node:fs/promises'
import sharp from 'sharp'

const ICGC =
  'https://datacloud.icgc.cat/datacloud/divisions-administratives/json_unzip/divisions-administratives-v2r2-comarques-1000000-20260120.json'
const TILES = 'https://geoserveis.icgc.cat/servei/catalunya/mapa-base/wmts/orto/MON3857NW'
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

// --- Foto aèria ---
// Tessel·les de l'ICGC cosides. Fora de Catalunya es fon amb el fons, amb un halo suau a la costa.
const [x0, x1] = [Math.floor(lonToX(BOX.oest)), Math.floor(lonToX(BOX.est))]
const [y0, y1] = [Math.floor(latToY(BOX.nord)), Math.floor(latToY(BOX.sud))]
const W = (x1 - x0 + 1) * 256
const H = (y1 - y0 + 1) * 256
const COSTAT = 2000
const FONS = [13, 34, 48]
const feines = []
const peces = []
for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) feines.push([x, y])
await Promise.all(
  Array.from({ length: 10 }, async () => {
    for (let t; (t = feines.pop()); ) {
      const [x, y] = t
      const r = await fetch(`${TILES}/${Z}/${x}/${y}.png`)
      if (r.ok) peces.push({ input: Buffer.from(await r.arrayBuffer()), left: (x - x0) * 256, top: (y - y0) * 256 })
    }
  }),
)
const cosida = await sharp({ create: { width: W, height: H, channels: 3, background: '#0d2230' } }).composite(peces).png().toBuffer()
const foto = await sharp(cosida).resize(COSTAT, COSTAT).modulate({ brightness: 1.12, saturation: 0.95 }).removeAlpha().raw().toBuffer()
const cami = comarques
  .flatMap((f) => f.geometry.coordinates.flat())
  .map((r) => `M${r.map(([lon, lat]) => `${((lonToX(lon) - x0) * 256).toFixed(1)},${((latToY(lat) - y0) * 256).toFixed(1)}`).join('L')}Z`)
  .join('')
const mascara = (vora, difumina) =>
  sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${COSTAT}" height="${COSTAT}" viewBox="0 0 ${W} ${H}"><rect width="100%" height="100%"/><path d="${cami}" fill="#fff" stroke="#fff" stroke-width="${vora}"/></svg>`))
    .greyscale().blur(difumina).raw().toBuffer()
const [terra, halo] = [await mascara(6, 1.2), await mascara(40, 38)]
for (let i = 0; i < COSTAT * COSTAT; i++) {
  const a = terra[i] / 255
  for (let c = 0; c < 3; c++) foto[i * 3 + c] = foto[i * 3 + c] * a + (FONS[c] + (halo[i] / 255) * [12, 34, 44][c]) * (1 - a)
}
await sharp(foto, { raw: { width: COSTAT, height: COSTAT, channels: 3 } }).webp({ quality: 68 }).toFile('public/orto.webp')
await writeFile('src/data/caixa.json', JSON.stringify({ oest: xToLon(x0), est: xToLon(x1 + 1), nord: yToLat(y0), sud: yToLat(y1 + 1), x0, y0, z: Z, tessel: x1 - x0 + 1 }))
console.log('foto', COSTAT)
