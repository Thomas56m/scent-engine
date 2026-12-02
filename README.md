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

![Pestaña Descubrir de Scent Engine: a la izquierda el titular «Tu próxima fragancia», el texto de entrada y el interruptor «Compra segura»; a la derecha un frasco de perfume 3D con líquido ámbar, atomizador de metal cepillado y la palabra «Esencia» en tipografía gigante al fondo](docs/screenshots/hero-3d.webp)

<table>
  <tr>
    <td width="62%"><img src="docs/screenshots/comparator.webp" alt="Comparador de tres fragancias fijadas (Khamrah Dukhan, Shaghaf Oud Elixir y Sauvage Parfum) con segmento, posicionamiento orientativo, duración, estela, índice de aceptación y confianza, cada dato con su procedencia, más barras de acordes y pirámide olfativa"></td>
    <td width="38%"><img src="docs/screenshots/mobile-390.webp" alt="Vista móvil de 390 px: las cuatro pestañas en dos filas, el titular, el texto de entrada y el interruptor «Compra segura»"></td>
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
| Perfumes vectorizados | 15 073: 15 062 de Parfumo con al menos 15 votos y 11 suplementos curados |
| Notas olfativas únicas | 3 048 |
| Acordes | 21 |
| Marcas | 989 |
| Valores no nulos | 190 827 (12,7 por perfume) |
| Segmento por casa | 7 362 nicho · 6 592 diseñador · 867 clásicos · 252 árabes |
| Posicionamiento orientativo | 6 813 `$$` · 3 535 `$` · 2 097 `$$$` · 2 628 sin datos (casa sin clasificar) |
| Tamaño de `perfumes_db.json` | 2,22 MB (límite del pipeline: 2,5 MB) |

## Arquitectura

```mermaid
flowchart LR
    A[(Parquet de Hugging Face<br/>Parfumo · 42 095 registros)] --> B

    subgraph P["/pipeline · Python (offline)"]
        B[Limpieza y minimización<br/>pandas] --> C[Capa de cada nota<br/>+ rango de acordes]
        C --> D[Segmento y posicionamiento<br/>por casa · houses.json]
        D --> E[Codificación compacta<br/>diccionarios + tuplas]
    end

    E --> F[/perfumes_db.json<br/>2,22 MB/]

    subgraph W["/web · navegador del usuario"]
        G[Validación con zod<br/>+ TF-IDF por capas<br/>+ popularidad log] --> H[Motor matemático<br/>afinidad · bayesiana · aceptación · MMR]
        H --> I[UI React]
        I <--> J[(localStorage)]
    end

    F --> G
    W -.build estático.-> K[Cloudflare Pages<br/>CDN + cabeceras de seguridad]
```

El trabajo pesado (limpiar los 42 095 registros, asignar capas y clasificar las casas) ocurre una sola
vez, fuera de línea. El resultado es un JSON estático y compacto. Las marcas, concentraciones,
segmentos y posicionamientos van en diccionarios, y cada perfume es una tupla posicional.

El formato va por la **versión 4** del esquema (`version: 4`). Cada perfume es una tupla:

```jsonc
// [id, nombre, marca, concentración, año, rating (0-10), votos,
//  índices del vocabulario, códigos de capa, segmento, posicionamiento | null, base de la clasificación]
["13n1wu02", "Joop! Homme", 552, 73, 1989, 6.9, 2732,
 [9, 13, 17, 18, 19, 249, 687, 1286, …],
 [14, 11, 13, 10, 12, 1, 2, 2, …],
 3, 0, 0]
```

Los **códigos de capa** (`layerCodes`) dicen de dónde sale cada término: `1` salida, `2` corazón,
`3` fondo, `4` nota sin capa conocida (`otherNotes` de un suplemento o notas de una fragancia
personalizada) y `10 + r` para el acorde en la posición `r` de la lista de la fuente (hasta `39`). Si
una nota figura en varias capas, se queda la más profunda. El archivo ya no lleva pesos: el navegador
calcula el TF-IDF a partir de estos códigos (ver *El algoritmo*).

