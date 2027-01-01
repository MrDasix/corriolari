import { createClient, type AuthError } from '@supabase/supabase-js'
import { enCanviar, posaPreferits, preferits } from './preferits'

// La clau és pública: el que protegeix les dades són les regles de supabase/migrations.
const API = 'https://bnukslavwrwpbnxmxwsq.supabase.co'
const bd = createClient(API, 'sb_publishable_gPLT-JjKUJkWbFao8ogGGQ_24uAWEVr', {
  auth: { detectSessionInUrl: false, storageKey: 'compte' },
})

// Fora de la crida: dins d'aquest avís, Supabase encara no ha acabat de desar la sessió.
bd.auth.onAuthStateChange(() => void setTimeout(() => document.dispatchEvent(new Event('compte'))))

/** El que hi ha desat al compte, segons l'última resposta. `null` si no s'ha entrat. */
let remot: Set<string> | null = null
let cua = Promise.resolve()

async function baixa() {
  const { data, error } = await bd.from('preferits').select('cursa')
  if (error) throw error
  return new Set(data.map((x) => x.cursa as string))
}
const afegeix = (l: string[]) => bd.from('preferits').upsert(l.map((cursa) => ({ cursa })), { onConflict: 'usuari,cursa', ignoreDuplicates: true })

/** Porta al compte el que ha canviat en aquest navegador. */
async function puja() {
  if (!remot) return
  const ara = new Set(preferits())
  const noves = [...ara].filter((x) => !remot!.has(x))
  const tretes = [...remot].filter((x) => !ara.has(x))
  if (noves.length) {
    const { error } = await afegeix(noves)
    if (error) throw error
  }
  if (tretes.length) {
    const { error } = await bd.from('preferits').delete().in('cursa', tretes)
    if (error) throw error
  }
  remot = ara
}
enCanviar(() => {
  cua = cua.then(puja).catch(() => avisa('No s’ha pogut desar al compte. Ho tornarem a provar amb el pròxim canvi.'))
})

/** `ajunta`: en entrar, el que hi havia al navegador s'afegeix al compte. Després mana el compte. */
async function sincronitza(ajunta: boolean) {
  const abans = new Set(preferits())
  const alCompte = await baixa()
  const ara = preferits()
  const tot = new Set(alCompte)
  for (const x of ara) if (ajunta || !abans.has(x)) tot.add(x)
  for (const x of abans) if (!ara.has(x)) tot.delete(x)
  remot = alCompte
  posaPreferits(tot)
  await cua
}

export async function arrenca() {
  const { data } = await bd.auth.getSession()
  if (data.session) await sincronitza(false).catch(() => {})
}

// --- Avisos per correu ---
/** Aquest navegador ha demanat un enllaç per entrar. */
const ESPERA = 'esperaEnllac'
/** Ha demanat avisos abans d'entrar: s'activen quan entri en aquest navegador. */
const INTENCIO = 'vullAvisos'

async function teAvisos() {
  const { data, error } = await bd.from('avisos').select('usuari').maybeSingle()
  if (error) throw error
  return !!data
}
async function posaAvisos(si: boolean) {
  const { data } = await bd.auth.getSession()
  const usuari = data.session?.user.id
  const { error } = si ? await bd.from('avisos').insert({ usuari }) : await bd.from('avisos').delete().eq('usuari', usuari)
  // 23505: ja els tenia activats.
  if (error && error.code !== '23505') throw error
}

// --- Finestra ---
const d = document.createElement('dialog')
d.className = 'compte'
d.setAttribute('aria-labelledby', 'compteTitol')
document.body.append(d)
d.addEventListener('click', (e) => {
  if (e.target === d || (e.target as HTMLElement).closest('.tanca')) d.close()
})

