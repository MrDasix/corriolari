import { createClient, type AuthError } from '@supabase/supabase-js'
import { enCanviar, posaPreferits, preferits } from './preferits'

// La clau és pública: el que protegeix les dades són les regles de supabase/migrations.
const bd = createClient('https://bnukslavwrwpbnxmxwsq.supabase.co', 'sb_publishable_gPLT-JjKUJkWbFao8ogGGQ_24uAWEVr', {
  auth: { detectSessionInUrl: false, storageKey: 'compte' },
})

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
  await obreCompte()
}

function demanaCorreu() {
  posa(
    'Entra',
    `<p>T’enviem un enllaç al correu. No cal contrasenya, i si no tens compte es crea sol.</p>
<form><label>Correu electrònic<input type="email" name="correu" autocomplete="email" required /></label>
<button class="boto ple">Envia’m l’enllaç</button></form>
<p class="nota">Només el fem servir per a aquest compte. <a href="/privacitat/">Privacitat</a></p>`,
  )
  const camp = d.querySelector('input')!
  camp.focus()
  envia(async () => {
    const email = camp.value.trim()
    const { error } = await bd.auth.signInWithOtp({ email })
    if (error) throw error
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

/** Ve de l'enllaç del correu. Es demana un clic perquè els antivirus que visiten els enllaços no el gastin. */
export function confirma(token_hash: string) {
  posa('Entra a Curses Trail', '<p>Un últim pas per obrir el teu compte en aquest navegador.</p><form><button class="boto ple">Entra</button></form>')
  envia(async () => {
    try {
      await verifica({ token_hash, type: 'email' })
    } catch (e) {
      demanaCorreu()
      throw e
    }
  })
}

export async function obreCompte() {
  const { data } = await bd.auth.getSession()
  if (!data.session) return demanaCorreu()
  posa(
    'El teu compte',
    `<p>Has entrat com a <strong></strong>. Les curses que desis es veuran a tots els dispositius on entris.</p>
<div class="accions"><button type="button" class="boto ple surt">Surt</button><button type="button" class="boto esborra">Esborra el compte</button></div>`,
  )
  d.querySelector('strong')!.textContent = data.session.user.email ?? ''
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
