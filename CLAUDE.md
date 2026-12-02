# Scent Engine: reglas del proyecto

Recomendador de perfumes que corre por completo en el navegador. `pipeline/` (Python) genera
`web/public/data/perfumes_db.json`; `web/` (Vite + React + TypeScript + Tailwind) lo consume y se
publica en Cloudflare Pages.

## Arquitectura: Zero-Backend

- No hay servidor propio, base de datos remota, API de terceros, analítica ni cookies. El sitio es
  100 % estático.
- Ninguna funcionalidad puede enviar datos del usuario fuera del navegador. Prohibido añadir
  `fetch` a orígenes externos, SDKs de tracking, píxeles o fuentes/CDNs de terceros.
- Única excepción, y solo por acción explícita del usuario: «Proponer al catálogo»
  (`proposalUrl` en `web/src/lib/custom.ts`) es un enlace `<a target="_blank" rel="noopener
  noreferrer">` a `https://github.com/Thomas56m/scent-engine/issues/new` con título y cuerpo en la URL.
  Lleva solo los datos de esa fragancia personalizada (nombre, marca, acordes y notas), nunca la
  colección, los filtros ni identificadores. No se abre ni se envía nada de forma automática, y el
  modal y la Política de Privacidad avisan que el reporte es público. No añadas otros enlaces que
  saquen datos del usuario sin consultarlo antes.
- Enlaces de búsqueda de reseñas en video (detalle del perfume): `creatorSearchUrl` en
  `web/src/lib/creators.ts` arma con `URLSearchParams` búsquedas en `https://www.tiktok.com/search` y
  `https://www.youtube.com/results`. Llevan solo el nombre y la marca de un perfume del catálogo (nunca
  de una fragancia personalizada, la colección ni los filtros), son `<a target="_blank" rel="noopener
  noreferrer">` y solo se abren por clic. Prohibido descargar, incrustar o copiar contenido de esos
  sitios (ni en el build ni en el navegador) y atribuir opiniones o citas a creadores reales.
- El único recurso remoto permitido es el propio origen (`/data/perfumes_db.json`, `/assets/*`).
- Si una tarea parece requerir backend, detente y consúltalo antes de implementar nada.

## Almacenamiento

- La única persistencia permitida es `localStorage`, con claves bajo el prefijo `scent-engine:` y
  versionadas (por ejemplo `scent-engine:collection:v1`).
- No usar `sessionStorage`, IndexedDB, cookies ni Cache API para datos del usuario. El service worker
  (`web/pwa/sw.template.js`) usa Cache API solo para archivos públicos del propio origen (app y
  catálogo); nunca debe guardar ni interceptar datos del usuario ni peticiones a otros orígenes.
- Todo acceso va en `try/catch` (modo privado, cuota llena) y la app debe seguir funcionando sin él.
- Toda lectura/escritura pasa por `web/src/lib/storage.ts`. Claves actuales: `collection:v1`,
  `custom:v1` (fragancias personalizadas), `preferences:v1` y `notice-ack:v1`. Las listas vacías
  borran su clave en vez de guardar `[]`. Una clave nueva exige actualizar la tabla de la Política de
  Privacidad (`KEYS` en `LegalContent.tsx`).

## Validación estricta con zod

- Todo dato externo o persistido se valida con `zod` antes de usarse: el JSON del dataset
  (`web/src/lib/schema.ts`), lo leído de `localStorage` y cualquier entrada del usuario.
- Usar `z.strictObject` (rechaza campos desconocidos), límites de longitud y `safeParse`.
  Si la validación falla se descarta el dato; nunca se usa a medias.
- Prohibido `dangerouslySetInnerHTML`, `eval`, `new Function` e `innerHTML`.
- TypeScript en modo `strict` con `noUncheckedIndexedAccess`. No usar `any` ni `@ts-ignore`.

## Seguridad

- `web/public/_headers` define CSP, HSTS, `X-Frame-Options: DENY` y demás cabeceras. No relajar la
  CSP (`'unsafe-inline'`, `'unsafe-eval'`, dominios externos) sin una justificación explícita.
- No generar scripts ni estilos inline en `index.html`; todo sale de `/assets`.
- Nunca commitear `.env*`, credenciales ni `pipeline/raw_data/`.
- El despliegue lo hace el job `deploy` de `.github/workflows/ci.yml` (push a `main`). El token de
  Cloudflare solo existe como secreto del entorno `production` de GitHub; nunca en el repositorio ni en
  logs. No usar acciones de terceros sin fijarlas a un SHA.

