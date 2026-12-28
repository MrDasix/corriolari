// Imatges de 1200 × 630 per compartir cada pàgina: la foto aèria, els punts de les curses i el títol.
import { fileURLToPath } from 'node:url'
import { Resvg } from '@resvg/resvg-js'
import sharp from 'sharp'

const ruta = (f) => fileURLToPath(new URL(f, import.meta.url))
const LLETRA = { fontFiles: [ruta('fonts/HankenGrotesk-500.ttf'), ruta('fonts/HankenGrotesk-800.ttf')], loadSystemFonts: false, defaultFontFamily: 'Hanken Grotesk' }
const [W, H] = [1200, 630]
const NIT = '#0d2230'
const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;')
const text = (t, x, y, mida, gruix) => `<text x="${x}" y="${y}" font-family="Hanken Grotesk" font-size="${mida}" font-weight="${gruix}" letter-spacing="${gruix > 600 ? -mida * 0.035 : 0}" fill="#fff">${esc(t)}</text>`
const svg = (cos) => new Resvg(`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}">${cos}</svg>`, { font: LLETRA })
const ample = (t, mida, gruix) => svg(text(t, 0, 200, mida, gruix)).getBBox()?.width ?? 0

/** Parteix el títol en línies i l'encongeix fins que hi cap. */
function lletreja(titol, max) {
  for (const mida of [92, 80, 70, 60, 52]) {
    const linies = ['']
    for (const mot of titol.split(' ')) {
      const prova = `${linies.at(-1)} ${mot}`.trim()
      if (ample(prova, mida, 800) <= max || !linies.at(-1)) linies[linies.length - 1] = prova
      else linies.push(mot)
    }
    if (linies.length <= 3 && linies.every((l) => ample(l, mida, 800) <= max)) return { mida, linies }
    if (mida === 52) return { mida, linies: linies.slice(0, 4) }
  }
}

const foto = sharp(ruta('../public/orto.webp'))
const mides = new Map()
const aMida = (z) => {
  if (!mides.has(z)) mides.set(z, foto.clone().resize(z, z).removeAlpha().raw().toBuffer({ resolveWithObject: true }))
  return mides.get(z)
}

/**
 * `punts`: [x, y, color] amb x i y en % de la foto. `centre`: el punt de la foto que ha de quedar a la dreta.
 * `z`: amplada en píxels de la foto sencera.
 */
export async function imatge({ titol, sota, punts, centre, z, radi, sobre = [860, 315], max = 640 }) {
  const { data, info } = await aMida(z)
  const [dx, dy] = [Math.round(sobre[0] - (centre[0] / 100) * z), Math.round(sobre[1] - (centre[1] / 100) * z)]
  const [x0, y0] = [Math.max(0, -dx), Math.max(0, -dy)]
  const [w, h] = [Math.min(z, W - dx) - x0, Math.min(z, H - dy) - y0]
  const tros = await sharp(data, { raw: info }).extract({ left: x0, top: y0, width: w, height: h }).png({ compressionLevel: 0 }).toBuffer()
  const { mida, linies } = lletreja(titol, max)
  const alt = mida * 1.03
  const base = H - 64 - (sota.length - 1) * 42
  const cos =
    `<defs><linearGradient id="g"><stop offset=".3" stop-color="${NIT}"/><stop offset=".68" stop-color="${NIT}" stop-opacity="0"/></linearGradient></defs><rect width="${W}" height="${H}" fill="url(#g)"/>` +
    punts.map(([x, y, c]) => `<circle cx="${dx + (x / 100) * z}" cy="${dy + (y / 100) * z}" r="${radi}" fill="${c}" stroke="#0b1714" stroke-width="${radi * 0.3}"/>`).join('') +
    (punts.length === 1 ? `<circle cx="${dx + (punts[0][0] / 100) * z}" cy="${dy + (punts[0][1] / 100) * z}" r="${radi * 1.4}" fill="none" stroke="#fff" stroke-width="5"/>` : '') +
    text('cursestrail.cat', 64, 92, 34, 800) +
    linies.map((l, i) => text(l, 64, base - 62 - (linies.length - 1 - i) * alt, mida, 800)).join('') +
    sota.map((l, i) => text(l, 64, base + i * 42, 32, 500)).join('')
  return sharp({ create: { width: W, height: H, channels: 3, background: NIT } })
    .composite([{ input: tros, left: Math.max(0, dx), top: Math.max(0, dy) }, { input: svg(cos).render().asPng() }])
    .jpeg({ quality: 82, mozjpeg: true })
    .toBuffer()
}