`segment` indexa `segments` (`designer`, `niche`, `arab`, `classic`), `tier` indexa `tiers`
(`accessible`, `mid_range`, `luxury_niche`) o es `null`, y la base (`bases`) dice si la clasificación
viene de la lista de casas (`house`), de un ajuste a mano en `supplements.json` (`manual`) o de una
heurística para casas sin clasificar (`heuristic`). Además:

- `minVotes` registra el umbral de votos usado (15).
- `supplements.ids` lista los suplementos curados.
- `creatorPicks` guarda etiquetas curadas de creadores (`[id, creador, etiqueta]`) **sin URLs**. Hoy la
  lista está vacía a propósito: solo se llena con reseñas comprobadas a mano.

El esquema zod ([`web/src/lib/schema.ts`](web/src/lib/schema.ts)) comprueba la coherencia entre
códigos y términos (un acorde nunca lleva código de nota y viceversa), que cada suplemento exista con
rating nulo y 0 votos y que cada etiqueta de creador apunte a un perfume existente. Los IDs se derivan
del nombre con la misma limpieza que en la versión 3, así que las colecciones guardadas siguen
funcionando: los 11 207 IDs anteriores están todos en el nuevo catálogo.

El navegador descarga el archivo, lo valida con zod, construye los vectores y hace todos los cálculos
localmente. En Chromium 148 sobre un portátil Apple Silicon, descargar y parsear los 15 071 perfumes
toma unos 20 ms y calcular las 120 recomendaciones que se paginan, unos 12 ms (mediana de 8 medidas).

La interfaz reconstruye la pirámide olfativa de cada perfume (salida, corazón y fondo) directamente de
los códigos ([`web/src/lib/pyramid.ts`](web/src/lib/pyramid.ts)). Si a una ficha le faltan capas, se
marca como «Datos parciales».

### Front-end modular

La aplicación web separa lo que se edita a mano (textos y colores), el estado y el cálculo, y la
escena 3D:

```mermaid
flowchart TB
    subgraph CFG["src/config · lo editable"]
        SC[siteConfig.ts<br/>textos, métricas, tamaños, legales]
        EC[engineConfig.ts<br/>pesos y constantes del motor]
        OP[olfactoryPalette.ts<br/>acordes, climas y estilos → atmósfera]
    end
    subgraph HK["src/hooks · estado"]
        SE[useScentEngine<br/>catálogo, colección, filtros, rank]
        BT[useBottleTone<br/>qué color toma el frasco]
    end
    subgraph UI["src/components"]
        APP[App.tsx<br/>4 pestañas] --> SH[Showcase.tsx]
        APP --> REC[Recommendations.tsx]
        APP --> EXP[Explorer.tsx]
        APP --> PIN[PinnedComparator.tsx<br/>+ Comparator.tsx]
        APP --> DD[DetailDrawer.tsx]
        SH -->|React.lazy si hay WebGL 2| P3[three/PerfumeBottle3D.tsx]
        SH -->|sin WebGL o movimiento reducido| FB[three/BottleFallback.tsx]
        P3 --> BS[three/bottleScene.ts<br/>escena procedural]
    end
    SE --> APP
    BT --> SH
    OP --> BT
    SC --> UI
    LIB[src/lib<br/>engine, metrics, explore, context, pyramid, schema, storage] --> SE
    EC --> LIB
```

- **`src/config/`** guarda lo que se cambia sin tocar la lógica: los textos de la interfaz, las cifras
  del hero, el tamaño de página, los títulos de los documentos legales, la paleta olfativa y, en
  `engineConfig.ts`, todos los pesos y constantes del motor (las fórmulas de abajo los citan).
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

El dataset de Parfumo llega hasta 2024 y el pipeline descarta lo que tiene menos de 15 votos (antes
eran 30; bajar el umbral recuperó unos 3 860 perfumes). Para cubrir algunos huecos,
[`pipeline/data/supplements.json`](pipeline/data/supplements.json) añade perfumes a mano. Hoy son
once:

| Perfume | Por qué |
| --- | --- |
| Rasasi Hawas Malibu (2025) | Salió después del dataset. |
| Rasasi Hawas for Him (2015) | Está en el dataset de Parfumo, pero sin votos, así que el filtro de confianza lo descarta. En el catálogo sí está Hawas Ice (2023). |
| Lattafa Khamrah Dukhan (2025) y Asad Bourbon (2025) | Salieron después del dataset. |
| French Avenue Liquid Brun (2024) y Afnan 9PM Rebel (2024) | Salieron después del dataset. |
| YSL MYSLF Le Parfum (2024), Prada Paradigme (2025) y Kilian Old Fashioned (2024) | Salieron después del dataset. |
| Maison Francis Kurkdjian Baccarat Rouge 540 (2015) | Está en el dataset (fechado en 2016), pero sin votos ni pirámide, así que el filtro lo descarta. Los acordes vienen de esa fila de Parfumo; el año y las notas, de John Lewis y Scento. En el catálogo sí está su bruma para el cabello. |
| Lattafa Khamrah (2022) | No está en el dataset. Sus acordes se dedujeron de las notas. |

Cada entrada lleva marca, nombre, año, concentración, acordes (en orden de importancia y dentro de los
21 de Parfumo) y notas por capa, con al menos una fuente pública. Nunca calificaciones ni votos.
Si ninguna fuente pública consultable publica los acordes, la entrada lleva
`"accordsFrom": "notes"`: los acordes se dedujeron de las notas, y así queda registrado. Las claves
opcionales `segment` y `positioningTier` corrigen a mano la clasificación de la casa (la base pasa a
`manual`).
[`pipeline/supplements.py`](pipeline/supplements.py) valida el archivo de forma estricta: rechaza
claves desconocidas, acordes fuera del vocabulario, notas repetidas, fuentes que no sean `https` y
entradas que ya estén en el catálogo de Parfumo. Si algo falla, el build se detiene. Las fuentes se
quedan en ese archivo: `perfumes_db.json` no lleva URLs.

En la web, los suplementos salen con el rótulo «Suplemento curado · sin votos de Parfumo», en lugar de
la calificación. Para la popularidad reciben la mediana del catálogo: no tienen votos, pero eso no los
convierte en «joyas ocultas», así que ni se premian ni se castigan, y nunca aparecen como *Joya oculta*
en el comparador ni con la etiqueta «Poco conocido». En la puntuación reciben la confianza neutra
$C_0 = 0.5$: no se les inventa una calificación.

### Segmento y posicionamiento por casa

[`pipeline/data/houses.json`](pipeline/data/houses.json) agrupa unas 330 casas por segmento
(diseñador, nicho, árabe) y posicionamiento (`$` accesible, `$$` gama media, `$$$` lujo o nicho), y
[`pipeline/houses.py`](pipeline/houses.py) clasifica cada perfume:

- La casa se busca por su nombre sin tildes y sin la parte en árabe (`Lattafa / لطافة` → `lattafa`).
- Las líneas exclusivas (*Privé*, *Les Exclusifs*, *L'Art et la Matière*…) suben a `$$$`; los formatos
  ligeros (*body spray*, *hair mist*, *after shave*) bajan un escalón.
- Fuera de las casas árabes, lo lanzado antes de 1990 se marca como «clásico».
- Una casa que no está en la lista recibe segmento estimado (árabe si el nombre lo sugiere, nicho si
  no), posicionamiento `null` y base `heuristic`. La interfaz lo rotula «estimado» o «Sin datos».

El posicionamiento se muestra **siempre** con el texto «Posicionamiento orientativo por casa (no
constituye precio ni oferta comercial)» (Ley 1480 de 2011). No es un precio: Scent Engine no muestra
precios ni enlaces de compra.

### Etiquetas de creadores

[`pipeline/data/creator_picks.json`](pipeline/data/creator_picks.json) admite etiquetas curadas del
tipo «Reseñado en video por Gus Fragrance», cada una con una fuente `https` comprobada a mano y
validada por [`pipeline/creator_picks.py`](pipeline/creator_picks.py). La URL nunca se exporta. Hoy el
archivo está vacío: no se añade ninguna etiqueta sin haber visto la reseña. Ni el pipeline ni la web
descargan nada de TikTok, YouTube u otros sitios.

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

Todas las constantes están en
[`web/src/config/engineConfig.ts`](web/src/config/engineConfig.ts).

### 1. TF-IDF por capas de la pirámide

Un perfume se describe por su pirámide olfativa. Las notas de salida se evaporan en minutos y las de
fondo duran horas, así que el fondo define mejor el carácter del perfume. Además, una nota rara
(*oud*, *ambergris*) dice más que una omnipresente (*musk*, *bergamot*). Cada término $t$ del perfume
$p$ recibe:

$$
\operatorname{IDF}(t) = \ln\frac{N + 1}{\operatorname{df}(t) + 1} + 1,
\qquad
x_{p,t} = \lambda_{\text{capa}(t)} \cdot \operatorname{IDF}(t) \cdot \rho(t)
$$

$$
\lambda_{\text{salida}} = 0.85,\quad \lambda_{\text{corazón}} = 1.15,\quad \lambda_{\text{fondo}} = 1.35,\quad
\lambda_{\text{sin capa}} = 1.0,\quad \lambda_{\text{acorde}} = 1.20
$$

$N$ es el número de perfumes del catálogo y $\operatorname{df}(t)$, cuántos tienen el término. Para los
acordes, $\rho = \max(0.2,\ 1 - 0.1\,r)$ según su posición $r$ en la lista de la fuente; para las notas,
$\rho = 1$. Cada vector se normaliza: $\mathbf{v}_p = \mathbf{x}_p / \lVert \mathbf{x}_p \rVert_2$.

### 2. Afinidad re-normalizada por capas disponibles (A)

El perfil de la colección $C$ se guarda por capas. Muchas fichas no traen las tres capas, y una
pirámide incompleta no debería castigarse por lo que la fuente no publicó. Por eso, para cada
candidato $p$ el perfil se **restringe a las capas que $p$ sí tiene** ($L(p)$; las notas con capa y
las notas sin capa se comparan entre sí) antes de calcular el coseno:

$$
\mathbf{u}_{L(p)} = \sum_{c \in C} \mathbf{v}_c\big|_{L(p)},
\qquad
A(p) = \frac{\mathbf{u}_{L(p)} \cdot \mathbf{v}_p}{\lVert \mathbf{u}_{L(p)} \rVert\,\lVert \mathbf{v}_p \rVert} \in [0, 1]
$$

La **Afinidad de acordes** es el mismo coseno, restringido a los acordes. Las **Notas en común** son
las notas del candidato que aparecen en algún perfume de tu colección: un dato observado, no estimado.

Con filtros de clima, momento o estilo, la relevancia mezcla afinidad y encaje (ver *Filtros
contextuales*): $R(p) = 0.6\,A(p) + 0.4\,\overline{\operatorname{fit}}(p)$. Sin colección, $R$ es
solo el encaje.

### 3. Confianza bayesiana en la valoración (C)

Una media de 9/10 con 15 votos no vale lo mismo que una de 8/10 con 2 000. Con $v$ votos, media $r$,
media del catálogo $\mu$ y $m = 40$ votos «imaginarios»:

$$
B(p) = \frac{v\,r + m\,\mu}{v + m},
\qquad
C(p) = \operatorname{clamp}_{[0,1]}\!\left(\frac{B(p) - B_{p05}}{B_{p95} - B_{p05}}\right)
$$

$B_{p05}$ y $B_{p95}$ son los percentiles 5 y 95 de $B$ en el catálogo. Los suplementos curados y las
fragancias sin votos reciben $C_0 = 0.5$, con procedencia «estimado»: ni se premian ni se hunden, y no
se les inventa una calificación.

### 4. Índice de aceptación (M)

Estima qué tan fácil es que un perfume guste a mucha gente. **No mide cumplidos reales**, porque la
fuente no trae ese dato. Mezcla tres componentes y re-normaliza los pesos sobre los que existan:

$$
M(p) = \frac{\sum_k w_k\,M_k(p)}{\sum_k w_k},
\qquad k \in \{\text{consenso},\ \text{versatilidad},\ \text{agrado}\},
\qquad w = (0.45,\ 0.25,\ 0.30)
$$

- **Consenso** (solo con votos): $0.6\,C(p) + 0.4\,\pi_p$, con $\pi_p$ la popularidad logarítmica.
- **Versatilidad**: media de la entropía normalizada de las afinidades estimadas por estación y por
  momento del día, $H = -\sum_i q_i \ln q_i / \ln n$. Un perfume que encaja en todo puntúa alto.
- **Agrado de los acordes**: media ponderada de una tabla revisable de agrado general por acorde
  (fresco 0,90, cítrico 0,88, dulce 0,82… animal 0,25). Ningún acorde vale cero, así que una
  composición con oud se valora en proporción en vez de quedar vetada.

Sin acordes, el índice queda en «Sin datos».

### 5. Puntuación compuesta, «Compra segura» y joyas ocultas

$$
S(p) = w_a\,\hat R(p) + w_c\,C(p) + w_m\,M(p),
\qquad \hat R(p) = \frac{R(p)}{\max_{q} R(q)}
$$

| Modo | $w_a$ | $w_c$ | $w_m$ |
| --- | --- | --- | --- |
| «Compra segura» activada | 0,65 | 0,20 | 0,15 |
| «Compra segura» desactivada (por defecto) | 0,75 | 0,25 | 0 |

El control *Clásicos ↔ Joyas ocultas* ($h \in [0, 1]$) baja la confianza de forma continua y le pasa a
la afinidad lo que pierde, así que los pesos siempre suman 1:

$$
w_c' = w_c\,(1 - 0.8\,h), \qquad w_a' = w_a + (w_c - w_c')
$$

Después se aplica la inclinación de popularidad en escala logarítmica, con $\kappa = 1.0$:

$$
\pi_p = \frac{\ln(1 + n_p)}{\ln(1 + n_{\max})},
\qquad
S(p) \leftarrow S(p)\cdot e^{\kappa\,(1 - 2h)\,\pi_p}
$$

Con $h = 0.5$ la inclinación es neutra; hacia 0 favorece los clásicos muy votados y hacia 1 las joyas
con pocos votos, sin que la afinidad deje de mandar. Al final vienen el filtro de novedad y la
diversidad (MMR) de la sección 8.

### 6. Duración y estela estimadas

La fuente no trae votos de duración ni de estela, así que **siempre son estimaciones**. Con la
intensidad de la concentración $k$ (reglas por expresión regular: extrait 0,92, EdP 0,70, EdT 0,50,
colonia 0,30, *body mist* 0,18…), la tenacidad $\bar t$ y la proyección $\bar s$ medias de sus
acordes, y la proporción de notas de fondo $b$:

$$
\text{Duración} = 0.55\,k + 0.45\,\big(0.7\,\bar t + 0.3\,b\big),
\qquad
\text{Estela} = 0.55\,k + 0.45\,\bar s
$$

Si falta la concentración, cuenta solo la composición. Si faltan a la vez la concentración y la
pirámide, el resultado es «Sin datos». En pantalla llevan, además del valor, una palabra (*Corta*,
*Moderada*, *Larga*, *Muy larga*; *Cercana a la piel*, *Moderada*, *Notable*, *Intensa*).

### 7. Procedencia de cada dato

Cada campo analítico lleva uno de tres estados, con icono y texto (nunca solo color):

| Estado | Significa | Ejemplos |
| --- | --- | --- |
| `observed` · «Dato de la fuente» | Lo publica Parfumo o la ficha del perfume. | Pirámide (completa o parcial), confianza bayesiana con votos. |
| `estimated` · «Estimado» | Lo calcula Scent Engine a partir de otros datos. | Duración, estela, índice de aceptación, posicionamiento, $C_0$ sin votos. |
| `insufficient_data` · «Sin datos» | No hay con qué calcularlo, así que no se inventa. | Duración sin concentración ni pirámide, posicionamiento de una casa sin clasificar. |

La pirámide es `observed` con 1 a 3 capas; con menos de 3 se marca «Datos parciales».

### 8. Nivel de Novedad: filtro anti-redundancia por similitud de coseno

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
S(p) \leftarrow S(p)\,\big(1 - 0.5\,\nu\cdot\operatorname{smoothstep}(\tau - 0.3,\ \tau,\ m_p)\big)
$$

Con novedad 0 solo se eliminan los clones casi exactos ($\tau = 0.97$); con novedad 1 se descarta
todo lo que se parezca más de un 60 % a cualquier perfume tuyo. Cada recomendación muestra cuál es
su perfume más cercano en tu colección y con qué similitud.

Entre los candidatos restantes, la lista final se arma con *Maximal Marginal Relevance* para que las
recomendaciones tampoco se parezcan entre sí:

$$
p^{*} = \arg\max_{p \notin \mathcal{S}} \Big[\lambda\,S(p) - (1 - \lambda)\max_{s \in \mathcal{S}}\cos(\mathbf{v}_p, \mathbf{v}_s)\Big],
\qquad \lambda = 0.75
$$

La app pide 120 resultados a partir de los 480 mejores candidatos. Para que eso siga siendo rápido, la
similitud máxima de cada candidato con lo ya elegido se actualiza de forma incremental cada vez que se
elige uno, en lugar de recalcularse desde cero: el costo pasa a ser proporcional a $k \cdot |\text{pool}|$.

### 9. Filtros contextuales: clima, momento del día y estilo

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
R(p) = 0.6\,A(p) + 0.4\,\overline{\operatorname{fit}}(p)
$$

Sin colección, la relevancia es solo el encaje de contexto, así que la app también sirve para
explorar desde cero. La **lista negra** excluye cualquier perfume que contenga una de las notas o
acordes elegidos. En la interfaz, todo esto se presenta como estimación, no como dato del fabricante.

### 10. Detector de vacíos del armario olfativo

Con las mismas estimaciones, el panel cuenta cuántos perfumes de tu colección cubren cada clima, cada
momento del día y cada familia de acordes (una familia está presente si uno de sus acordes figura entre
los tres primeros del perfume). Cada fila queda como *Vacío* (0), *Escaso* (1) o *Cubierto* (2 o más),
y el botón *Buscar* aplica el filtro que rellena ese hueco.

La implementación está en [`web/src/lib/engine.ts`](web/src/lib/engine.ts),
[`web/src/lib/metrics.ts`](web/src/lib/metrics.ts) y [`web/src/lib/context.ts`](web/src/lib/context.ts),
con pruebas en `web/src/lib/__tests__/` (`npm test`), y el ETL en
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

La app se organiza en cuatro espacios de trabajo, con pestañas accesibles (`role="tablist"`, flechas,
Inicio y Fin). Cada pestaña tiene su ancla (`#descubrir`, `#explorar`, `#coleccion`, `#comparador`), y
las anclas antiguas (`#recomendados`, `#inicio`, `#frasco`) siguen funcionando.

- **Descubrir.** Estudio partido: título y controles a la izquierda (incluido el interruptor
  **Compra segura**, `role="switch"`), frasco 3D a la derecha, y debajo los filtros y las
  recomendaciones, de 12 en 12.
- **Explorador.** Todo el catálogo, sin depender de tu colección: búsqueda con espera (*debounce*),
  Categoría (Diseñador, Nicho, Árabe, Clásico), Posicionamiento ($, $$, $$$), acordes, notas que debe
  tener o no, y orden por relevancia, aceptación, valoración o fecha. 12 por página.
- **Mi colección y vacíos.** Tu armario, el detector de vacíos, el respaldo `.json` y las fragancias
  personalizadas.
- **Comparador.** Fija hasta 3 perfumes desde cualquier tarjeta o detalle y compáralos lado a lado
  (segmento, posicionamiento, comunidad, duración, estela, aceptación, confianza, acordes y pirámide).
  Debajo sigue el comparador «Cara a cara», que enfrenta tu perfil con tus recomendaciones. Lo fijado
  no se guarda.
- **Detalle.** Panel lateral sobre `<dialog>` nativo, con una silueta SVG del frasco según el segmento
  y teñida por los acordes, métricas con su procedencia, pirámide y enlaces de búsqueda de reseñas en
  video (Gus Fragrance y El Veritas en TikTok, y YouTube). Los enlaces se arman con `URLSearchParams`,
  llevan solo el nombre y la marca, se abren en otra pestaña con `rel="noopener noreferrer"`, y la app
  nunca carga ni copia reseñas.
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
- **Frasco 3D.** Cualquier recomendación, tu perfil o tus filtros se pueden ver en el frasco, que
  cambia de color según los acordes. Se carga diferido, limita la densidad de píxeles a 1,5 y, en
  pantallas pequeñas o táctiles, usa menos partículas y menos segmentos.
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
npm run typecheck    # TypeScript estricto (app, Vite y pruebas)
npm run lint
npm test             # pruebas del motor (Vitest)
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
├── docs/screenshots/          # capturas del README (Chromium, WebP)
├── pipeline/
│   ├── build_dataset.py       # ETL: Parquet -> tuplas con códigos de capa (esquema v4)
│   ├── supplements.py         # validador estricto del catálogo suplementario
│   ├── houses.py              # segmento y posicionamiento por casa
│   ├── creator_picks.py       # validador de etiquetas de creadores (sin exportar URLs)
│   ├── data/supplements.json  # suplementos curados (con fuentes públicas)
│   ├── data/houses.json       # casas por segmento y posicionamiento
│   ├── data/creator_picks.json # etiquetas de creadores (vacío hasta revisar reseñas a mano)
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
        │   ├── WorkspaceTabs.tsx, workspaceNav.ts  # pestañas accesibles y anclas
        │   ├── Explorer.tsx, CatalogCard.tsx       # explorador del catálogo
        │   ├── DetailDrawer.tsx, BottleSilhouette.tsx, Provenance.tsx  # detalle, silueta SVG, procedencia
        │   ├── PinnedComparator.tsx                # comparador de hasta 3 fragancias fijadas
        │   ├── MassAppealSwitch.tsx, PerfumeMeta.tsx
        │   ├── Comparator.tsx # «Cara a cara»: perfil vs mejor coincidencia vs joya oculta
        │   ├── CollectionPanel.tsx, GapPanel.tsx, FiltersPanel.tsx
        │   ├── CustomFragranceDialog.tsx  # modal «Añadir fragancia»
        │   ├── Recommendations.tsx, RecommendationCard.tsx, Pagination.tsx
        │   ├── LegalDialog.tsx, LegalContent.tsx   # modal y textos legales
        │   └── ui.ts          # clases compartidas (píldoras, campos) y scroll accesible
        ├── index.css          # fuentes autoalojadas, tokens de color y movimiento reducido
        ├── lib/engine.ts      # afinidad por capas, puntuación compuesta, novedad, MMR incremental
        ├── lib/metrics.ts     # bayesiana, aceptación, duración y estela, con procedencia
        ├── lib/explore.ts     # filtros y orden del explorador
        ├── lib/creators.ts    # enlaces de búsqueda de reseñas (URLSearchParams)
        ├── lib/__tests__/     # pruebas (Vitest)
        ├── lib/pyramid.ts     # pirámide olfativa a partir de los códigos de capa
        ├── config/engineConfig.ts     # pesos y constantes del motor
        ├── config/siteConfig.ts       # textos editables, métricas, tamaños de página y metadatos legales
        ├── config/olfactoryPalette.ts # atmósferas de color del frasco según acordes y filtros
        ├── hooks/             # useScentEngine (estado y cálculo), useBottleTone, useReducedMotion
        ├── lib/legal.ts       # anclas de los documentos legales y sus alias
        ├── lib/context.ts     # clima, momento, estilo y familias estimados; detector de vacíos
        ├── lib/schema.ts      # esquema zod del formato v4 e hidratación (TF-IDF por capas)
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
- **Validación:** [zod](https://zod.dev/), licencia MIT.

Este proyecto no está afiliado a Parfumo ni a ninguna de las marcas mencionadas. Las calificaciones
se muestran en la escala original de Parfumo (0 a 10).