## Cumplimiento normativo (Colombia)

- **Ley 1581 de 2012 (Habeas Data)**: el proyecto no recolecta ni trata datos personales en
  servidores. La colección queda solo en el dispositivo del usuario, que puede borrarla en cualquier
  momento ("Borrar mis datos"). Cualquier cambio que implique recolectar datos personales requiere
  aviso de privacidad, autorización previa y finalidad explícita, y debe consultarse antes.
- **Ley 1480 de 2011 (Estatuto del Consumidor)**: la información mostrada debe ser veraz y no
  inducir a error. Las recomendaciones se presentan como orientativas, sin precios, sin enlaces de
  afiliado y sin sugerir relación comercial con las marcas.
- Nada de afirmaciones promocionales sin respaldo («el mejor», «perfecto para ti», «calificación
  verificada»). La calificación se atribuye siempre a la fuente («Comunidad Parfumo · N votos»), porque
  Scent Engine no la verifica.
- Los seis documentos legales viven en `web/src/components/LegalContent.tsx`. Sus títulos y la fecha
  (`legalDocs`, `legalUpdated`) están en `web/src/config/siteConfig.ts`, y las anclas se resuelven en
  `web/src/lib/legal.ts`: `#privacidad`, `#terminos`, `#cookies`, `#reembolsos`, `#dermatologia` y
  `#atribucion`. Las anclas antiguas (`#advertencia-dermatologica`, `#datos-y-atribucion`) siguen
  funcionando como alias (`legalAliases`); no las quites, puede haber enlaces externos. Si cambian los
  datos que se guardan, las dependencias de terceros o el alojamiento, actualiza la política
  correspondiente (por ejemplo, la tabla de claves de `localStorage` en Privacidad y Cookies, o la lista
  de licencias en Atribución) y `legalUpdated`.
- Importar un respaldo exige marcar una casilla de consentimiento en cada importación. Esa
  autorización no se guarda en ningún lado.

## Licencia y atribución de datos

- Fuente: comunidad de Parfumo, recopilado por Olga G., publicado por TidyTuesday (2024-12-10) y en
  Hugging Face como `junyeong-nero/perfume-dataset`. El pipeline lo descarga fijado a un commit y
  verifica su SHA-256 (`HF_REVISION` y `HF_SHA256` en `build_dataset.py`). Si cambias de fuente o de
  commit, actualiza esas constantes, el README y la atribución de la interfaz.
- El espejo declara licencia `unknown`; por prudencia los datos derivados (`perfumes_db.json`) se
  distribuyen bajo **CC BY-NC-SA 4.0**. Uso no comercial: no añadir monetización, anuncios ni
  afiliados. La atribución debe estar visible en la interfaz (pie, `SiteFooter` en
  `web/src/components/Layout.tsx`) y en el README.
- El código del repositorio es MIT (`LICENSE`). La licencia MIT no cubre los datos.
- El pipeline minimiza datos: descarta reseñas, descripciones editoriales, URLs (fichas e imágenes),
  perfumistas y metadatos del crawler. El JSON final no debe contener URLs externas.
- Las calificaciones están en la escala original de Parfumo (0 a 10, `ratingScale`). No convertirlas
  a otra escala sin indicarlo (Ley 1480: información veraz).

## Formato de `perfumes_db.json` (esquema v4)

- Tuplas `[id, nombre, marca, concentración, año, rating, votos, índices, códigos, segmento, tier |
  null, base]`, con marcas, concentraciones, segmentos (`designer`, `niche`, `arab`, `classic`),
  posicionamientos (`accessible`, `mid_range`, `luxury_niche`) y bases (`house`, `manual`, `heuristic`)
  en diccionarios. Debe pesar menos de 2,5 MB: el pipeline aborta si se supera.
- Códigos de capa (`layerCodes`): 1 salida, 2 corazón, 3 fondo, 4 nota sin capa, `10 + rango` para
  acordes (máx. 39). Si una nota se repite, gana la capa más profunda. El archivo no trae pesos: el
  TF-IDF por capas se calcula en el navegador (`buildVector`/`computeIdf` en `schema.ts`) con las
  constantes de `web/src/config/engineConfig.ts`. Si cambias los códigos, revisa `pyramid.ts`,
  `context.ts`, `custom.ts` y el esquema zod en el mismo cambio.
