// Comprova src/data/curses.json abans de publicar. S'executa amb cada build i a cada pull request.
import { existsSync } from 'node:fs'
import { readFile } from 'node:fs/promises'

const llegeix = async (f) => JSON.parse(await readFile(new URL(`../src/data/${f}`, import.meta.url)))
const curses = await llegeix('curses.json')
const comarques = new Set((await llegeix('comarques.json')).features.map((f) => f.properties.nom))
const errors = []
const ids = new Set()
const esData = (s) => /^\d{4}-\d{2}-\d{2}$/.test(s) && new Date(`${s}T00:00:00Z`).toISOString().startsWith(s)

// Llistats d'altres webs: no serveixen per informar-se d'una cursa ni per inscriure-s'hi.
const LLISTATS = /reko-app\.com|trailruntemple\.com|rockrunners\.es|ultrescatalunya\.com|curses\.cat\/calendari/

for (const c of curses) {
  const mal = (t) => errors.push(`${c.id ?? c.nom}: ${t}`)
  for (const k of ['id', 'nom', 'lloc', 'municipi', 'comarca', 'zona', 'font']) if (typeof c[k] !== 'string' || !c[k]) mal(`falta «${k}»`)
  if (ids.has(c.id)) mal('id repetit')
  ids.add(c.id)
  if (!/^[a-z0-9-]+$/.test(c.id)) mal('l’id només pot tenir minúscules, xifres i guions')
  if (!comarques.has(c.comarca)) mal(`la comarca «${c.comarca}» no existeix`)
  if (!(c.lon > 0.1 && c.lon < 3.4 && c.lat > 40.4 && c.lat < 42.95)) mal('les coordenades cauen fora de Catalunya')
  if (!(Number.isInteger(c.mes) && c.mes >= 1 && c.mes <= 12)) mal('mes incorrecte')
  if (c.data) {
    if (!esData(c.data) || !c.data.startsWith('2027')) mal(`data incorrecta: ${c.data}`)
    else if (Number(c.data.slice(5, 7)) !== c.mes) mal('el mes no coincideix amb la data')
  }
  if (c.dataFi && (!esData(c.dataFi) || !(c.dataFi > c.data))) mal('dataFi ha de ser posterior a data')
  if (c.web && !/^https?:\/\//.test(c.web)) mal('el web ha de començar per http')
  if (c.inscripcio && !/^https?:\/\//.test(c.inscripcio)) mal('la inscripció ha de començar per http')
  for (const k of ['web', 'inscripcio']) if (LLISTATS.test(c[k] ?? '')) mal(`«${k}» porta a un llistat, no a la cursa: ${c[k]}`)
  if (!Array.isArray(c.distancies)) mal('falten les distàncies')
  else for (const d of c.distancies) {
      if (!(d.km > 0)) mal('distància incorrecta')
      if (d.wikiloc && !/^https:\/\/([a-z]+\.)?wikiloc\.com\//.test(d.wikiloc)) mal('wikiloc ha de ser un enllaç de wikiloc.com')
      if (d.trackWeb && !/^https?:\/\//.test(d.trackWeb)) mal('trackWeb ha de començar per http')
      if (d.track && !existsSync(new URL(`../public/tracks/${d.track}.json`, import.meta.url))) mal(`falta public/tracks/${d.track}.json`)
    }
}
if (errors.length) {
  console.error(errors.join('\n'))
  process.exit(1)
}
console.log(`${curses.length} curses correctes, ${curses.filter((c) => c.data).length} amb data`)
