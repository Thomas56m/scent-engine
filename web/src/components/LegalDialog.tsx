import { useEffect, useRef, type ReactNode } from 'react'
import { Database, Scale, ShieldCheck, TriangleExclamationPoint, X } from 'lucide-react'

interface Props {
  open: boolean
  onClose: () => void
}

function Block({ icon, title, children }: { icon: ReactNode; title: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-2">
      <h3 className="flex items-center gap-2 font-semibold">
        {icon}
        {title}
      </h3>
      <div className="flex flex-col gap-2 text-sm text-stone-700 dark:text-stone-300">{children}</div>
    </section>
  )
}

const ext = 'underline decoration-stone-400 underline-offset-2'

/** Avisos legales: independencia, salud, privacidad y licencia de los datos. */
export function LegalDialog({ open, onClose }: Props) {
  const ref = useRef<HTMLDialogElement>(null)

  useEffect(() => {
    const dialog = ref.current
    if (!dialog) return
    if (open && !dialog.open) dialog.showModal()
    if (!open && dialog.open) dialog.close()
  }, [open])

  return (
    <dialog
      ref={ref}
      onClose={onClose}
      aria-labelledby="legal-title"
      className="m-auto max-h-[90dvh] w-[min(42rem,calc(100vw-2rem))] overflow-y-auto rounded-2xl border border-stone-200 bg-white p-0 text-stone-900 shadow-xl backdrop:bg-stone-950/60 dark:border-stone-800 dark:bg-stone-900 dark:text-stone-100"
    >
      <div className="sticky top-0 flex items-center justify-between border-b border-stone-200 bg-white px-5 py-3 dark:border-stone-800 dark:bg-stone-900">
        <h2 id="legal-title" className="text-lg font-semibold">
          Avisos legales y de privacidad
        </h2>
        <button type="button" onClick={onClose} className="rounded-full p-1.5 hover:bg-stone-100 dark:hover:bg-stone-800" aria-label="Cerrar">
          <X className="size-5" aria-hidden />
        </button>
      </div>

      <div className="flex flex-col gap-6 px-5 py-5">
        <Block icon={<Scale className="size-5 text-amber-600" aria-hidden />} title="Herramienta estadística independiente">
          <p>
            Scent Engine es un proyecto personal, independiente y sin ánimo de lucro. Calcula similitudes estadísticas entre
            perfumes a partir de sus notas y acordes, tal como los publica la comunidad de Parfumo.
          </p>
          <p>
            No está afiliado, patrocinado ni respaldado por Parfumo ni por ninguna de las marcas o casas de perfumería
            mencionadas. Los nombres y marcas pertenecen a sus titulares y se usan solo para identificar los productos. No
            mostramos precios, no vendemos nada y no usamos enlaces de afiliado.
          </p>
          <p>
            Las recomendaciones son orientativas (Ley 1480 de 2011, Estatuto del Consumidor). El clima, el momento del día,
            el estilo y las familias son estimaciones automáticas a partir de los acordes, no información del fabricante.
            Las calificaciones se muestran en la escala original de Parfumo (0 a 10).
          </p>
        </Block>

        <Block icon={<TriangleExclamationPoint className="size-5 text-amber-600" aria-hidden />} title="Advertencia dermatológica y alergias">
          <p>
            Los perfumes pueden contener sustancias capaces de causar irritación, dermatitis de contacto, fotosensibilidad o
            reacciones alérgicas (por ejemplo, linalool, limonene, citral, eugenol, coumarin o extractos de musgo de
            roble). Esta app <strong>no</strong> muestra la composición completa ni la lista de alérgenos de ningún producto.
          </p>
          <p>
            Antes de comprar un frasco, prueba una muestra o decant en una zona pequeña de piel y espera al menos 24 a 48
            horas. Lee siempre la etiqueta y las indicaciones del fabricante. Si tienes piel sensible, antecedentes de
            alergia, estás en embarazo o lactancia, o tienes dudas, consulta con un profesional de la salud. No apliques
            perfume sobre piel irritada ni lo expongas al sol justo después de aplicarlo.
          </p>
        </Block>

        <Block icon={<ShieldCheck className="size-5 text-amber-600" aria-hidden />} title="Privacidad: 100 % local">
          <p>
            La app no tiene servidor propio, base de datos remota, cuentas, cookies, analítica ni rastreadores. Tu colección,
            tus filtros y tus preferencias se guardan únicamente en el almacenamiento local (<code>localStorage</code>) de
            este navegador y nunca se envían a ningún lugar. Por eso no recolectamos ni tratamos datos personales en los
            términos de la Ley 1581 de 2012 (Habeas Data).
          </p>
          <p>
            Tú controlas tus datos: puedes exportarlos a un archivo <code>.json</code> que queda en tu dispositivo,
            importarlos de nuevo y borrarlos cuando quieras con el botón “Borrar mis datos”. Si instalas la app (PWA), el
            navegador guarda en caché solo los archivos públicos de la aplicación y el catálogo para que funcione sin
            conexión; esa caché no contiene información tuya.
          </p>
        </Block>

        <Block icon={<Database className="size-5 text-amber-600" aria-hidden />} title="Fuente y licencia de los datos">
          <p>
            Datos de la comunidad de{' '}
            <a className={ext} href="https://www.parfumo.com/" target="_blank" rel="noopener noreferrer">
              Parfumo
            </a>
            , recopilados por Olga G., curados para TidyTuesday (2024-12-10) y publicados en Hugging Face como{' '}
            <a className={ext} href="https://huggingface.co/datasets/junyeong-nero/perfume-dataset" target="_blank" rel="noopener noreferrer">
              junyeong-nero/perfume-dataset
            </a>
            . Se eliminaron reseñas, descripciones, URLs y perfumistas; solo se conservan nombre, marca, concentración, año,
            calificación, votos, notas y acordes.
          </p>
          <p>
            Los datos derivados se distribuyen bajo licencia{' '}
            <a className={ext} href="https://creativecommons.org/licenses/by-nc-sa/4.0/deed.es" target="_blank" rel="noopener noreferrer">
              CC BY-NC-SA 4.0
            </a>{' '}
            (atribución, no comercial, compartir igual). El código de la app es software libre bajo licencia MIT.
          </p>
        </Block>
      </div>

      <div className="flex justify-end border-t border-stone-200 px-5 py-3 dark:border-stone-800">
        <button type="button" onClick={onClose} className="rounded-lg bg-amber-600 px-4 py-2 text-sm font-medium text-white hover:bg-amber-700">
          Entendido
        </button>
      </div>
    </dialog>
  )
}