- Los IDs salen de la limpieza de nombres de la v3 (`legacy_name` en `build_dataset.py`): no la
  cambies o se rompen las colecciones guardadas. `split_display_name` solo cambia el nombre mostrado.
- `minVotes` (hoy 15), `supplements.ids` y `creatorPicks` (`[id, creador, etiqueta]`, sin URLs).
- `web/src/lib/schema.ts` valida el formato y lo hidrata (TF-IDF por capas, normalización L2 y popularidad).
  `web/src/lib/context.ts` estima clima, momento y estilo a partir de los acordes: en la interfaz se
  presentan siempre como estimación (Ley 1480).
- `web/src/lib/pyramid.ts` reconstruye la pirámide con los códigos 1–3; las notas con código 4 no
  entran en la pirámide (se muestran como «Sin capa» en el detalle).
- `supplements.ids` lista los IDs de los suplementos curados (`origin: "suplemento curado"`). El esquema zod
  exige que cada uno exista y que tenga rating nulo y 0 votos.
- Cualquier cambio de formato exige subir `version`, actualizar el esquema zod y un commit con `!` o un
  pie `BREAKING CHANGE:`.

## Motor, métricas y procedencia

- Fórmulas y constantes: `web/src/config/engineConfig.ts` (documentadas también en el README). La lógica
  (`engine.ts`, `metrics.ts`) no repite números: si ajustas un peso, hazlo ahí y actualiza el README.
- Todo campo analítico lleva procedencia `observed | estimated | insufficient_data` (`metrics.ts`) y la
  interfaz la muestra con icono y texto (`Provenance.tsx`). Duración, estela e índice de aceptación son
  siempre `estimated` o `insufficient_data`: la fuente no trae esos votos. Nunca presentes una
  estimación como dato de la fuente.
- Prohibido inventar calificaciones: suplementos y fragancias sin votos usan la confianza neutra
  `confidence.neutralPrior` (0,5) con procedencia `estimated`.
- Pirámide con menos de 3 capas: «Datos parciales». La afinidad se re-normaliza por las capas que tiene
  el candidato (`LayeredProfile`), así que no lo castigues por capas ausentes.
- Posicionamiento (`$`, `$$`, `$$$`): siempre con el texto `positioning.disclaimer` de `siteConfig.ts`
  («Posicionamiento orientativo por casa (no constituye precio ni oferta comercial)»). Nunca precios.
- Pruebas del motor: `web/src/lib/__tests__/` (Vitest, `npm test`). Si cambias una fórmula, actualiza la
  prueba correspondiente.

## Catálogo suplementario y fragancias personalizadas

- **Suplementos curados** (`pipeline/data/supplements.json`): perfumes que el dataset no trae
  (posteriores a 2024) o que descarta por tener menos de 15 votos. Reglas (Ley 1480):
  - Solo hechos verificables (marca, nombre, año, concentración, acordes y notas por capa), con al
    menos una fuente pública `https` por entrada. Nunca calificaciones ni votos, aunque la fuente los
    publique. No inventes datos: si una nota o el año no se pueden comprobar, déjalos fuera o en `null`.
  - Acordes solo del vocabulario estándar de 21 (`ALLOWED_ACCORDS` en `pipeline/supplements.py`, que debe
    coincidir con `ACCORD_KEYS`/`ACCORDS` de `web/src/lib/context.ts`; lo comprueba una prueba).
    Nombres de notas en minúsculas y en inglés, como en el vocabulario del catálogo.
  - Una entrada que ya esté en el catálogo de Parfumo hace fallar el build: quítala del archivo.
  - Las fuentes no se exportan: `perfumes_db.json` no lleva URLs.
  - Si ninguna fuente publica los acordes y se deducen de las notas, la entrada lleva
    `"accordsFrom": "notes"`. `segment` y `positioningTier` son opcionales y solo corrigen la
    clasificación de la casa (base `manual`).
  - En la web se rotulan «Suplemento curado · sin votos de Parfumo», reciben la popularidad mediana
    (`hydrate` en `schema.ts`) y nunca cuentan como «Poco conocido» ni como *Joya oculta*.
- **Clasificación por casa** (`pipeline/data/houses.json`, `pipeline/houses.py`): criterio editorial
  orientativo. Una casa nueva va en el grupo de segmento y posicionamiento que corresponda; una casa
  desconocida queda con posicionamiento `null` y base `heuristic` (se muestra «Sin datos»). No la
  clasifiques por precios de tiendas concretas.