function posa(titol: string, cos: string) {
  d.innerHTML = `<button type="button" class="tanca" aria-label="Tanca">×</button><h2 id="compteTitol">${titol}</h2>${cos}<p class="avis" role="alert"></p>`
  if (!d.open) d.showModal()
}
function avisa(text: string) {
  const p = d.querySelector('.avis')
  if (p) p.textContent = text
}
function motiu(e: AuthError | Error) {
  const codi = 'code' in e ? e.code : ''
  if (codi === 'otp_expired') return 'L’enllaç o el codi ha caducat o ja s’ha fet servir. Demana’n un de nou.'
  if (codi === 'over_email_send_rate_limit' || codi === 'over_request_rate_limit') return 'S’han demanat massa correus seguits. Espera un minut i torna-ho a provar.'
  if (codi === 'email_address_invalid' || codi === 'validation_failed') return 'Aquesta adreça no sembla correcta. Revisa-la.'
  return 'No ha funcionat. Mira la connexió i torna-ho a provar.'
}

/** Executa l'acció amb el botó aturat i en mostra l'error, si n'hi ha. */
async function fes(boto: HTMLButtonElement, accio: () => Promise<unknown>) {
  boto.disabled = true
  avisa('')
  try {
    await accio()
  } catch (e) {
    avisa(motiu(e as Error))
  }
  boto.disabled = false
}
const envia = (f: (boto: HTMLButtonElement) => Promise<unknown>) =>
  d.querySelector('form')!.addEventListener('submit', (e) => {
    e.preventDefault()
    const b = d.querySelector<HTMLButtonElement>('form .ple')!
    void fes(b, () => f(b))
  })

async function verifica(p: Parameters<typeof bd.auth.verifyOtp>[0]) {
  const { error } = await bd.auth.verifyOtp(p)
  if (error) throw error
  await sincronitza(true)
  if (localStorage.getItem(INTENCIO)) {
    await posaAvisos(true)
    localStorage.removeItem(INTENCIO)
  }
  await obreCompte()
}

const AVANTATGES = `<p>Amb un compte pots:</p><ul>
<li>Tenir les curses desades al mòbil i a l’ordinador.</li>
<li>Rebre un correu quan s’obri la inscripció d’una cursa que has desat.</li>
<li>No perdre-les si canvies de telèfon o esborres les dades del navegador.</li>
</ul>`

function demanaCorreu() {
  const avisos = localStorage.getItem(INTENCIO)
  posa(
    avisos ? 'T’avisem per correu' : 'Entra o crea un compte',
    `${avisos ? '<p>Quan trobem oberta la inscripció d’una cursa que tens desada, t’escrivim. Entra per activar-ho.</p>' : AVANTATGES}<p>T’enviem un enllaç per entrar. No cal contrasenya i és gratis.</p>
<form><label>Correu electrònic<input type="email" name="correu" autocomplete="email" required /></label>
<button class="boto ple">Envia’m l’enllaç</button></form>
<p class="nota">Només el fem servir per entrar i per als avisos que activis. <a href="/privacitat/">Privacitat</a></p>`,
  )
  const camp = d.querySelector('input')!
  camp.focus()
  envia(async () => {
    const email = camp.value.trim()
    const { error } = await bd.auth.signInWithOtp({ email })
    if (error) throw error
    localStorage.setItem(ESPERA, '1')
    demanaCodi(email)
  })
}

function demanaCodi(email: string) {
  posa(
    'Mira el correu',
    `<p>L’hem enviat a <strong></strong>. Prem l’enllaç, o escriu aquí el codi de sis xifres.</p>
<form><label>Codi<input name="codi" inputmode="numeric" autocomplete="one-time-code" pattern="\\s*[0-9]{3}\\s*[0-9]{3}\\s*" required /></label>
<button class="boto ple">Entra</button></form>
<p class="nota">Si no arriba, mira el correu brossa. <button type="button" class="enllac">Canvia l’adreça</button></p>`,
  )
  d.querySelector('strong')!.textContent = email
  d.querySelector('.enllac')!.addEventListener('click', demanaCorreu)
  const camp = d.querySelector('input')!
  camp.focus()
  envia(() => verifica({ email, token: camp.value.replace(/\s/g, ''), type: 'email' }))
}

