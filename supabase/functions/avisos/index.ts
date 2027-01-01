// Avisa per correu qui té desada una cursa quan se n'obre la inscripció.
//   POST amb la capçalera x-clau → mira què hi ha de nou i envia els correus (ho fa el cron).
//   POST ?baixa=<codi>           → deixa d'enviar avisos a qui té aquest codi.
// Secrets: RESEND_CLAU i AVISOS_CLAU.
const WEB = 'https://cursestrail.cat'
const API = Deno.env.get('SUPABASE_URL')!
const SERVEI = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
const CORS = { 'access-control-allow-origin': WEB, 'access-control-allow-methods': 'POST' }

interface Cursa { id: string; nom: string; quan: string; lloc: string; inscripcio: string }
interface Pendent { usuari: string; correu: string; baixa: string; curses: string[] }

const bd = (cami: string, method: string, cos?: unknown) =>
  fetch(`${API}/rest/v1/${cami}`, {
    method,
    headers: { apikey: SERVEI, authorization: `Bearer ${SERVEI}`, 'content-type': 'application/json' },
    body: cos ? JSON.stringify(cos) : undefined,
  })

const h = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!)
const resum = async (s: string) => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)))].map((b) => b.toString(16).padStart(2, '0')).join('')

function correu(curses: Cursa[], baixa: string) {
  const una = curses.length === 1
  const intro = una ? "S'ha obert la inscripció d'una cursa que tens desada:" : "S'ha obert la inscripció d'unes curses que tens desades:"
  const consell = "Mira els terminis i les places a la pàgina d'inscripció."
  const peu = 'Reps aquest correu perquè vas activar els avisos a Curses Trail.'
  const surt = `${WEB}/#baixa=${baixa}`
  const sota = (c: Cursa) => [c.quan, c.lloc].filter(Boolean).join(' · ')
  return {
    subject: una ? `Inscripció oberta: ${curses[0].nom}` : `Inscripció oberta a ${curses.length} curses que tens desades`,
    text: `${intro}\n\n${curses.map((c) => `${c.nom}\n${sota(c)}\n${c.inscripcio}`).join('\n\n')}\n\n${consell}\n\n${peu}\nNo vull més avisos: ${surt}\n`,
    html: `<div lang="ca" style="max-width:480px;font:16px/1.5 system-ui,-apple-system,'Segoe UI',sans-serif;color:#12201c">
<p style="margin:0 0 20px;font-size:22px;font-weight:800">Curses Trail</p>
<p style="margin:0 0 24px">${intro}</p>
${curses
  .map(
    (c) => `<p style="margin:0 0 12px"><a href="${WEB}/?cursa=${c.id}" style="color:#12201c;font-size:19px;font-weight:700">${h(c.nom)}</a><br>${h(sota(c))}</p>
<p style="margin:0 0 28px"><a href="${h(c.inscripcio)}" style="display:inline-block;padding:12px 26px;border-radius:99px;background:#12201c;color:#ffffff;font-weight:650;text-decoration:none">Inscripció</a></p>`,
  )
  .join('\n')}
<p style="margin:0 0 24px">${consell}</p>
<p style="margin:0;font-size:14px;color:#5a6963">${peu} <a href="${surt}" style="color:#5a6963">No vull més avisos</a></p>
</div>`,
  }
}

async function avisa() {
  const r = await fetch(`${WEB}/inscripcions.json`, { headers: { 'cache-control': 'no-cache' } })
  if (!r.ok) throw new Error(`inscripcions.json: ${r.status}`)
  const obertes = new Map(
    ((await r.json()) as Cursa[]).filter((c) => /^[a-z0-9-]{1,100}$/.test(c.id) && /^https?:\/\//.test(c.inscripcio)).map((c) => [c.id, c]),
  )
  if (!obertes.size) throw new Error('inscripcions.json no porta cap cursa')

  const q = await bd('rpc/avisos_pendents', 'POST', { obertes: [...obertes.keys()] })
  if (!q.ok) throw new Error(`avisos_pendents: ${q.status} ${await q.text()}`)
  const pendents = (await q.json()) as Pendent[]

  let enviats = 0
  const errors: string[] = []
  for (const p of pendents) {
    const baixa = `${API}/functions/v1/avisos?baixa=${p.baixa}`
    const e = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        authorization: `Bearer ${Deno.env.get('RESEND_CLAU')}`,
        'content-type': 'application/json',
        // Si no s'arriba a apuntar l'enviament, el segon intent no envia el correu dues vegades.
        'idempotency-key': await resum(`${p.usuari} ${p.curses.join(' ')}`),
      },
      body: JSON.stringify({
        from: 'Curses Trail <avisos@hola.cursestrail.cat>',
        to: [p.correu],
        ...correu(p.curses.map((id) => obertes.get(id)!), p.baixa),
        headers: { 'List-Unsubscribe': `<${baixa}>`, 'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click' },
      }),
    })
    if (e.ok) {
      const f = await bd('rpc/avisos_fets', 'POST', { qui: p.usuari, quines: p.curses })
      if (!f.ok) errors.push(`avisos_fets: ${f.status}`)
      enviats++
    } else {
      // Sense adreces als registres: n'hi ha prou amb el codi i el tipus d'error.
      errors.push(`Resend: ${e.status} ${((await e.json().catch(() => ({}))) as { name?: string }).name ?? ''}`)
      if (e.status === 401 || e.status === 403 || e.status === 429) break
    }
    await new Promise((f) => setTimeout(f, 600))
  }
  if (errors.length) console.error(errors.join('\n'))
  return { obertes: obertes.size, pendents: pendents.length, enviats, errors }
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response(null, { headers: CORS })
  const codi = new URL(req.url).searchParams.get('baixa')
  if (req.method !== 'POST') return codi ? Response.redirect(WEB, 303) : new Response(null, { status: 405 })

  if (codi !== null) {
    if (!/^[0-9a-f-]{36}$/.test(codi)) return new Response(null, { status: 400, headers: CORS })
    const r = await bd(`avisos?baixa=eq.${codi}`, 'DELETE')
    return new Response(null, { status: r.ok ? 204 : 500, headers: CORS })
  }

  const clau = Deno.env.get('AVISOS_CLAU')
  if (!clau || (await resum(req.headers.get('x-clau') ?? '')) !== (await resum(clau))) return new Response(null, { status: 401 })
  try {
    const fet = await avisa()
    return Response.json(fet, { status: fet.errors.length ? 500 : 200 })
  } catch (e) {
    console.error(e)
    return Response.json({ error: String(e) }, { status: 500 })
  }
})