- **Etiquetas de creadores** (`pipeline/data/creator_picks.json`, `pipeline/creator_picks.py`): solo
  con una reseña real comprobada a mano y su URL `https` como fuente, que nunca se exporta. Prohibido
  inventar etiquetas, citas u opiniones, y hacer *scraping* de TikTok, YouTube, Parfumo, Fragrantica o
  tiendas.
- **Fragancias personalizadas** (`web/src/lib/custom.ts`, modal `CustomFragranceDialog.tsx`):
  se validan con `CustomFragranceSchema` al crearlas, al leerlas de `localStorage` y al importar un
  respaldo (v2). Son parte de la colección (perfil, vacíos, comparador, frasco, respaldo) pero nunca se
  recomiendan ni entran al buscador del catálogo. Llevan la etiqueta «Personalizada».
- **Contribuciones vía GitHub Issues**: «Proponer al catálogo» genera un bloque JSON en el formato de
  `supplements.json` sin fuentes ni `curatedAt`, para que no pase la validación sin revisión. Para
  aceptar una propuesta: comprueba los datos con al menos una fuente pública, reparte las notas en
  `top`/`heart`/`base` si se puede (si no, déjalas en `otherNotes`), añade `sources` y `curatedAt`, pega la
  entrada, ejecuta las pruebas y el pipeline, y cierra el issue enlazando el commit.

## Arquitectura de `web/src`

Cada cosa tiene su sitio. Respeta estas capas y la dirección de las dependencias
(`config` y `lib` no importan de `components` ni de `hooks`):

| Carpeta | Qué va ahí | Qué no va ahí |
| --- | --- | --- |
| `config/` | `siteConfig.ts`: textos de la interfaz, métricas del hero, `results` (tamaño de página, máximo, *pool*, umbral de votos), pestañas (`workspaces`), navegación y metadatos legales. `engineConfig.ts`: pesos y constantes del motor. `olfactoryPalette.ts`: atmósferas del frasco y qué acordes, climas y estilos llevan a cada una. | Lógica, estado o JSX. |
| `lib/` | Funciones puras y validación: motor (`engine.ts`), métricas con procedencia (`metrics.ts`), explorador (`explore.ts`), enlaces de creadores (`creators.ts`), contexto estimado, pirámide, esquemas zod, `storage.ts`, respaldos, anclas legales. | React, DOM (salvo `storage.ts`, la descarga de `backup.ts` y el registro del service worker en `pwa.ts`) o textos de interfaz. |
| `hooks/` | Estado de React: `useScentEngine` (catálogo, colección, filtros, métricas, recomendaciones, fragancias fijadas en el comparador, persistencia vía `lib/storage.ts`), `useBottleTone` (color del frasco), `useReducedMotion`. | Marcado o estilos. |
| `components/` | Bloques de la interfaz. `App.tsx` solo compone: no calcula ni persiste. | Cálculos pesados o acceso directo a `localStorage`. |
| `components/three/` | Todo lo que toca three.js: `bottleScene.ts` (escena imperativa sin React), `PerfumeBottle3D.tsx` (monta y desmonta), `webgl.ts` (detección), `BottleFallback.tsx` (SVG). | Imports de `three` fuera de esta carpeta: romperían la carga diferida y meterían three.js en el bundle principal. |

- Un texto nuevo de la interfaz va en `siteConfig.ts` si es de la portada, de una cabecera de sección o
  compartido; los textos propios de un componente pueden quedarse en él. Todo texto se escribe en
  español natural, sin frases de folleto.
- La app tiene cuatro pestañas (`WorkspaceTabs.tsx`, patrón ARIA tabs): Descubrir, Explorador, Mi
  colección y Comparador. Los paneles siguen montados (con `hidden`) para conservar su estado. Cada
  pestaña se abre por ancla (`workspaces[].hashes` en `siteConfig.ts`); las anclas antiguas
  (`#recomendados`, `#coleccion`, `#comparador`, `#inicio`, `#frasco`) deben seguir funcionando y no
  pueden chocar con las legales. Para llevar la vista a un elemento de otra pestaña usa `reveal` de
  `App.tsx` (cambia de pestaña y luego desplaza).
- Las fragancias fijadas en el comparador (máx. 3) y los filtros del explorador son estado de la vista:
  no se persisten.
- El orden del color del frasco (`useBottleTone`) es: perfume elegido, perfil si se pidió desde el
  comparador, filtros de clima/momento/estilo, promedio de la colección y ámbar por defecto. Cambiar un
  filtro borra la selección de perfume. La selección no se persiste.
