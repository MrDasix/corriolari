// Estadístiques de visites (Google Tag Manager amb GA4). No es carrega res de Google fins que l'usuari ho accepta.
;(() => {
  const ID = 'GTM-KKX4STM8'
  const CLAU = 'estadistiques'
  const llegeix = () => {
    try {
      return localStorage.getItem(CLAU)
    } catch {
      return null
    }
  }
  const desa = (v) => {
    try {
      localStorage.setItem(CLAU, v)
    } catch {}
  }

  function carrega() {
    window.dataLayer = window.dataLayer || []
    function gtag() {
      window.dataLayer.push(arguments)
    }
    // Només estadístiques: tot el que és publicitat queda denegat.
    gtag('consent', 'default', { analytics_storage: 'granted', ad_storage: 'denied', ad_user_data: 'denied', ad_personalization: 'denied' })
    window.dataLayer.push({ 'gtm.start': Date.now(), event: 'gtm.js' })
    const s = document.createElement('script')
    s.async = true
    s.src = `https://www.googletagmanager.com/gtm.js?id=${ID}`
    document.head.append(s)
  }

  function esborraGaletes() {
    const domini = location.hostname.replace(/^www\./, '')
    for (const g of document.cookie.split('; ')) {
      const nom = g.split('=')[0]
      if (!nom.startsWith('_ga')) continue
      for (const d of ['', `; domain=${domini}`, `; domain=.${domini}`]) document.cookie = `${nom}=; path=/; max-age=0${d}`
    }
  }

  function pregunta() {
    if (document.querySelector('.galetes')) return
    const estil = document.createElement('style')
    estil.textContent = `
.galetes{position:fixed;z-index:30;left:16px;bottom:16px;width:min(400px,calc(100vw - 32px));padding:16px 18px;border-radius:16px;background:#fff;color:#12201c;box-shadow:0 4px 28px #0b171459;font-size:15px;line-height:1.42}
.galetes p{margin:0}
.galetes div{display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-top:13px}
.galetes button{min-height:44px;border:0;border-radius:99px;background:#12201c;color:#fff;font:inherit;font-weight:650;cursor:pointer}
.galetes button:hover{background:#30443d}`
    const caixa = document.createElement('section')
    caixa.className = 'galetes'
    caixa.setAttribute('aria-label', 'Galetes')
    caixa.innerHTML = `<p>Podem comptar la teva visita amb Google Analytics? Fa servir galetes. <a href="/privacitat/">Més informació</a></p><div><button type="button" data-v="no">Rebutja</button><button type="button" data-v="si">Accepta</button></div>`
    caixa.addEventListener('click', (e) => {
      const v = e.target.closest('button')?.dataset.v
      if (!v) return
      const abans = llegeix()
      desa(v)
      caixa.remove()
      if (v === 'si' && abans !== 'si') carrega()
      if (v === 'no') {
        esborraGaletes()
        // Google ja s'havia carregat: es recarrega la pàgina sense.
        if (abans === 'si') location.reload()
      }
    })
    document.head.append(estil)
    document.body.append(caixa)
  }

  // Qualsevol enllaç a #galetes torna a obrir la pregunta.
  document.addEventListener('click', (e) => {
    if (!e.target.closest?.('a[href$="#galetes"]')) return
    e.preventDefault()
    pregunta()
  })

  const decisio = llegeix()
  if (decisio === 'si') carrega()
  else if (decisio === 'no') esborraGaletes()
  else pregunta()
})()
