import type { Cursa } from './dades'
import { num } from './dades'

const compacta = (iso: string) => iso.replaceAll('-', '')
/** Als calendaris, el final d'un esdeveniment de dia sencer és l'endemà. */
function endema(iso: string) {
  const d = new Date(`${iso}T12:00:00Z`)
  d.setUTCDate(d.getUTCDate() + 1)
  return compacta(d.toISOString().slice(0, 10))
}

function dades(c: Cursa) {
  const distancies = c.distancies.map((d) => `${num(d.km)} km`).join(', ')
  const text = [distancies, c.web && `Web: ${c.web}`, c.inscripcio && `Inscripció: ${c.inscripcio}`, "Confirma la data al web de la cursa abans d'anar-hi."]
  return {
    titol: c.nom,
    lloc: `${c.lloc}, ${c.comarca}, Catalunya`,
    text: text.filter(Boolean).join('\n'),
    inici: compacta(c.data!),
    fi: endema(c.dataFi ?? c.data!),
  }
}

export function ics(c: Cursa) {
  const d = dades(c)
  const net = (s: string) => s.replace(/[\\;,]/g, '\\$&').replace(/\n/g, '\\n')
  const linies = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Curses Trail//cursestrail.cat//CA',
    'BEGIN:VEVENT',
    `UID:${c.id}-${d.inici.slice(0, 4)}@cursestrail.cat`,
    `DTSTAMP:${new Date().toISOString().replace(/[-:]|\.\d+/g, '')}`,
    `DTSTART;VALUE=DATE:${d.inici}`,
    `DTEND;VALUE=DATE:${d.fi}`,
    `SUMMARY:${net(d.titol)}`,
    `LOCATION:${net(d.lloc)}`,
    `DESCRIPTION:${net(d.text)}`,
    'BEGIN:VALARM',
    'ACTION:DISPLAY',
    `DESCRIPTION:${net(d.titol)}`,
    'TRIGGER:-P7D',
    'END:VALARM',
    'END:VEVENT',
    'END:VCALENDAR',
  ]
  // El format demana línies de 75 bytes com a molt; amb 35 caràcters hi caben sempre els accents.
  return linies.map((l) => l.match(/.{1,35}/gu)!.join('\r\n ')).join('\r\n') + '\r\n'
}

/** A l'Android els fitxers .ics sovint no s'obren bé: s'hi va per l'enllaç de Google Calendar. */
export function afegeixAlCalendari(c: Cursa) {
  if (/Android/.test(navigator.userAgent)) {
    const d = dades(c)
    const p = new URLSearchParams({ action: 'TEMPLATE', text: d.titol, dates: `${d.inici}/${d.fi}`, location: d.lloc, details: d.text })
    window.open(`https://calendar.google.com/calendar/render?${p}`, '_blank', 'noopener')
    return
  }
  const url = URL.createObjectURL(new Blob([ics(c)], { type: 'text/calendar;charset=utf-8' }))
  const a = document.createElement('a')
  a.href = url
  a.download = `${c.id}.ics`
  document.body.append(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 60_000)
}
