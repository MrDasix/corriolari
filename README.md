# Curses Trail

Les curses de muntanya de Catalunya del 2027, en un mapa i un calendari. Es poden filtrar per distància, mes, zona i comarca, o dibuixant una zona al mapa amb el dit o el ratolí. Cada cursa enllaça al web i, si ja és oberta, a la inscripció. Les que tenen el track publicat es poden veure en 3D sobre el relleu.

**Web:** https://cursestrail.cat/

![Curses Trail: el mapa a l'esquerra i el calendari a la dreta](docs/captura.png)

![El recorregut de La Pota Roja sobre el relleu, amb el perfil a sota](docs/3d.jpg)

## Falta una cursa o hi ha un error?

[Obre una incidència](https://github.com/MrDasix/corriolari/issues/new/choose) amb l'enllaç on es pugui comprovar, o edita directament [`src/data/curses.json`](src/data/curses.json) i envia una pull request. Cada cursa és una línia:

```json
{"id": "cursafosca", "nom": "Cursafosca", "lloc": "Torrelles de Foix", "municipi": "Torrelles de Foix", "comarca": "Alt Penedès", "zona": "Penedès", "lon": 1.57, "lat": 41.38, "mes": 11, "data": "2027-11-20", "distancies": [{"km": 14, "desnivell": 512}, {"km": 21, "desnivell": 1050}], "web": "https://www.cursafosca.cat/", "font": "Web oficial"}
```

- `data`: només si algú ha publicat la data de 2027. Si no, es deixa fora i `mes` és el mes de l'última edició.
- `dataFi`: l'últim dia, si la cursa en dura més d'un.
- `edicio2026`: la data de l'edició anterior, com a referència.
- `inscripcio`: la pàgina d'inscripció de l'edició de 2027, no la d'edicions anteriors.
- `font`: d'on surt la data.
- `fitxa`: `true` perquè una cursa coneguda tingui pàgina pròpia encara que no hi hagi data. Les que tenen data ja en tenen.

### Afegir un recorregut en 3D

Amb el GPX que publica l'organització:

```sh
npm run track -- <id> <km> <fitxer.gpx> <adreça pública del GPX>
```

El desa simplificat a `public/tracks/` i l'enllaça a la distància corresponent. Si el fitxer no porta altituds, les treu del relleu.

`npm run valida` comprova que tot estigui ben escrit.

## Com s'executa

Cal Node 22 o posterior.

```sh
npm install
npm run dev      # servidor local
npm run build    # valida les dades i genera dist/
```

És una web estàtica, sense servidor ni base de dades. `npm run build` també escriu una pàgina per a cada mes, comarca i cursa, la imatge per compartir de cadascuna i el sitemap (`scripts/pagines.mjs`); amb `npm run dev` no hi són. `npm run map` torna a generar els límits de comarca i la foto aèria del mapa; només cal si se'n vol canviar l'aspecte.

## Dades

Recollides el 28 de desembre de 2026 d'[Ultres Catalunya](https://ultrescatalunya.com/calendari-trail-catalunya-2027), que n'és la font principal, i també de la FEEC, la Federació Catalana d'Atletisme, el Circuit de les Terres de l'Ebre, el Cadí Circuit Fer, la Lliga de la Noguera, Curses.cat, TrailRunTemple, Reko, Rock Runners i els webs de les curses. No s'hi han inclòs les curses pràcticament planes ni les infantils.

Les coordenades són les del municipi, no les de la línia de sortida.

## Llicència

El codi és [MIT](LICENSE). La llicència no cobreix les dades de tercers:

- Calendaris: de les fonts citades.
- Comarques: [Institut Cartogràfic i Geològic de Catalunya](https://www.icgc.cat/), CC BY 4.0. Municipis: Generalitat de Catalunya, Dades Obertes.
- Recorreguts de `public/tracks/`: dels organitzadors de cada cursa; `trackWeb` diu d'on surt cadascun. Si n'organitzes una i no hi vols el teu, [avisa](https://github.com/MrDasix/corriolari/issues/new/choose).
- Foto aèria i mapa topogràfic: ICGC, CC BY 4.0.
- Relleu: [Terrain Tiles](https://github.com/tilezen/joerd/blob/master/docs/attribution.md).
- Tipografia: [Hanken Grotesk](scripts/fonts/OFL.txt), OFL 1.1.

Si en fas una còpia, canvia o treu l'identificador de Google Tag Manager de `scripts/pagines.mjs`.
