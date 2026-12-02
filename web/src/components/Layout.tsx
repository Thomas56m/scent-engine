import { ArrowDown, Info, ShieldCheck } from 'lucide-react'
import { count } from '../lib/format'
import { BrandGlyph, PyramidArt } from './Art'
import { LEGAL_DOCS, LEGAL_META } from '../lib/legal'
import { pillGhost, pillInvert, pillPrimary } from './ui'

/** Barra superior minimalista: marca centrada, anclas a la izquierda y privacidad a la derecha. */
export function SiteHeader() {
  return (
    <header className="sticky top-0 z-30 border-b border-line bg-canvas/90 backdrop-blur-md supports-[not(backdrop-filter:blur(1px))]:bg-canvas">
      <a
        href="#contenido"
        className="sr-only z-50 rounded-full bg-ink px-5 py-3 text-canvas focus:not-sr-only focus:absolute focus:top-2 focus:left-2"
      >
        Saltar al contenido
      </a>
      <div className="mx-auto grid h-16 max-w-7xl grid-cols-[1fr_auto_1fr] items-center gap-3 px-5 sm:px-8">
        <nav aria-label="Secciones" className="hidden md:block">
          <ul className="flex gap-1 text-sm">
            <li>
              <a href="#coleccion" className="rounded-full px-3 py-2 hover:bg-sunken">
                Colección
              </a>
            </li>
            <li>
              <a href="#recomendados" className="rounded-full px-3 py-2 hover:bg-sunken">
                Recomendados
              </a>
            </li>
          </ul>
        </nav>
        <a
          href="#inicio"
          className="col-start-2 flex items-center gap-2 font-display text-xl tracking-tight sm:text-2xl"
          aria-label="Scent Engine, ir al inicio"
        >
          <BrandGlyph className="size-6 text-accent" />
          <span>
            Scent <em className="font-normal">Engine</em>
          </span>
        </a>
        <div className="col-start-3 flex justify-end">
          <a href="#privacidad" className={`${pillGhost} min-h-10 px-4`} aria-label="Política de privacidad: tus datos no salen de tu navegador">
            <ShieldCheck className="size-4" aria-hidden />
            <span className="hidden sm:inline">Privacidad</span>
          </a>
        </div>
      </div>
    </header>
  )
}

interface HeroProps {
  perfumes: number | null
  brands: number | null
  noticeAck: boolean
  onAcknowledge: () => void
}

/** Hero compacto con tipografía monumental y aviso inicial integrado. */
export function Hero({ perfumes, brands, noticeAck, onAcknowledge }: HeroProps) {
  return (
    <section id="inicio" aria-labelledby="hero-title" className="flex flex-col gap-8 pt-10 sm:pt-14">
      <div className="grid items-center gap-8 lg:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)]">
        <div className="animate-rise flex flex-col gap-6">
          <p className="eyebrow text-accent">Recomendador olfativo independiente · 100 % en tu navegador</p>
          <h1 id="hero-title" className="font-display-tight text-[clamp(3.25rem,10.5vw,8.75rem)] text-balance">
            Tu próxima <em className="font-light text-accent">fragancia</em>.
          </h1>
          <p className="max-w-xl text-lg text-muted">
            Añade los perfumes que ya tienes. Scent Engine compara sus notas y acordes con los de miles de fragancias de la
            comunidad Parfumo y te sugiere, con estadística, cuáles se parecen a tu gusto y cuáles llenarían los vacíos de tu
            colección.
          </p>
          <div className="flex flex-wrap gap-3">
            <a href="#coleccion" className={pillPrimary}>
              Empezar mi colección <ArrowDown className="size-4" aria-hidden />
            </a>
            <a href="#privacidad" className={pillGhost}>
              Cómo cuidamos tus datos
            </a>
          </div>
        </div>
        <PyramidArt className="mx-auto w-full max-w-[17rem] sm:max-w-md lg:max-w-none" />
      </div>

      <dl className="grid grid-cols-3 divide-x divide-line border-y border-ink">
        {[
          { term: 'Fragancias en el catálogo', value: perfumes === null ? '—' : count(perfumes) },
          { term: 'Marcas', value: brands === null ? '—' : count(brands) },
          { term: 'Datos tuyos enviados', value: '0' },
        ].map((s) => (
          <div key={s.term} className="flex flex-col-reverse gap-1 px-3 py-4 sm:px-6">
            <dt className="text-xs text-muted sm:text-sm">{s.term}</dt>
            <dd className="font-display-tight text-3xl tabular-nums sm:text-5xl">{s.value}</dd>
          </div>
        ))}
      </dl>

      {!noticeAck && (
        <div
          role="region"
          aria-label="Aviso inicial"
          className="on-invert animate-rise flex flex-col gap-4 rounded-[1.75rem] bg-invert p-5 text-invert-ink sm:flex-row sm:items-center sm:p-6"
        >
          <Info className="size-6 shrink-0 text-invert-accent" aria-hidden />
          <p className="flex-1 text-sm">
            Herramienta estadística gratuita e independiente, sin afiliación con marcas. Tus datos se quedan en este dispositivo.
            Prueba siempre un decant en tu piel antes de comprar: los perfumes pueden causar alergias.
          </p>
          <div className="flex flex-wrap gap-2">
            <a href="#advertencia-dermatologica" className={pillInvert}>
              Leer advertencia
            </a>
            <button
              type="button"
              onClick={onAcknowledge}
              className="inline-flex min-h-11 items-center rounded-full bg-invert-accent px-5 text-sm font-semibold text-invert transition-transform active:scale-[0.97]"
            >
              Entendido
            </button>
          </div>
        </div>
      )}
    </section>
  )
}

