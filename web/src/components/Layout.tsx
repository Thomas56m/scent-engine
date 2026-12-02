import type { ReactNode } from 'react'
import { ArrowDown, Info, ShieldCheck } from 'lucide-react'
import { footer, hero, legalDocs, metrics, nav, notice, results, site } from '../config/siteConfig'
import { count } from '../lib/format'
import { LEGAL_DOCS } from '../lib/legal'
import { BrandGlyph } from './Art'
import { pillGhost, pillPrimary } from './ui'

/** Barra superior mínima: anclas a la izquierda, marca centrada y privacidad a la derecha. */
export function SiteHeader() {
  return (
    <header className="sticky top-0 z-30 border-b border-line bg-canvas/85 backdrop-blur-md">
      <a
        href="#contenido"
        className="sr-only z-50 rounded-full bg-ink px-5 py-3 text-canvas focus:not-sr-only focus:absolute focus:top-2 focus:left-2"
      >
        Saltar al contenido
      </a>
      <div className="mx-auto grid h-16 max-w-7xl grid-cols-[1fr_auto_1fr] items-center gap-3 px-5 sm:px-8">
        <nav aria-label="Secciones" className="hidden md:block">
          <ul className="flex gap-1 text-sm">
            {nav.map((item) => (
              <li key={item.href}>
                <a href={item.href} className="rounded-full px-3 py-2 text-muted transition-colors hover:bg-sunken hover:text-ink">
                  {item.label}
                </a>
              </li>
            ))}
          </ul>
        </nav>
        <a
          href="#inicio"
          className="col-start-2 flex items-center gap-2 font-display text-xl tracking-tight sm:text-2xl"
          aria-label={`${site.name}, ir al inicio`}
        >
          <BrandGlyph className="size-6 text-accent" />
          <span>
            Scent <em className="font-normal text-accent">Engine</em>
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
  catalog: number | null
  rankMs: number | null
  noticeAck: boolean
  onAcknowledge: () => void
  /** Escenario del frasco (3D o SVG). */
  stage: ReactNode
  /** Controles rápidos del estudio (columna izquierda): «Compra segura» y acceso a los filtros. */
  controls: ReactNode
}

function Metric({ value, label }: { value: string; label: string }) {
  return (
    <div className="flex flex-col-reverse gap-2 px-4 py-6 sm:px-8">
      <dt className="text-sm text-muted">{label}</dt>
      <dd className="metric-glow font-display-tight text-5xl tabular-nums sm:text-7xl">{value}</dd>
    </div>
  )
}

/** Estudio partido: título y controles a la izquierda, frasco a la derecha; métricas debajo. */
export function Hero({ catalog, rankMs, noticeAck, onAcknowledge, stage, controls }: HeroProps) {
  const catalogText = catalog === null ? '—' : count(catalog)
  const latency =
    rankMs === null
      ? { value: `~${results.referenceMs} ms`, label: metrics.latencyReference }
      : { value: `${Math.max(1, Math.round(rankMs))} ms`, label: metrics.latencyMeasured }

  return (
    <section id="inicio" aria-labelledby="hero-title" className="flex flex-col gap-10 pt-8 sm:pt-12">
      <div className="grid items-center gap-10 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:gap-12">
        <div className="animate-rise flex flex-col gap-7">
          <p className="eyebrow text-accent">{hero.eyebrow}</p>
          <h1 id="hero-title" className="font-display-tight text-[clamp(3rem,7vw,6.25rem)] text-balance">
            {hero.titleLead} <em className="font-light text-accent">{hero.titleAccent}</em>.
          </h1>
          <p className="max-w-xl text-base text-muted sm:text-lg">{hero.lead(catalog === null ? 'miles de' : catalogText)}</p>
          {controls}
          <div className="flex flex-wrap gap-3">
            <a href="#coleccion" className={pillPrimary}>
              {hero.ctaPrimary} <ArrowDown className="size-4" aria-hidden />
            </a>
            <a href="#privacidad" className={pillGhost}>
              {hero.ctaSecondary}
            </a>
          </div>
        </div>
        {stage}
      </div>

      <dl className="grid divide-y divide-line border-y border-line-strong sm:grid-cols-3 sm:divide-x sm:divide-y-0">
        <Metric value={catalogText} label={metrics.catalog} />
        <Metric value={latency.value} label={latency.label} />
        <Metric value="0" label={metrics.trackers} />
      </dl>

      {!noticeAck && (
        <div
          role="region"
          aria-label={notice.label}
          className="on-invert animate-rise flex flex-col gap-4 rounded-[1.75rem] border border-line bg-invert p-5 text-invert-ink sm:flex-row sm:items-center sm:p-6"
        >
          <Info className="size-6 shrink-0 text-invert-accent" aria-hidden />
          <p className="flex-1 text-sm">{notice.text}</p>
          <div className="flex flex-wrap gap-2">
            <a href="#dermatologia" className={pillGhost}>
              {notice.read}
            </a>
            <button type="button" onClick={onAcknowledge} className={pillPrimary}>
              {notice.ok}
            </button>
          </div>
        </div>
      )}
    </section>
  )
}

/** Pie con navegación legal y atribución de datos (CC BY-NC-SA 4.0). */
export function SiteFooter() {
  const link = 'underline decoration-invert-muted underline-offset-4 hover:decoration-invert-ink'
  return (
    <footer className="on-invert mt-24 border-t border-line bg-invert text-invert-ink">
      <div className="mx-auto flex max-w-7xl flex-col gap-10 px-5 py-14 sm:px-8">
        <div className="grid gap-10 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)]">
          <div className="flex flex-col gap-4">
            <p className="font-display-tight text-5xl sm:text-7xl">
              Scent <em className="font-light text-invert-accent">Engine</em>
            </p>
            <p className="flex max-w-md items-start gap-2 text-sm text-invert-muted">
              <ShieldCheck className="mt-0.5 size-4 shrink-0" aria-hidden />
              {footer.privacyNote}
            </p>
          </div>
          <nav aria-labelledby="legal-nav-title">
            <h2 id="legal-nav-title" className="eyebrow text-invert-accent">
              {footer.legalTitle}
            </h2>
            <ul className="mt-4 grid gap-x-6 gap-y-1 sm:grid-cols-2">
              {LEGAL_DOCS.map((id) => (
                <li key={id}>
                  <a href={`#${id}`} className="inline-flex min-h-11 items-center text-sm hover:text-invert-accent">
                    {legalDocs[id].title}
                  </a>
                </li>
              ))}
            </ul>
          </nav>
        </div>
        <p className="border-t border-invert-muted/30 pt-6 text-xs text-invert-muted">
          Datos de la comunidad de{' '}
          <a className={link} href="https://www.parfumo.com/" target="_blank" rel="noopener noreferrer">
            Parfumo
          </a>
          , recopilados por Olga G. y publicados por TidyTuesday (2024-12-10) y en{' '}
          <a className={link} href="https://huggingface.co/datasets/junyeong-nero/perfume-dataset" target="_blank" rel="noopener noreferrer">
            Hugging Face
          </a>
          . Los datos derivados se comparten con licencia{' '}
          <a className={link} href="https://creativecommons.org/licenses/by-nc-sa/4.0/deed.es" target="_blank" rel="noopener noreferrer">
            CC BY-NC-SA 4.0
          </a>{' '}
          y el código con licencia MIT. Las marcas pertenecen a sus dueños.
        </p>
      </div>
    </footer>
  )
}