- `docs/screenshots/` guarda las capturas del README (`hero-3d.webp`, `comparator.webp`,
  `mobile-390.webp`), tomadas con Chromium en WebP (sobre la versión desplegada o, si aún no se ha
  desplegado, sobre `vite preview`). Si cambias el aspecto
  del hero, del comparador o de la vista móvil, vuelve a tomarlas.

## Diseño e interfaz

Escaparate oscuro de alta perfumería: fondo `#060608`, luz ámbar y cobre, titulares monumentales y un
frasco 3D en el hero. Los cambios visuales deben mantener este sistema, no crear uno paralelo.

- **Configuración:** los textos editables, las métricas del hero, los tamaños de resultados y los
  metadatos legales viven en `web/src/config/siteConfig.ts`; la paleta olfativa del frasco (atmósferas
  y qué acordes, climas y estilos llevan a cada una) en `web/src/config/olfactoryPalette.ts`. No
  dupliques esos textos o valores en los componentes.
- **Colores:** el sitio tiene un solo tema, oscuro (`color-scheme: dark`). Solo los tokens semánticos
  de `web/src/index.css` (`canvas`, `surface`, `sunken`, `ink`, `muted`, `accent`, `on-accent`,
  `accent-soft`, `line`, `line-strong`, `invert*`, `danger`, `ok`). No usar colores de la paleta de
  Tailwind (`stone-*`, `amber-*`…) ni hex sueltos en los componentes; la única excepción son los colores
  de `olfactoryPalette.ts`, que se usan para el frasco y las barras de acordes, nunca para texto. Si
  añades o cambias un token, verifica su contraste: texto ≥ 4,5:1 y bordes de controles ≥ 3:1
  (WCAG 2.2 AA).
- **Tipografía:** Fraunces (`font-display`, `font-display-tight`) para titulares e Instrument Sans para
  el texto, autoalojadas desde `node_modules/@fontsource-variable` (subconjuntos latin y latin-ext) y
  servidas desde `/assets`. Prohibido cargar fuentes desde Google Fonts u otros CDNs. Texto de cuerpo
  de al menos 14 px (`text-sm`); `text-xs` solo para metadatos.
- **Botones:** usar las clases de `web/src/components/ui.ts` (`pillPrimary`, `pillGhost`, `pillInvert`,
  `pillQuiet`, `iconButton`). Acciones principales de 44 px de alto (`min-h-11`); ningún objetivo
  táctil por debajo de 24 px.
- **Imágenes:** sin fotos, logotipos ni imágenes de marcas o externas. Lo visual son composiciones
  tipográficas, SVG generados en código (`web/src/components/Art.tsx`) y el frasco 3D.
- **Frasco 3D (`web/src/components/three/`):** three.js en versión exacta, geometría y texturas
  procedurales (`CanvasTexture`, `PMREMGenerator`). Prohibido cargar `.glb`, `.gltf`, HDRI, texturas o
  *decoders* (Draco, KTX2) desde archivos o URLs, y usar *workers* o `blob:`: la CSP no se relaja por
  el 3D. `PerfumeBottle3D` se carga con `React.lazy` desde `Showcase.tsx` solo si hay WebGL 2 y no se
  pide movimiento reducido; en otro caso se muestra `BottleFallback` (SVG). La densidad de píxeles está
  limitada a `MAX_PIXEL_RATIO` (1,5) y en pantallas pequeñas o táctiles `Showcase` pide `detail: 'low'`
  (menos partículas y segmentos). El lienzo es decorativo
  (`aria-hidden`) y lo que muestra el frasco se anuncia en el pie de la figura (`aria-live`). Todo lo que
  crees en la escena debe liberarse en `dispose()` (geometrías, materiales, texturas, `renderer`,
  `forceContextLoss`), y el bucle se pausa fuera de la vista (`IntersectionObserver`) o con la pestaña
  oculta. Si la escena lanza un error o se pierde el contexto WebGL, `Showcase` (con `ErrorBoundary`)
  pasa a la ilustración: el 3D nunca debe poder romper la página. El chunk del visor pesa unos 145 kB
  comprimidos; `chunkSizeWarningLimit: 600` en `vite.config.ts` existe solo por él. Si otro bloque
  supera ese tamaño, divídelo en vez de subir el límite.
- **Movimiento:** suave y breve. Toda animación o desplazamiento debe respetar
  `prefers-reduced-motion` (variantes `motion-safe:` y `scrollToElement` de `ui.ts`, que ya lo hace).
