# Scent Engine

[![CI](https://github.com/Thomas56m/scent-engine/actions/workflows/ci.yml/badge.svg)](https://github.com/Thomas56m/scent-engine/actions/workflows/ci.yml)
![TypeScript](https://img.shields.io/badge/TypeScript-strict-3178c6)
![Zero Backend](https://img.shields.io/badge/backend-none-2ea44f)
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

## Arquitectura

```mermaid
flowchart LR
    A[(CSV de Kaggle<br/>Fragrantica)] --> B

    subgraph P["/pipeline · Python (offline)"]
        B[Limpieza y minimización<br/>pandas] --> C[Ponderación piramidal<br/>+ acordes]
        C --> D[Vectorización dispersa + L2<br/>scikit-learn]
        D --> E[Popularidad logarítmica]
    end

    E --> F[/perfumes_db.json<br/>vocabulario + índices y pesos/]

    subgraph W["/web · navegador del usuario"]
        G[Validación con zod] --> H[Motor matemático<br/>coseno · penalización · MMR]
        H --> I[UI React]
        I <--> J[(localStorage)]
    end

    F --> G
    W -.build estático.-> K[Cloudflare Pages<br/>CDN + cabeceras de seguridad]
```

El trabajo pesado (limpiar el CSV completo y vectorizarlo) ocurre una sola vez, fuera de línea. El
resultado es un JSON estático con vectores dispersos: cada perfume guarda solo los índices de las
notas que tiene y su peso (`{"i": [3, 17, 42], "w": [0.49, 0.35, 0.21]}`), lo que mantiene el archivo
pequeño. El navegador descarga ese archivo, lo valida y hace todos los cálculos localmente.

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
($0.8 \cdot \max(0.2,\ 1 - 0.1\,r)$). Luego cada vector se normaliza:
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

Con votos en escala lineal, un perfume con 30 000 votos pesaría 100 veces más que uno con 300. En
escala logarítmica la diferencia del divisor es 1.35 frente a 1.19: los superventas pierden su
ventaja automática pero la afinidad sigue mandando. El pipeline exige además un mínimo de 30 votos
para que las notas de cada perfume tengan un respaldo razonable.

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
| Minimización de datos | El pipeline trabaja con una lista blanca de columnas. Descarta textos editoriales, reseñas de usuarios, URLs de fotos y de fichas, y limpia HTML y enlaces residuales. |
| Cadena de suministro | `npm ci` con lockfile, workflow de CI con permisos de solo lectura y sin source maps en producción. |

### Cumplimiento normativo

- **Ley 1581 de 2012 (Colombia, protección de datos personales).** La aplicación no recolecta, transmite
  ni almacena datos personales en servidores. La información de la colección queda en el
  navegador del titular, que la controla y puede suprimirla en cualquier momento.
- **Ley 1480 de 2011 (Estatuto del Consumidor).** Las recomendaciones se presentan como
  orientativas, sin precios, sin enlaces de afiliado y sin sugerir relación comercial con las marcas,
  para no inducir a error al usuario.
- **Licencia de los datos.** El dataset de origen se distribuye bajo
  [CC BY-NC-SA 4.0](https://creativecommons.org/licenses/by-nc-sa/4.0/). La atribución es visible en
  la interfaz, el proyecto es no comercial y `perfumes_db.json` se comparte bajo la misma licencia.

## Ejecutar en local

Requisitos: Python 3.11+ y Node.js 20.19+ (recomendado 24 LTS).

### 1. Pipeline de datos

```bash
cd pipeline
python -m venv .venv
source .venv/bin/activate        # Windows: .venv\Scripts\activate
pip install -r requirements.txt
```

Descarga el [Fragrantica.com Fragrance Dataset](https://www.kaggle.com/datasets/olgagmiufana1/fragrantica-com-fragrance-dataset)
de Kaggle y coloca el CSV en `pipeline/raw_data/` (la carpeta está ignorada por Git). Después:

```bash
python build_dataset.py                                   # usa el primer .csv de raw_data/
python build_dataset.py --input raw_data/fra_cleaned.csv --min-votes 50
```

El script detecta separador y codificación, informa qué columnas descartó y escribe
`web/public/data/perfumes_db.json`.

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
├── pipeline/
│   ├── build_dataset.py       # ETL: CSV -> vectores dispersos ponderados
│   ├── requirements.txt
│   └── raw_data/              # CSV de Kaggle (ignorado por Git)
└── web/
    ├── public/
    │   ├── _headers           # CSP, HSTS y demás cabeceras
    │   └── data/              # perfumes_db.json
    └── src/
        ├── lib/engine.ts      # coseno, penalización de popularidad, MMR
        ├── lib/schema.ts      # esquemas zod del dataset
        ├── lib/storage.ts     # localStorage validado
        └── App.tsx
```

## Créditos

Datos: Fragrantica.com Fragrance Dataset, publicado en Kaggle bajo CC BY-NC-SA 4.0. Este proyecto no
está afiliado a Fragrantica ni a ninguna de las marcas mencionadas.
