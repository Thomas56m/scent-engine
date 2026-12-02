# Scent Engine: reglas del proyecto

Recomendador de perfumes que corre por completo en el navegador. `pipeline/` (Python) genera
`web/public/data/perfumes_db.json`; `web/` (Vite + React + TypeScript + Tailwind) lo consume y se
publica en Cloudflare Pages.

## Arquitectura: Zero-Backend

- No hay servidor propio, base de datos remota, API de terceros, analítica ni cookies. El sitio es
  100 % estático.
- Ninguna funcionalidad puede enviar datos del usuario fuera del navegador. Prohibido añadir
  `fetch` a orígenes externos, SDKs de tracking, píxeles o fuentes/CDNs de terceros.
- El único recurso remoto permitido es el propio origen (`/data/perfumes_db.json`, `/assets/*`).
- Si una tarea parece requerir backend, detente y consúltalo antes de implementar nada.

## Almacenamiento

- La única persistencia permitida es `localStorage`, con claves bajo el prefijo `scent-engine:` y
  versionadas (por ejemplo `scent-engine:collection:v1`).
- No usar `sessionStorage`, IndexedDB, cookies ni Cache API para datos del usuario.
- Todo acceso va en `try/catch` (modo privado, cuota llena) y la app debe seguir funcionando sin él.
- Toda lectura/escritura pasa por `web/src/lib/storage.ts`.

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

## Cumplimiento normativo (Colombia)

- **Ley 1581 de 2012 (Habeas Data)**: el proyecto no recolecta ni trata datos personales en
  servidores. La colección queda solo en el dispositivo del usuario, que puede borrarla en cualquier
  momento ("Borrar mis datos"). Cualquier cambio que implique recolectar datos personales requiere
  aviso de privacidad, autorización previa y finalidad explícita, y debe consultarse antes.
- **Ley 1480 de 2011 (Estatuto del Consumidor)**: la información mostrada debe ser veraz y no
  inducir a error. Las recomendaciones se presentan como orientativas, sin precios, sin enlaces de
  afiliado y sin sugerir relación comercial con las marcas.

## Licencia y atribución de datos

- El dataset proviene del Fragrantica.com Fragrance Dataset (Kaggle) bajo **CC BY-NC-SA 4.0**.
- La atribución debe estar visible en la interfaz y en el README. Uso no comercial: no añadir
  monetización, anuncios ni afiliados. Los datos derivados (`perfumes_db.json`) se distribuyen bajo
  la misma licencia.
- El pipeline minimiza datos: descarta textos editoriales, reseñas, URLs de fotos y de fichas.

## Comandos

```bash
# Pipeline
cd pipeline && python -m venv .venv && source .venv/bin/activate
pip install -r requirements.txt && python build_dataset.py

# Web
cd web && npm ci
npm run dev          # desarrollo
npm run typecheck    # tsc --noEmit sobre tsconfig.app.json y tsconfig.node.json
npm run lint         # oxlint
npm run build        # build de producción
```

Antes de dar una tarea por terminada en `web/`, ejecuta `npm run typecheck`, `npm run lint` y
`npm run build`.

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
