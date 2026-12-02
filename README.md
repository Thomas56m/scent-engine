# Scent Engine

[![CI](https://github.com/Thomas56m/scent-engine/actions/workflows/ci.yml/badge.svg)](https://github.com/Thomas56m/scent-engine/actions/workflows/ci.yml)
![TypeScript](https://img.shields.io/badge/TypeScript-strict-3178c6)
![Zero Backend](https://img.shields.io/badge/backend-none-2ea44f)
![Code: MIT](https://img.shields.io/badge/code-MIT-blue)
![Data: CC BY-NC-SA 4.0](https://img.shields.io/badge/data-CC%20BY--NC--SA%204.0-lightgrey)
![WCAG 2.2 AA](https://img.shields.io/badge/WCAG%202.2-AA-9e3d18)

Recomendador de perfumes que corre entero en el navegador. Le dices qué perfumes tienes y te sugiere
otros que encajan con tu gusto, sin repetir lo que ya está en tu colección y sin empujarte siempre
hacia los mismos superventas.

**Demo en vivo:** <https://scent-engine.pages.dev>

![Hero de Scent Engine: el titular «Tu próxima fragancia» sobre un frasco de perfume 3D con líquido ámbar, atomizador de metal cepillado y la palabra «Esencia» en tipografía gigante al fondo](docs/screenshots/hero-3d.webp)

<table>
  <tr>
    <td width="62%"><img src="docs/screenshots/comparator.webp" alt="Comparador de tres columnas: tu perfil actual, la mejor coincidencia y una joya oculta, con barras de acordes de colores, similitud, novedad, calificación de la comunidad y pirámide olfativa"></td>
    <td width="38%"><img src="docs/screenshots/mobile-390.webp" alt="Vista móvil de 390 px con el titular y el frasco 3D ocupando el ancho de la pantalla"></td>
  </tr>
  <tr>
    <td>Comparador: tu perfil frente a la mejor coincidencia y una joya oculta.</td>
    <td>Móvil, 390 px.</td>
  </tr>
</table>

Capturas tomadas con Chromium sobre la versión desplegada.

## El problema

Los recomendadores clásicos tienen dos defectos que en perfumería se notan mucho:

1. **Sesgo de popularidad.** Los modelos basados en interacciones premian lo que ya tiene más votos.
   El resultado es que casi cualquier perfil termina recibiendo los mismos diez lanzamientos
   comerciales, y los perfumes de nicho con buena afinidad nunca aparecen.
2. **Redundancia en colecciones personales.** Si ya tienes un perfume ambarado y avainillado, que te
   recomienden otro casi idéntico no te sirve. Un buen recomendador debería ampliar tu colección,
   y la mayoría hace lo contrario: busca el vecino más cercano y te devuelve un clon.

Scent Engine ataca ambos puntos con un modelo de contenido (notas y acordes) en lugar de uno de
interacciones, con la popularidad amortiguada en escala logarítmica y con un filtro explícito de
redundancia.

| Base de datos generada | |
| --- | --- |
| Perfumes vectorizados | 11 207: 11 205 de Parfumo con al menos 30 votos y 2 suplementos curados |
| Notas olfativas únicas | 2 771 |
| Acordes | 21 |
| Marcas | 885 |
| Valores no nulos | 144 061 (12,9 por perfume) |
| Tamaño de `perfumes_db.json` | 1,75 MB (límite del pipeline: 2,5 MB) |

## Arquitectura

```mermaid
flowchart LR
    A[(Parquet de Hugging Face<br/>Parfumo · 42 095 registros)] --> B

    subgraph P["/pipeline · Python (offline)"]
        B[Limpieza y minimización<br/>pandas] --> C[Ponderación piramidal<br/>+ acordes]
        C --> D[Vectorización dispersa<br/>scikit-learn]
        D --> E[Codificación compacta<br/>diccionarios + tuplas]
    end

    E --> F[/perfumes_db.json<br/>1,75 MB/]

    subgraph W["/web · navegador del usuario"]
        G[Validación con zod<br/>+ normalización L2<br/>+ popularidad log] --> H[Motor matemático<br/>coseno · penalización · MMR]
        H --> I[UI React]
        I <--> J[(localStorage)]
    end

    F --> G
    W -.build estático.-> K[Cloudflare Pages<br/>CDN + cabeceras de seguridad]
```

El trabajo pesado (limpiar los 42 095 registros y vectorizarlos) ocurre una sola vez, fuera de línea.
El resultado es un JSON estático y compacto. Las marcas y concentraciones van en diccionarios, y cada
perfume es una tupla posicional que guarda solo los índices de las notas que tiene y su peso entero
(peso × 100):

El formato va por la versión 3 del esquema. Cada perfume es una tupla:

```jsonc
// [id, nombre, marca, concentración, año, rating (0-10), votos, índices del vocabulario, pesos]
["9ky42shb", "Million", 695, 60, 2008, 6.7, 2633,
 [9, 13, 17, 18, 19, 84, 627, 1474, 1938, 2129, 2196],
 [48, 64, 72, 80, 56, 140, 100, 140, 60, 60, 100]]
```

Aquí `140` corresponde a notas de fondo (ámbar, cuero), `100` a notas de corazón, `60` a notas de
salida y `48`–`80` a los cinco acordes principales según su posición. `90` marca notas sin capa
conocida (ver *Catálogo suplementario*), que la pirámide no muestra. El campo `supplements` lista los
IDs de los suplementos curados.

El navegador descarga ese archivo, lo valida con zod, normaliza cada vector (L2), calcula la
popularidad y hace todos los cálculos localmente. Medido con Node 24 en un portátil Apple Silicon,
validar y cargar los 11 207 perfumes toma unos 40 ms y calcular las 120 recomendaciones que se
paginan, unos 13 ms.

Como cada peso de nota identifica su capa, la interfaz también reconstruye la pirámide olfativa de
cada perfume (salida, corazón y fondo) sin cambiar el formato del archivo
([`web/src/lib/pyramid.ts`](web/src/lib/pyramid.ts)). Si una nota figura en varias capas, el
pipeline conserva el peso mayor, así que aparece en la más profunda.

### Front-end modular

La aplicación web separa lo que se edita a mano (textos y colores), el estado y el cálculo, y la
escena 3D:

```mermaid
flowchart TB
    subgraph CFG["src/config · lo editable"]
        SC[siteConfig.ts<br/>textos, métricas, tamaños, legales]
        OP[olfactoryPalette.ts<br/>acordes, climas y estilos → atmósfera]
    end
    subgraph HK["src/hooks · estado"]
        SE[useScentEngine<br/>catálogo, colección, filtros, rank]
        BT[useBottleTone<br/>qué color toma el frasco]
    end
    subgraph UI["src/components"]
        APP[App.tsx] --> SH[Showcase.tsx]
        APP --> CMP[Comparator.tsx]
        APP --> REC[Recommendations.tsx]
        SH -->|React.lazy si hay WebGL 2| P3[three/PerfumeBottle3D.tsx]
        SH -->|sin WebGL o movimiento reducido| FB[three/BottleFallback.tsx]
        P3 --> BS[three/bottleScene.ts<br/>escena procedural]
    end
    SE --> APP
    BT --> SH
    OP --> BT
    SC --> UI
    LIB[src/lib<br/>engine, context, pyramid, schema, storage] --> SE
```

- **`src/config/`** guarda lo que se cambia sin tocar la lógica: los textos de la interfaz, las cifras
  del hero, el tamaño de página, los títulos de los documentos legales y la paleta olfativa.
- **`src/hooks/useScentEngine.ts`** concentra el estado (catálogo, colección, filtros y aviso leído) y
  el cálculo de recomendaciones; mide cuánto tarda `rank` para la cifra del hero. **`useBottleTone`**
  decide el color del frasco con este orden: el perfume que elegiste, tu perfil (si lo pediste desde
  el comparador), los filtros de clima, momento y estilo, el promedio de tu colección y, si no hay nada,
  el ámbar por defecto.
- **`src/components/three/`** aísla three.js: `bottleScene.ts` es código imperativo sin React (crea,
  anima y libera la escena), `PerfumeBottle3D.tsx` la monta y desmonta, `webgl.ts` comprueba si hay
  WebGL 2 y `BottleFallback.tsx` es la ilustración SVG.
- **`src/components/`** son los bloques de la interfaz. `Showcase.tsx` decide entre 3D e ilustración
  y envuelve el visor en un `ErrorBoundary`: si three.js falla o el navegador pierde el contexto WebGL,
  se pasa a la ilustración sin romper la página.

### Catálogo suplementario

El dataset de Parfumo llega hasta 2024 y el pipeline descarta lo que tiene menos de 30 votos. Para
cubrir algunos huecos, [`pipeline/data/supplements.json`](pipeline/data/supplements.json) añade
perfumes a mano. Hoy son dos:

| Perfume | Por qué |
| --- | --- |
| Rasasi Hawas Malibu (2025) | Salió después del dataset. |
| Rasasi Hawas for Him (2015) | Está en el dataset de Parfumo, pero sin votos, así que el filtro de confianza lo descarta. En el catálogo sí está Hawas Ice (2023). |

Cada entrada lleva marca, nombre, año, concentración, acordes (en orden de importancia y dentro de los
21 de Parfumo) y notas por capa, con al menos una fuente pública. Nunca calificaciones ni votos.
[`pipeline/supplements.py`](pipeline/supplements.py) valida el archivo de forma estricta: rechaza
claves desconocidas, acordes fuera del vocabulario, notas repetidas, fuentes que no sean `https` y
entradas que ya estén en el catálogo de Parfumo. Si algo falla, el build se detiene. Las fuentes se
quedan en ese archivo: `perfumes_db.json` no lleva URLs.

En la web, los suplementos salen con el rótulo «Suplemento curado · sin votos de Parfumo», en lugar de
la calificación. Para la popularidad reciben la mediana del catálogo: no tienen votos, pero eso no los
convierte en «joyas ocultas», así que ni se premian ni se castigan, y nunca aparecen como *Joya oculta*
en el comparador ni con la etiqueta «Poco conocido».

### Fragancias personalizadas y propuestas vía GitHub

Si un perfume no está en el catálogo, *Mi colección* tiene un botón **Añadir fragancia** que abre un
formulario accesible (`<dialog>` nativo) con cuatro campos: nombre y marca (obligatorios), acordes
principales (de 1 a 10 de los 21 estándar, en orden de importancia) y notas opcionales separadas por
comas. Lo valida el mismo esquema zod que se usa al guardar y al importar
([`web/src/lib/custom.ts`](web/src/lib/custom.ts)).

- Se guardan solo en el navegador (`scent-engine:custom:v1`, hasta 50) y llevan la etiqueta
  «Personalizada».
- Cuentan como parte de tu colección: entran al perfil, al detector de vacíos, al comparador, al
  frasco 3D (con su propio botón «Ver en el frasco») y al respaldo `.json`. Nunca se recomiendan.
- Los acordes pesan como en el pipeline. Las notas van con el peso «sin capa» y solo cuentan las que
  existen en el vocabulario del catálogo (los nombres están en inglés); el formulario avisa cuántas no
  reconoce.

Cada fragancia personalizada tiene un enlace **Proponer al catálogo** que abre
`github.com/Thomas56m/scent-engine/issues/new` en otra pestaña, con el título y un bloque JSON en el
formato de `supplements.json` ya escritos. La app no envía nada: es la persona quien decide publicar el
reporte desde su cuenta de GitHub, y el formulario y la política de privacidad avisan que es público.
Al bloque le faltan a propósito las fuentes y la fecha de curaduría, así que no pasa la validación
hasta que alguien lo revisa a mano, busca una fuente pública, coloca las notas en su capa y lo pega en
`supplements.json`.

## El algoritmo

### 1. Ponderación piramidal de notas

Un perfume se describe por su pirámide olfativa. Las notas de salida se evaporan en minutos y las de
fondo duran horas, así que el fondo define mejor el carácter del perfume. Cada nota $t$ recibe un
peso según su nivel $\ell$:

$$
x_{p,t} = \max_{\ell \,:\, t \in \ell(p)} w_\ell, \qquad
w_{\text{salida}} = 0.6,\quad w_{\text{corazón}} = 1.0,\quad w_{\text{fondo}} = 1.4
$$

Los acordes principales se añaden con peso decreciente según su posición
($0.8 \cdot \max(0.2,\ 1 - 0.1\,r)$). Al cargar el archivo, cada vector se normaliza:
$\mathbf{v}_p = \mathbf{x}_p / \lVert \mathbf{x}_p \rVert_2$.

### 2. Perfil del usuario y afinidad

El perfil es el centroide normalizado de la colección $C$:

$$
\mathbf{u} = \frac{\sum_{c \in C} \mathbf{v}_c}{\left\lVert \sum_{c \in C} \mathbf{v}_c \right\rVert_2},
\qquad
\operatorname{sim}(p) = \cos(\mathbf{u}, \mathbf{v}_p)
$$

### 3. Amortiguación logarítmica de la popularidad (clásicos ↔ joyas ocultas)

La popularidad entra en escala logarítmica, normalizada a $[0, 1]$. El control deslizante
*Clásicos ↔ Joyas ocultas* ($h \in [0, 1]$, con 0,5 neutro) decide hacia dónde empuja:

$$
\pi_p = \frac{\ln(1 + n_p)}{\ln(1 + n_{\max})},
\qquad
\operatorname{score}(p) = \operatorname{rel}(p)\cdot e^{\kappa\,(1 - 2h)\,\pi_p},
\quad \kappa = 1.5
$$

Con votos en escala lineal, el perfume más votado del dataset (2 732 votos) pesaría 91 veces más que
uno con 30. En escala logarítmica la diferencia máxima entre ambos extremos del control es de
$e^{1.5 \cdot 0.57} \approx 2.4$ veces, así que la afinidad sigue mandando. Con una colección de
prueba (Black Opium, Shalimar y La Vie est Belle), el promedio de votos de las diez recomendaciones
pasa de 1 209 con $h = 0$ a 40 con $h = 1$. El valor por defecto ($h = 0.6$) equivale a la
penalización suave de la versión anterior. El pipeline exige además un mínimo de 30 votos.

### 4. Nivel de Novedad: filtro anti-redundancia por similitud de coseno

Un candidato se descarta si es casi un duplicado de algo que ya tienes, y se penaliza de forma suave
si se acerca al umbral. Ambas cosas dependen del control *Nivel de Novedad* $\nu \in [0, 1]$:

$$
m_p = \max_{c \in C} \cos(\mathbf{v}_p, \mathbf{v}_c),
\qquad
\tau(\nu) = 0.97 - 0.37\,\nu,
\qquad
m_p \ge \tau \Rightarrow \text{descartado}
$$

$$
\operatorname{rel}(p) \leftarrow \operatorname{rel}(p)\,\big(1 - 0.5\,\nu\cdot\operatorname{smoothstep}(\tau - 0.3,\ \tau,\ m_p)\big)
$$

Con novedad 0 solo se eliminan los clones casi exactos ($\tau = 0.97$); con novedad 1 se descarta
todo lo que se parezca más de un 60 % a cualquier perfume tuyo. Cada recomendación muestra cuál es
su perfume más cercano en tu colección y con qué similitud.

Entre los candidatos restantes, la lista final se arma con *Maximal Marginal Relevance* para que las
recomendaciones tampoco se parezcan entre sí:

$$
p^{*} = \arg\max_{p \notin S} \Big[\lambda\,\operatorname{score}(p) - (1 - \lambda)\max_{s \in S}\cos(\mathbf{v}_p, \mathbf{v}_s)\Big],
\qquad \lambda = 0.75
$$

La app pide 120 resultados a partir de los 480 mejores candidatos. Para que eso siga siendo rápido, la
similitud máxima de cada candidato con lo ya elegido se actualiza de forma incremental cada vez que se
elige uno, en lugar de recalcularse desde cero: el costo pasa a ser proporcional a $k \cdot |\text{pool}|$.

### 5. Filtros contextuales: clima, momento del día y estilo

El dataset no trae estación ni momento de uso, así que se **estiman** a partir de los cinco acordes
principales de cada perfume con una tabla de afinidades por acorde
([`web/src/lib/context.ts`](web/src/lib/context.ts)). Por ejemplo, *cítrico* y *acuático* puntúan
alto en verano y de día; *oriental*, *gourmand* y *resinoso*, en invierno y de noche. Con
$s_a$ = peso del acorde relativo al primero:

$$
\operatorname{fit}_d(p) = \frac{\sum_a s_a\,\operatorname{afinidad}_d(a)}{\sum_a s_a}
$$

Un perfume encaja en una estación si su afinidad queda a menos de 0,08 de su mejor estación, y en un
momento del día si no queda más de 0,05 por debajo del otro. Estación y momento funcionan como filtros
reales (lo que no encaja se excluye) y, junto con el estilo (*fresco/limpio*, *dulce/juvenil*,
*amaderado/maduro*, *magnético/nocturno*, *floral/romántico*), aportan al puntaje:

$$
\operatorname{rel}(p) = 0.6\,\operatorname{sim}(p) + 0.4\,\overline{\operatorname{fit}}(p)
$$

Sin colección, la relevancia es solo el encaje de contexto, así que la app también sirve para
explorar desde cero. La **lista negra** excluye cualquier perfume que contenga una de las notas o
acordes elegidos. En la interfaz, todo esto se presenta como estimación, no como dato del fabricante.

### 6. Detector de vacíos del armario olfativo

Con las mismas estimaciones, el panel cuenta cuántos perfumes de tu colección cubren cada clima, cada
momento del día y cada familia de acordes (una familia está presente si uno de sus acordes figura entre
los tres primeros del perfume). Cada fila queda como *Vacío* (0), *Escaso* (1) o *Cubierto* (2 o más),
y el botón *Buscar* aplica el filtro que rellena ese hueco.

La implementación está en [`web/src/lib/engine.ts`](web/src/lib/engine.ts) y
[`web/src/lib/context.ts`](web/src/lib/context.ts), y el ETL en
[`pipeline/build_dataset.py`](pipeline/build_dataset.py).

## Diseño: escaparate oscuro con frasco 3D

La interfaz imita una vitrina de perfumería de noche: fondo casi negro (`#060608`), luz ámbar y cobre
que cae desde arriba, titulares monumentales y un frasco que gira en el centro. No usa fotos ni
imágenes de marcas. El frasco, su ilustración de respaldo y los demás gráficos se generan en código,
así que no hay riesgos de derechos de autor ni recursos externos.

| Elemento | Decisión |
| --- | --- |
| Tipografía | [Fraunces](https://github.com/undercasetype/Fraunces) (variable, con eje óptico) para titulares y la itálica de acento; [Instrument Sans](https://github.com/Instrument/instrument-sans) para el texto. Ambas con licencia SIL OFL 1.1, autoalojadas con `@fontsource-variable` y limitadas a los subconjuntos latin y latin-ext. |
| Paleta | Un solo tema oscuro: fondo `#060608`, superficies `#0f0e12` y `#19171c`, texto marfil `#f3ece1` y acento ámbar `#e3a263`. Los colores viven como tokens semánticos (`canvas`, `surface`, `ink`, `muted`, `accent`, `invert`…) en [`web/src/index.css`](web/src/index.css). |
| Hero | Título, el frasco 3D sobre la palabra «Esencia» en tipografía gigante y tres cifras: fragancias vectorizadas (11.207), el tiempo que tardó tu equipo en calcular las recomendaciones (o `~13 ms` de referencia antes de calcular) y `0` rastreadores. |
| Frasco 3D | Ver abajo. |
| Comparador | Tabla técnica de tres columnas: *Tu perfil actual* (promedio de tu colección), *Mejor coincidencia* y *Joya oculta* (la primera recomendación con menos de 100 votos). Compara acordes con barras luminosas, similitud, novedad, calificación de la comunidad y la pirámide (salida, corazón y fondo). |
| Estructura | Barra superior mínima con la marca centrada; hero; *Mi colección* junto al *Detector de vacíos*; filtros; comparador; recomendaciones paginadas; pie con la navegación legal. Las secciones van numeradas (I–V) como en un catálogo. |
| Tarjetas | Puesto, marca, nombre, concentración y año; acordes principales; pirámide; barras de *Similitud*, *Novedad* y *Encaje*; calificación de la comunidad Parfumo (0–10) con los votos; uso estimado y un botón «Ver en el frasco». |
| Movimiento | Entradas suaves, brillo cobre al pasar el cursor y barras animadas. Con `prefers-reduced-motion` todo se desactiva, el desplazamiento deja de ser suave y el frasco 3D se cambia por la ilustración. |

### Frasco 3D

[`web/src/components/three/`](web/src/components/three/) dibuja el frasco con
[three.js](https://threejs.org/) sin cargar modelos `.glb`, texturas ni HDRI: todo es geometría y
texturas generadas en el navegador, así que la CSP no cambia.

- Cristal tallado con `MeshPhysicalMaterial` (transmisión, índice de refracción 1,52 y *clearcoat*),
  atomizador de metal cepillado con anisotropía, líquido interior, halo y partículas que flotan.
- Un entorno de estudio procedural (`PMREMGenerator`) da los reflejos, sin archivos externos.
- El color del líquido, el halo y las partículas sale de
  [`web/src/config/olfactoryPalette.ts`](web/src/config/olfactoryPalette.ts) y cambia con transición
  suave según lo que elijas: un perfume («Ver en el frasco»), tu perfil o los filtros de clima, momento
  y estilo. Hay cinco atmósferas: ámbar dorado, cítrico luminoso, madera ahumada, azul marino fresco y
  floral aterciopelado. El color es una representación de los acordes, no el color real del producto.
- Se gira arrastrando con el ratón o el dedo, o con dos botones accesibles por teclado.
- Se carga aparte con `React.lazy` y `Suspense` (unos 145 kB comprimidos) y solo si el navegador
  tiene WebGL 2 y no pide movimiento reducido. Si no, se muestra una ilustración SVG con los mismos
  colores, sin descargar three.js.
- Al desmontarse libera geometrías, materiales, texturas y el contexto WebGL, y se pausa cuando sale
  de la vista o la pestaña queda en segundo plano.
- Si el contexto WebGL se pierde o la escena lanza un error, `Showcase` cambia a la ilustración.
- Tamaño en pantalla: limita la resolución a 2× y se adapta al contenedor con `ResizeObserver`; en
  pantallas estrechas aleja la cámara para que el frasco quepa entero.

Los textos editables viven en [`web/src/config/siteConfig.ts`](web/src/config/siteConfig.ts) y la
paleta olfativa en `olfactoryPalette.ts`.

La calificación se rotula como «Comunidad Parfumo · N votos» y no como «verificada»: es la media que
publica la fuente y Scent Engine no la comprueba.

### Paginación

Nada de *scroll* infinito. Las recomendaciones (hasta 120) se reparten en páginas de **12 fragancias**
([`web/src/components/Pagination.tsx`](web/src/components/Pagination.tsx)):

- Botones *Anterior* y *Siguiente*, números de página (primera, última y vecinas de la actual, con
  elipsis) y un selector para saltar a cualquier página.
- Un indicador `Mostrando 13–24 de 120 fragancias · página 2 de 10`, anunciado a lectores de pantalla.
- Al cambiar de página, la vista se desplaza con suavidad al inicio de la grilla y el foco pasa al
  título de la sección, para que el teclado y los lectores de pantalla sigan el cambio.
- Si cambias la colección o los filtros, la paginación vuelve a la página 1.
- La lista usa `<ol start>` para que la numeración sea correcta en cada página, y la página actual
  lleva `aria-current="page"`.

## Funciones de la app

- **Mi colección, 100 % local.** Buscador con autocompletado accesible (teclado, sin tildes,
  ordenado por coincidencia y popularidad) para añadir o quitar perfumes. Se guarda en `localStorage`.
- **Añadir fragancia.** Perfumes que no están en el catálogo, guardados en local y propuestos al
  catálogo vía GitHub si quieres (ver *Fragancias personalizadas y propuestas vía GitHub*).
- **Respaldo `.json`.** Exporta tu colección, tus fragancias personalizadas y tus filtros a un archivo en tu dispositivo e impórtalo
  en otro navegador. Antes de elegir el archivo hay que marcar una casilla de consentimiento que
  explica qué se lee y qué se guarda; esa autorización vale solo para esa importación y no se
  almacena. El archivo se valida con un esquema `z.strictObject` estricto (límite de 128 KB, IDs con
  formato fijo, sin duplicados ni campos desconocidos) y, si algo falla, se rechaza completo. El
  respaldo exportado guarda solo la fecha, sin la hora.
- **Recomendaciones paginadas.** Hasta 120 resultados en páginas de 12 (ver *Paginación*).
- **Frasco 3D y comparador.** Cualquier recomendación, tu perfil o tus filtros se pueden ver en el
  frasco, que cambia de color según los acordes, y la tabla compara tu perfil con la mejor
  coincidencia y con una joya oculta.
- **Filtros contextuales**, **Nivel de Novedad**, **Clásicos ↔ Joyas ocultas** y **lista negra**
  (ver arriba). Las preferencias también se guardan en local.
- **PWA instalable y offline.** Manifiesto, iconos (incluido uno *maskable*) y un service worker que
  el build genera con la lista exacta de archivos y una versión derivada de su contenido. Solo guarda
  en caché archivos públicos del propio origen, nunca datos del usuario.
- **Legal y transparencia.** Un aviso inicial y seis documentos (ver abajo), enlazados desde el pie.

## Legal y transparencia

Cada documento se abre en un modal sobre `<dialog>` nativo y tiene su propia dirección, así que se
puede enlazar directamente y el botón *Atrás* del navegador lo cierra. Los textos están en
[`web/src/components/LegalContent.tsx`](web/src/components/LegalContent.tsx).

| Documento | Ancla | Qué cubre |
| --- | --- | --- |
| Política de Privacidad | `#privacidad` | Funcionamiento 100 % local, tabla con las cuatro claves de `localStorage` y su contenido, qué pasa al usar «Proponer al catálogo» (GitHub, reporte público, nada se envía sin tu acción), derechos del titular (Ley 1581 de 2012), alojamiento en Cloudflare Pages y caché de la PWA. |
| Términos y Condiciones | `#terminos` | Naturaleza de la herramienta, carácter orientativo (Ley 1480 de 2011), uso no comercial, ausencia de garantías y ley colombiana aplicable. |
| Política de Cookies y Analíticas | `#cookies` | El sitio no crea cookies ni usa analíticas propias o de terceros, y la CSP bloquearía cualquier script externo; por eso no hay banner. |
| Política de Reembolsos y Aclaración Comercial | `#reembolsos` | Herramienta gratuita: no vende perfumes, no procesa pagos, no tiene afiliados ni relación con las marcas. Las compras se gestionan con el vendedor. |
| Advertencia Dermatológica | `#dermatologia` | Riesgo de irritación y alergias, prueba en piel o con decants de 24 a 48 horas antes de comprar (Ley 1480 de 2011). |
| Datos del Proyecto y Atribución | `#atribucion` | Fuente, suplementos curados y su origen, cambios realizados sobre los datos, CC BY-NC-SA 4.0 para los datos, MIT para el código y para three.js, OFL para las fuentes e ISC para los iconos. |

Las direcciones antiguas (`#advertencia-dermatologica`, `#datos-y-atribucion`) siguen abriendo el
mismo documento.

Clima, momento del día, estilo y familias aparecen siempre como estimaciones calculadas a partir de los
acordes, tanto en los filtros como en las tarjetas y en el detector de vacíos.

## Accesibilidad (WCAG 2.2 AA)

| Criterio | Cómo se aplica |
| --- | --- |
| Contraste | Cada par texto/fondo del tema oscuro supera 4,5:1 (el más justo llega a 6,2:1) y cada borde de control supera 3:1. El texto principal sobre `#060608` llega a 17:1 y el ámbar a 9:1. La palabra gigante del hero es decorativa y queda fuera del árbol de accesibilidad. |
| Teclado | Todo funciona sin ratón. El enlace *Saltar al contenido* es lo primero que recibe el foco. El buscador sigue el patrón *combobox* de WAI-ARIA (flechas, `Enter` para elegir, `Escape` para limpiar). Filtros con radios nativos, paginación con botones y un `<select>`, y modales que atrapan el foco, cierran con `Escape` y lo devuelven al enlace que los abrió. |
| Foco visible | Anillo de 2 px con separación en todos los controles, con un color propio sobre los bloques obsidiana. |
| Nombres accesibles | Los botones de solo icono llevan `aria-label` descriptivo (por ejemplo, «Quitar Sauvage de Dior de tu colección»). Los iconos decorativos van con `aria-hidden`. El lienzo 3D es decorativo; la figura que lo contiene tiene un pie de foto en vivo que dice qué muestra el frasco, y la ilustración de respaldo tiene `role="img"` con su descripción. |
| Estados sin depender del color | El detector de vacíos combina icono, texto y número (*Vacío (0)*, *Escaso (1)*, *Cubierto (2)*). Las barras de puntaje muestran siempre el porcentaje. |
| Anuncios | El número de sugerencias del buscador, el indicador de paginación y los mensajes de importar o borrar datos se anuncian con regiones `aria-live`. |
| Movimiento | Se respeta `prefers-reduced-motion`: sin animaciones, sin desplazamiento suave y con el frasco ilustrado en lugar del 3D. |
| Foco al elegir | «Ver en el frasco» lleva la vista y el foco al frasco, y «Volver a donde estaba» los devuelve al botón de origen. |
| Objetivos táctiles | Las acciones principales, las opciones de filtro y la paginación miden 44 px de alto. Los controles secundarios (quitar un chip, *Buscar* en el detector de vacíos, pestañas del modal legal, píldora de la barra superior) miden entre 32 y 40 px, por encima del mínimo de 24 px que exige WCAG 2.2 AA. |

Estas comprobaciones se hicieron en Chromium con GPU real y sin WebGL: recorrido completo con teclado
y foco visible, contraste medido en todo el texto visible, ningún control sin nombre accesible, ningún
SVG informativo sin texto alternativo, sin desbordamiento horizontal en 390 px, consola limpia y sin
peticiones a otros orígenes.

## Seguridad y privacidad por diseño

| Medida | Cómo se aplica |
| --- | --- |
| Zero-Backend | Sitio 100 % estático. No hay servidor, base de datos remota, API, analítica ni cookies. No existe un lugar donde puedan filtrarse datos de usuarios porque nunca salen del dispositivo. |
| Almacenamiento local | La colección y las preferencias viven en `localStorage` bajo claves versionadas. El botón "Borrar mis datos" elimina todo lo que la app guardó. El service worker solo guarda en caché archivos públicos. |
| Cabeceras HTTP estrictas | [`web/public/_headers`](web/public/_headers) aplica en Cloudflare Pages una CSP con `default-src 'none'` y sin `unsafe-inline` ni `unsafe-eval`, HSTS de 2 años, `X-Frame-Options: DENY`, `frame-ancestors 'none'`, `nosniff`, `Referrer-Policy: no-referrer`, `Permissions-Policy` restrictiva y COOP/CORP `same-origin`. |
| Validación con zod | El dataset, todo lo leído de `localStorage` y los respaldos `.json` importados pasan por esquemas `z.strictObject` con límites de tamaño, longitud, rango y coherencia de índices. Un dato inválido se descarta completo. |
| Minimización de datos | El pipeline trabaja con una lista blanca de columnas. De las 18 columnas de origen descarta 8 (`description`, `reviews`, `source_url`, `perfumer`, metadatos del crawler) y limpia HTML y enlaces residuales en el resto. El JSON final no contiene ninguna URL externa. |
| Sin terceros en el navegador | Fuentes autoalojadas y empaquetadas en `/assets` (sin Google Fonts ni CDNs), iconos SVG empaquetados, three.js empaquetado y un frasco 3D sin modelos ni texturas externas. La CSP solo permite el propio origen. |
| Cadena de suministro | Dataset fijado a un commit de Hugging Face con verificación SHA-256, dependencias de fuentes en versión exacta, `npm ci` con lockfile, workflow de CI con permisos de solo lectura, despliegue con Wrangler en versión exacta (sin acciones de terceros) y token de Cloudflare limitado al entorno `production` de `main`, y sin source maps en producción. |

### Cumplimiento normativo

- **Ley 1581 de 2012 (Colombia, protección de datos personales).** La aplicación no recolecta, transmite
  ni almacena datos personales en servidores. La información de la colección queda en el
  navegador del titular, que la controla y puede suprimirla en cualquier momento. Importar un
  respaldo exige una autorización expresa en cada importación, y la política de privacidad detalla
  exactamente qué claves se guardan. La única forma de que algo salga del navegador es «Proponer al
  catálogo», y depende por completo de la persona: el enlace abre GitHub con los datos de esa
  fragancia (nombre, marca, acordes y notas) y es ella quien decide publicarlos.
- **Ley 1480 de 2011 (Estatuto del Consumidor).** Las recomendaciones se presentan como
  orientativas, sin precios, sin enlaces de afiliado y sin sugerir relación comercial con las marcas,
  para no inducir a error al usuario. Las estimaciones de uso se rotulan como tales, la calificación
  se atribuye a la comunidad Parfumo y hay una advertencia dermatológica visible. Los suplementos
  curados se rotulan como tales y no muestran calificación ni votos, porque Parfumo no los respalda en
  el dataset.
- **Licencia de los datos.** El espejo de Hugging Face declara la licencia como `unknown` y el
  dataset original de Kaggle ya no está disponible. Por prudencia, los datos derivados
  (`perfumes_db.json`) se comparten bajo
  [CC BY-NC-SA 4.0](https://creativecommons.org/licenses/by-nc-sa/4.0/), la misma licencia que la
  autora original usa en su dataset equivalente de Fragrantica. El proyecto es no comercial y la
  atribución es visible en la interfaz. El código es MIT (ver [`LICENSE`](LICENSE)).

## Ejecutar en local

Requisitos: Python 3.11+ y Node.js 20.19+ (recomendado 24 LTS).

### 1. Pipeline de datos

```bash
cd pipeline
python -m venv .venv
source .venv/bin/activate        # Windows: .venv\Scripts\activate
pip install -r requirements.txt
```

```bash
python build_dataset.py --download        # descarga, verifica y procesa
python build_dataset.py --min-votes 50    # reprocesa lo que ya está en raw_data/
python build_dataset.py --no-supplements  # sin el catálogo suplementario
python -m unittest discover -s tests -v   # pruebas del validador y del ETL (también en CI)
```

`--download` obtiene `data.parquet` de
[`junyeong-nero/perfume-dataset`](https://huggingface.co/datasets/junyeong-nero/perfume-dataset)
en un commit fijo, comprueba su SHA-256 y lo guarda en `pipeline/raw_data/` (ignorada por Git).
El script también acepta otros archivos Parquet, JSONL o CSV con `--input`. Informa qué columnas
descartó y aborta si el JSON resultante supera 2,5 MB (`--max-mb`). Con la misma entrada, la salida
es idéntica salvo por la fecha de generación.

### 2. Aplicación web

```bash
cd web
npm ci
npm run dev          # http://localhost:5173
npm run typecheck    # TypeScript estricto
npm run lint
npm run build        # genera web/dist
npm run preview      # sirve el build de producción
```

### 3. Despliegue en Cloudflare Pages

| Ajuste | Valor |
| --- | --- |
| Directorio raíz | `web` |
| Comando de build | `npm run build` |
| Directorio de salida | `dist` |

El sitio de producción se publica por subida directa con Wrangler (proyecto `scent-engine`). Cada push
a `main` lo despliega automáticamente el job `deploy` de
[`.github/workflows/ci.yml`](.github/workflows/ci.yml), solo si typecheck, lint y build pasan. Usa el
entorno `production` de GitHub, restringido a `main`, con:

| Nombre | Tipo | Valor |
| --- | --- | --- |
| `CLOUDFLARE_API_TOKEN` | secreto del entorno | token con permiso *Account → Cloudflare Pages → Edit* |
| `CLOUDFLARE_ACCOUNT_ID` | variable del entorno | ID de la cuenta de Cloudflare |

Despliegue manual (por ejemplo, desde una rama):

```bash
cd web
npm run build
npx wrangler@4 pages deploy dist --project-name scent-engine --branch main
```

`perfumes_db.json` se versiona en el repositorio para que Cloudflare no necesite ejecutar Python.
El archivo `_headers` se copia a `dist/` automáticamente.

## Estructura

```
scent-engine/
├── .github/workflows/ci.yml   # typecheck, lint, build y pruebas del pipeline; deploy en push a main
├── LICENSE                    # MIT (código)
├── docs/screenshots/          # capturas del README (versión desplegada)
├── pipeline/
│   ├── build_dataset.py       # ETL: Parquet -> vectores dispersos ponderados
│   ├── supplements.py         # validador estricto del catálogo suplementario
│   ├── data/supplements.json  # suplementos curados (con fuentes públicas)
│   ├── tests/                 # pruebas (unittest): validador e integración en el ETL
│   ├── requirements.txt
│   └── raw_data/              # datos crudos de Hugging Face (ignorado por Git)
└── web/
    ├── public/
    │   ├── _headers           # CSP, HSTS y demás cabeceras
    │   ├── manifest.webmanifest
    │   ├── icons/             # iconos PWA (generados por scripts/generate-icons.mjs)
    │   └── data/              # perfumes_db.json
    ├── pwa/sw.template.js     # service worker; vite.config.ts le inyecta versión y precache
    ├── scripts/generate-icons.mjs
    └── src/
        ├── components/
        │   ├── Layout.tsx     # barra superior, hero y pie con la navegación legal
        │   ├── Art.tsx        # gráficos SVG propios (monograma, mini pirámide)
        │   ├── Showcase.tsx   # escenario del frasco: 3D diferido o ilustración SVG
        │   ├── three/         # escena procedural (bottleScene.ts), PerfumeBottle3D, respaldo SVG
        │   ├── Comparator.tsx # perfil vs mejor coincidencia vs joya oculta
        │   ├── CollectionPanel.tsx, GapPanel.tsx, FiltersPanel.tsx
        │   ├── CustomFragranceDialog.tsx  # modal «Añadir fragancia»
        │   ├── Recommendations.tsx, RecommendationCard.tsx, Pagination.tsx
        │   ├── LegalDialog.tsx, LegalContent.tsx   # modal y textos legales
        │   └── ui.ts          # clases compartidas (píldoras, campos) y scroll accesible
        ├── index.css          # fuentes autoalojadas, tokens de color y movimiento reducido
        ├── lib/engine.ts      # coseno, novedad, popularidad, contexto, MMR incremental
        ├── lib/pyramid.ts     # pirámide olfativa a partir de los pesos de cada nota
        ├── config/siteConfig.ts       # textos editables, métricas, tamaños de página y metadatos legales
        ├── config/olfactoryPalette.ts # atmósferas de color del frasco según acordes y filtros
        ├── hooks/             # useScentEngine (estado y cálculo), useBottleTone, useReducedMotion
        ├── lib/legal.ts       # anclas de los documentos legales y sus alias
        ├── lib/context.ts     # clima, momento, estilo y familias estimados; detector de vacíos
        ├── lib/schema.ts      # esquema zod del formato v3 (con suplementos) e hidratación
        ├── lib/custom.ts      # fragancias personalizadas: esquema zod, vector y enlace de propuesta
        ├── lib/prefs.ts       # esquemas zod de colección y preferencias
        ├── lib/storage.ts     # localStorage validado
        ├── lib/backup.ts      # exportar/importar respaldo .json validado
        └── App.tsx
```

## Créditos y licencias

- **Datos:** comunidad de [Parfumo](https://www.parfumo.com/). Recopilados por
  [Olga G.](https://www.kaggle.com/olgagmiufana1), curados por Nicolas Foss para
  [TidyTuesday 2024-12-10](https://github.com/rfordatascience/tidytuesday/tree/main/data/2024/2024-12-10)
  y publicados en Hugging Face como
  [`junyeong-nero/perfume-dataset`](https://huggingface.co/datasets/junyeong-nero/perfume-dataset).
  Los datos derivados se distribuyen bajo CC BY-NC-SA 4.0.
- **Código:** licencia [MIT](LICENSE).
- **Tipografías:** Fraunces e Instrument Sans, licencia SIL Open Font License 1.1.
- **Iconos:** [Lucide](https://lucide.dev/), licencia ISC.
- **Motor 3D:** [three.js](https://threejs.org/), licencia MIT.

Este proyecto no está afiliado a Parfumo ni a ninguna de las marcas mencionadas. Las calificaciones
se muestran en la escala original de Parfumo (0 a 10).