- **Estimaciones:** clima, momento del día, estilo y familias se rotulan siempre como «estimado» en
  filtros, tarjetas y detector de vacíos.

### Paginación

- Prohibido el *scroll* infinito y el «cargar más». Los resultados se paginan con
  `web/src/components/Pagination.tsx`.
- El explorador también pagina de 12 en 12 con el mismo componente.
- `results.pageSize = 12` en `web/src/config/siteConfig.ts`. El motor calcula hasta
  `results.max = 120` a partir de `results.poolSize = 480` candidatos (`web/src/hooks/useScentEngine.ts`).
  Si subes `max`, sube `poolSize` en proporción, mide el tiempo de `rank` y revisa `referenceMs`, la
  cifra de referencia del hero.
- La paginación debe conservar: botones *Anterior*/*Siguiente* con `aria-label`, números de página con
  `aria-current="page"`, selector de página, el indicador «Mostrando X–Y de Z fragancias» en una región
  `aria-live`, desplazamiento al inicio de la grilla con foco en el título de la sección y `<ol start>`
  para numerar bien cada página.
- Al cambiar la colección o los filtros se vuelve a la página 1. La página actual no se persiste.

### Accesibilidad (WCAG 2.2 AA)

- Todo debe funcionar con teclado (`Tab`, `Enter`, `Escape`, flechas en el buscador) y con foco
  visible. No quitar el anillo de `:focus-visible` de `index.css` en controles interactivos.
- Botones de solo icono con `aria-label` descriptivo; iconos decorativos con `aria-hidden`; SVG
  informativos con `role="img"` y título o descripción.
- El estado no se comunica solo con color (icono + texto + número).
- Los modales usan `<dialog>` nativo con `showModal()`: atrapa el foco, cierra con `Escape` y devuelve el
  foco al elemento que lo abrió. El detalle del perfume (`DetailDrawer.tsx`) es un `<dialog>` lateral.
- Etiqueta en el nombre (WCAG 2.5.3): si un botón tiene texto visible, su nombre accesible empieza por
  ese texto. Para añadir contexto usa un `<span className="sr-only">` después, no un `aria-label` distinto.
- Los campos de texto no anulan el anillo de foco global (`:focus-visible` de `index.css`).
- Antes de dar por terminado un cambio visual, revisa en un navegador real el recorrido con teclado,
  el contraste, el ancho de 390 px sin desbordamiento horizontal y la consola limpia (sin errores ni
  advertencias). Para el 3D, prueba con WebGL (en Chromium sin interfaz hace falta `--headless=new` con
  GPU) y sin WebGL o con `prefers-reduced-motion`, que deben mostrar la ilustración SVG.

## Comandos

```bash
# Pipeline
cd pipeline && python -m venv .venv && source .venv/bin/activate
pip install -r requirements.txt && python build_dataset.py --download
python -m unittest discover -s tests -v   # validador de suplementos e integración en el ETL

# Web
cd web && npm ci
npm run dev          # desarrollo
npm run typecheck    # tsc --noEmit sobre tsconfig.app.json, tsconfig.node.json y tsconfig.test.json
npm run lint         # oxlint
npm test             # Vitest (motor, métricas, explorador, enlaces y anclas)
npm run build        # build de producción
```

Antes de dar una tarea por terminada en `web/`, ejecuta `npm run typecheck`, `npm run lint`,
`npm test` y `npm run build`. Si tocas `pipeline/` o `supplements.json`, ejecuta también las pruebas del pipeline y
regenera `perfumes_db.json`.

## Commits: Conventional Commits

Todos los commits deben seguir [Conventional Commits](https://www.conventionalcommits.org/):
`<tipo>(<ámbito opcional>): <descripción en imperativo>`.

| Tipo     | Uso                                                        |
| -------- | ---------------------------------------------------------- |
| `feat:`  | Nueva funcionalidad                                        |
| `fix:`   | Corrección de errores                                      |
| `sec:`   | Cambios de seguridad (CSP, validación, cabeceras, deps)    |
| `docs:`  | Documentación                                              |
| `ci:`    | Integración continua y workflows                           |
| `chore:` | Mantenimiento, configuración y estructura                  |
| `refactor:`, `perf:`, `test:` | Según su significado estándar         |

Ejemplos: `feat(engine): add MMR diversity re-ranking`, `sec(web): tighten CSP connect-src`.
Usa `!` o un pie `BREAKING CHANGE:` cuando cambie el esquema de `perfumes_db.json`.
