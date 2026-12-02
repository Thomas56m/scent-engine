# Scent Engine

[![CI](https://github.com/Thomas56m/scent-engine/actions/workflows/ci.yml/badge.svg)](https://github.com/Thomas56m/scent-engine/actions/workflows/ci.yml)
![TypeScript](https://img.shields.io/badge/TypeScript-strict-3178c6)
![Zero Backend](https://img.shields.io/badge/backend-none-2ea44f)
![Code: MIT](https://img.shields.io/badge/code-MIT-blue)
![Data: CC BY-NC-SA 4.0](https://img.shields.io/badge/data-CC%20BY--NC--SA%204.0-lightgrey)

Recomendador de perfumes que corre entero en el navegador. Le dices qué perfumes tienes y te sugiere
otros que encajan con tu gusto, sin repetir lo que ya está en tu colección y sin empujarte siempre
hacia los mismos superventas.

**Demo en vivo:** _próximamente_ <!-- TODO: https://scent-engine.pages.dev -->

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
| Perfumes vectorizados | 11 205 (con al menos 30 votos) |
| Notas olfativas únicas | 2 771 |
| Acordes | 21 |
| Marcas | 885 |
| Valores no nulos | 144 024 (12,9 por perfume) |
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

```jsonc
// [id, nombre, marca, concentración, año, rating (0-10), votos, índices del vocabulario, pesos]
["9ky42shb", "Million", 695, 60, 2008, 6.7, 2633,
 [9, 13, 17, 18, 19, 84, 627, 1474, 1938, 2129, 2196],
 [48, 64, 72, 80, 56, 140, 100, 140, 60, 60, 100]]
```

Aquí `140` corresponde a notas de fondo (ámbar, cuero), `100` a notas de corazón, `60` a notas de
salida y `48`–`80` a los cinco acordes principales según su posición.

El navegador descarga ese archivo, lo valida con zod, normaliza cada vector (L2), calcula la
popularidad y hace todos los cálculos localmente. Validar y cargar los 11 205 perfumes toma unos
40 ms y cada recomendación unos 10 ms.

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

### 3. Amortiguación logarítmica de la popularidad

La popularidad entra en escala logarítmica, normalizada a $[0, 1]$, y actúa como penalización suave:

$$
\pi_p = \frac{\ln(1 + n_p)}{\ln(1 + n_{\max})},
\qquad
\operatorname{score}(p) = \frac{\operatorname{sim}(p)}{1 + \gamma\,\pi_p},
\quad \gamma = 0.35
$$

Con votos en escala lineal, el perfume más votado del dataset (2 732 votos) pesaría 91 veces más que
uno con 30. En escala logarítmica el divisor queda en 1,35 frente a 1,15: los superventas pierden su
ventaja automática pero la afinidad sigue mandando. Con una colección de prueba (Invictus y 1 Million
de Paco Rabanne), el promedio de votos de las diez recomendaciones baja de 121 con $\gamma = 0$ a 78
con $\gamma = 0.35$. El pipeline exige además un mínimo de 30 votos para que las notas de cada
perfume tengan un respaldo razonable.

### 4. Filtro anti-redundancia por similitud de coseno

Un candidato se descarta si es casi un duplicado de algo que ya tienes:

$$
\max_{c \in C} \cos(\mathbf{v}_p, \mathbf{v}_c) \ge \tau, \qquad \tau = 0.85
$$

Entre los candidatos restantes, la lista final se arma con *Maximal Marginal Relevance* para que las
recomendaciones tampoco se parezcan entre sí:

$$
p^{*} = \arg\max_{p \notin S} \Big[\lambda\,\operatorname{score}(p) - (1 - \lambda)\max_{s \in S}\cos(\mathbf{v}_p, \mathbf{v}_s)\Big],
\qquad \lambda = 0.75
$$

La implementación está en [`web/src/lib/engine.ts`](web/src/lib/engine.ts) y el ETL en
[`pipeline/build_dataset.py`](pipeline/build_dataset.py).

## Seguridad y privacidad por diseño

| Medida | Cómo se aplica |
| --- | --- |
| Zero-Backend | Sitio 100 % estático. No hay servidor, base de datos remota, API, analítica ni cookies. No existe un lugar donde puedan filtrarse datos de usuarios porque nunca salen del dispositivo. |
| Almacenamiento local | La colección vive en `localStorage` bajo claves versionadas. El botón "Borrar mis datos" elimina todo lo que la app guardó. |
| Cabeceras HTTP estrictas | [`web/public/_headers`](web/public/_headers) aplica en Cloudflare Pages una CSP con `default-src 'none'` y sin `unsafe-inline` ni `unsafe-eval`, HSTS de 2 años, `X-Frame-Options: DENY`, `frame-ancestors 'none'`, `nosniff`, `Referrer-Policy: no-referrer`, `Permissions-Policy` restrictiva y COOP/CORP `same-origin`. |
| Validación con zod | El dataset y todo lo leído de `localStorage` pasan por esquemas `z.strictObject` con límites de longitud, rango y coherencia de índices. Un dato inválido se descarta completo. |
| Minimización de datos | El pipeline trabaja con una lista blanca de columnas. De las 18 columnas de origen descarta 8 (`description`, `reviews`, `source_url`, `perfumer`, metadatos del crawler) y limpia HTML y enlaces residuales en el resto. El JSON final no contiene ninguna URL externa. |
| Cadena de suministro | Dataset fijado a un commit de Hugging Face con verificación SHA-256, `npm ci` con lockfile, workflow de CI con permisos de solo lectura y sin source maps en producción. |

### Cumplimiento normativo

- **Ley 1581 de 2012 (Colombia, protección de datos personales).** La aplicación no recolecta, transmite
  ni almacena datos personales en servidores. La información de la colección queda en el
  navegador del titular, que la controla y puede suprimirla en cualquier momento.
- **Ley 1480 de 2011 (Estatuto del Consumidor).** Las recomendaciones se presentan como
  orientativas, sin precios, sin enlaces de afiliado y sin sugerir relación comercial con las marcas,
  para no inducir a error al usuario.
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

`perfumes_db.json` se versiona en el repositorio para que Cloudflare no necesite ejecutar Python.
El archivo `_headers` se copia a `dist/` automáticamente.

## Estructura

```
scent-engine/
├── .github/workflows/ci.yml   # typecheck, lint y build en cada push/PR a main
├── LICENSE                    # MIT (código)
├── pipeline/
│   ├── build_dataset.py       # ETL: Parquet -> vectores dispersos ponderados
│   ├── requirements.txt
│   └── raw_data/              # datos crudos de Hugging Face (ignorado por Git)
└── web/
    ├── public/
    │   ├── _headers           # CSP, HSTS y demás cabeceras
    │   └── data/              # perfumes_db.json
    └── src/
        ├── lib/engine.ts      # coseno, penalización de popularidad, MMR
        ├── lib/schema.ts      # esquema zod del formato v2 e hidratación
        ├── lib/storage.ts     # localStorage validado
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

Este proyecto no está afiliado a Parfumo ni a ninguna de las marcas mencionadas. Las calificaciones
se muestran en la escala original de Parfumo (0 a 10).