/**
 * Ve de l'enllaç del correu. Si l'ha demanat aquest navegador, entra sense preguntar. Si no, demana un clic,
 * perquè els antivirus que visiten els enllaços no el gastin i ningú no entri sense voler al compte d'un altre.
 */
export function confirma(token_hash: string) {
  posa('Entra a Curses Trail', '<p>Un últim pas per obrir el teu compte en aquest navegador.</p><form><button class="boto ple">Entra</button></form>')
  envia(async () => {
    try {
      await verifica({ token_hash, type: 'email' })
    } catch (e) {
      demanaCorreu()
      throw e
    } finally {
      localStorage.removeItem(ESPERA)
    }
  })
  if (localStorage.getItem(ESPERA)) d.querySelector('form')!.requestSubmit()
}

/** Activa els avisos, i abans fa entrar si cal. */
export async function obreAvisos() {
  const { data } = await bd.auth.getSession()
  if (!data.session) {
    localStorage.setItem(INTENCIO, '1')
    return demanaCorreu()
  }
  await cua
  await posaAvisos(true)
  await obreCompte()
}

/** Ve de l'enllaç d'un avís. Funciona sense entrar: el codi ja diu de qui és. */
export function confirmaBaixa(codi: string) {
  posa('Avisos per correu', '<p>Vols deixar de rebre avisos quan s’obrin inscripcions? El compte i les curses desades es queden igual.</p><form><button class="boto ple">No m’avisis més</button></form>')
  envia(async () => {
    const r = await fetch(`${API}/functions/v1/avisos?baixa=${encodeURIComponent(codi)}`, { method: 'POST' })
    if (!r.ok) throw new Error(String(r.status))
    posa('Fet', '<p>No t’enviarem més avisos. Si canvies d’idea, els pots tornar a activar des d’«El meu compte».</p>')
  })
}

export async function obreCompte() {
  const { data } = await bd.auth.getSession()
  if (!data.session) {
    localStorage.removeItem(INTENCIO)
    return demanaCorreu()
  }
  posa(
    'El teu compte',
    `<p>Has entrat com a <strong></strong>. Les curses que desis es veuran a tots els dispositius on entris.</p>
<label class="tria"><input type="checkbox" disabled /><span>Avisa’m per correu quan s’obri la inscripció d’una cursa desada</span></label>
<div class="accions"><button type="button" class="boto ple surt">Surt</button><button type="button" class="boto esborra">Esborra el compte</button></div>`,
  )
  d.querySelector('strong')!.textContent = data.session.user.email ?? ''
  const tria = d.querySelector<HTMLInputElement>('.tria input')!
  tria.addEventListener('change', async () => {
    const vol = tria.checked
    tria.disabled = true
    avisa('')
    await posaAvisos(vol).catch((e) => {
      tria.checked = !vol
      avisa(motiu(e))
    })
    tria.disabled = false
  })
  teAvisos().then(
    (si) => {
      tria.checked = si
      tria.disabled = false
    },
    () => avisa('No s’ha pogut mirar si tens els avisos activats. Tanca i torna-ho a provar.'),
  )
  const surt = async () => {
    const { error } = await bd.auth.signOut({ scope: 'local' })
    if (error) throw error
    // En un ordinador compartit, qui vingui després no ha de veure les curses d'un altre.
    remot = null
    posaPreferits([])
    d.close()
  }
  const [botoSurt, botoEsborra] = d.querySelectorAll<HTMLButtonElement>('.accions button')
  botoSurt.addEventListener('click', () => fes(botoSurt, () => cua.then(surt)))
  botoEsborra.addEventListener('click', () => {
    if (botoEsborra.dataset.segur) {
      return fes(botoEsborra, async () => {
        const { error } = await bd.rpc('esborra_compte')
        if (error) throw error
        await surt()
      })
    }
    botoEsborra.dataset.segur = '1'
    botoEsborra.textContent = 'Sí, esborra-ho tot'
    avisa('S’esborraran el compte i les curses desades. No es pot desfer.')
  })
}