/** Pie obsidiana con navegación legal y atribución de datos (CC BY-NC-SA 4.0). */
export function SiteFooter() {
  const link = 'underline decoration-invert-muted underline-offset-4 hover:decoration-invert-ink'
  return (
    <footer className="on-invert mt-20 bg-invert text-invert-ink">
      <div className="mx-auto flex max-w-7xl flex-col gap-10 px-5 py-14 sm:px-8">
        <div className="grid gap-10 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)]">
          <div className="flex flex-col gap-4">
            <p className="font-display-tight text-5xl sm:text-7xl">
              Scent <em className="font-light text-invert-accent">Engine</em>
            </p>
            <p className="flex max-w-md items-start gap-2 text-sm text-invert-muted">
              <ShieldCheck className="mt-0.5 size-4 shrink-0" aria-hidden />
              Tu colección se guarda solo en este navegador (localStorage). Sin servidores propios, sin cookies, sin analítica.
              Recomendaciones orientativas, sin relación comercial con las marcas.
            </p>
          </div>
          <nav aria-labelledby="legal-nav-title">
            <h2 id="legal-nav-title" className="eyebrow text-invert-accent">
              Legal y transparencia
            </h2>
            <ul className="mt-4 grid gap-x-6 gap-y-1 sm:grid-cols-2">
              {LEGAL_DOCS.map((id) => (
                <li key={id}>
                  <a href={`#${id}`} className="inline-flex min-h-11 items-center text-sm hover:text-invert-accent">
                    {LEGAL_META[id].title}
                  </a>
                </li>
              ))}
            </ul>
          </nav>
        </div>
        <p className="border-t border-invert-muted/40 pt-6 text-xs text-invert-muted">
          Datos de la comunidad de{' '}
          <a className={link} href="https://www.parfumo.com/" target="_blank" rel="noopener noreferrer">
            Parfumo
          </a>
          , recopilados por Olga G. y publicados por TidyTuesday (2024-12-10) y en{' '}
          <a className={link} href="https://huggingface.co/datasets/junyeong-nero/perfume-dataset" target="_blank" rel="noopener noreferrer">
            Hugging Face
          </a>
          . Los datos derivados se comparten bajo licencia{' '}
          <a className={link} href="https://creativecommons.org/licenses/by-nc-sa/4.0/deed.es" target="_blank" rel="noopener noreferrer">
            CC BY-NC-SA 4.0
          </a>
          ; el código, bajo licencia MIT. Las marcas pertenecen a sus titulares.
        </p>
      </div>
    </footer>
  )
}
