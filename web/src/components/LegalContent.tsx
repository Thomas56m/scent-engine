import type { ReactNode } from 'react'
import { LEGAL_UPDATED, REPO_URL, type LegalDocId } from '../lib/legal'

const ext = 'font-semibold underline decoration-line-strong underline-offset-4 hover:decoration-accent'

function External({ href, children }: { href: string; children: ReactNode }) {
  return (
    <a className={ext} href={href} target="_blank" rel="noopener noreferrer">
      {children}
      <span className="sr-only"> (se abre en una pestaña nueva)</span>
    </a>
  )
}

function H({ children }: { children: ReactNode }) {
  return <h3 className="mt-2 font-display text-xl text-ink">{children}</h3>
}

const KEYS = [
  ['scent-engine:collection:v1', 'Identificadores de los perfumes de tu colección (máximo 500).'],
  ['scent-engine:preferences:v1', 'Tus filtros: clima, momento, estilo, novedad, balance y lista negra.'],
  ['scent-engine:notice-ack:v1', 'Que ya cerraste el aviso inicial (el valor 1).'],
] as const

function StorageTable() {
  return (
    <div className="shrink-0 overflow-x-auto rounded-2xl border border-line">
      <table className="w-full text-left text-sm">
        <caption className="sr-only">Datos que la app guarda en el almacenamiento local de tu navegador</caption>
        <thead className="bg-sunken">
          <tr>
            <th scope="col" className="px-4 py-2 font-semibold">
              Clave en localStorage
            </th>
            <th scope="col" className="px-4 py-2 font-semibold">
              Qué contiene
            </th>
          </tr>
        </thead>
        <tbody className="divide-y divide-line">
          {KEYS.map(([key, what]) => (
            <tr key={key}>
              <td className="px-4 py-2 font-mono text-xs break-all">{key}</td>
              <td className="px-4 py-2">{what}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

const BODIES: Record<LegalDocId, ReactNode> = {
  privacidad: (
      <>
        <p>
          Scent Engine funciona 100 % en tu navegador. No tiene servidor propio, base de datos remota, cuentas ni formularios,
          y ninguna funcionalidad envía tu colección o tus preferencias fuera de tu dispositivo. Por eso el proyecto no
          recolecta, almacena, usa, circula ni suprime datos personales en los términos de la Ley 1581 de 2012 (Habeas Data) y
          su Decreto 1377 de 2013: no hay una base de datos de personas que administrar.
        </p>
        <H>Qué se guarda y dónde</H>
        <p>
          Solo lo necesario para que la app recuerde tu colección entre visitas, en el almacenamiento local
          (<code>localStorage</code>) de este navegador:
        </p>
        <StorageTable />
        <p>
          Ningún dato contiene tu nombre, correo, ubicación ni identificadores del dispositivo. Si el navegador bloquea el
          almacenamiento (modo privado), la app sigue funcionando en memoria y olvida todo al cerrar la pestaña.
        </p>
        <H>Tus derechos y control</H>
        <p>
          Como los datos están solo en tu equipo, tú los controlas por completo: puedes consultarlos, exportarlos a un archivo
          <code>.json</code> que queda en tu dispositivo, importarlos de nuevo (con autorización expresa en cada importación) y
          borrarlos en cualquier momento con «Borrar mis datos» o limpiando los datos del sitio en tu navegador.
        </p>
        <H>Alojamiento</H>
        <p>
          Los archivos públicos del sitio se sirven desde Cloudflare Pages. Como cualquier proveedor de alojamiento,
          Cloudflare procesa datos técnicos de la conexión (por ejemplo, la dirección IP) para entregar las páginas y proteger
          el servicio, según su propia política de privacidad. Scent Engine no recibe esos datos con fines de analítica ni
          perfilado, y no instala scripts de seguimiento.
        </p>
        <H>Instalación como app (PWA)</H>
        <p>
          Si instalas la app, el navegador guarda en caché solo los archivos públicos de la aplicación y el catálogo para
          funcionar sin conexión. Esa caché no contiene información tuya.
        </p>
        <p>
          Dudas o solicitudes: abre un reporte en el <External href={`${REPO_URL}/issues`}>repositorio público del proyecto</External>.
          No incluyas datos personales en él.
        </p>
      </>
    ),
  terminos: (
      <>
        <p>
          Al usar Scent Engine aceptas estos términos. Si no estás de acuerdo, no uses la herramienta.
        </p>
        <H>Qué es</H>
        <p>
          Una herramienta estadística gratuita, personal e independiente que calcula similitudes entre perfumes a partir de las
          notas y acordes publicados por la comunidad de Parfumo. No es una tienda, no es un servicio de asesoría profesional
          y no tiene relación comercial con ninguna marca.
        </p>
        <H>Carácter orientativo</H>
        <p>
          Las recomendaciones, puntajes y estimaciones (clima, momento del día, estilo y familias) se calculan
          automáticamente y son orientativas, de acuerdo con el deber de información veraz de la Ley 1480 de 2011. No
          garantizan que un perfume te guste, que dure o que sea adecuado para tu piel. La información de la fuente puede
          contener errores u omisiones.
        </p>
        <H>Uso permitido</H>
        <p>
          Puedes usar la herramienta para fines personales y no comerciales. Los datos derivados están bajo licencia CC
          BY-NC-SA 4.0 y el código bajo licencia MIT; consulta «Datos y atribución». Las marcas y nombres de productos
          pertenecen a sus titulares y se mencionan solo para identificarlos.
        </p>
        <H>Sin garantías</H>
        <p>
          El servicio se ofrece «tal cual», sin garantía de disponibilidad continua. En la medida que lo permita la ley, el
          autor no responde por decisiones de compra tomadas con base en la herramienta.
        </p>
        <H>Ley aplicable</H>
        <p>Estos términos se rigen por las leyes de la República de Colombia. Última actualización: {LEGAL_UPDATED}.</p>
      </>
    ),
  cookies: (
      <>
        <p>
          Scent Engine <strong>no crea cookies</strong> y <strong>no usa analíticas</strong>: ni propias ni de terceros
          (sin Google Analytics, píxeles, mapas de calor ni SDK de seguimiento). Por eso no ves un banner de cookies: no hay
          nada que aceptar ni rechazar.
        </p>
        <p>
          Además, la política de seguridad de contenido (CSP) del sitio solo permite cargar scripts, estilos, fuentes y datos
          del propio dominio, de modo que un script externo de seguimiento sería bloqueado por el navegador.
        </p>
        <H>Almacenamiento local (no son cookies)</H>
        <p>
          La app usa <code>localStorage</code> únicamente para recordar tu colección y tus filtros en este dispositivo. Estos
          datos no se envían con cada petición ni salen de tu navegador:
        </p>
        <StorageTable />
        <p>Puedes borrarlos con «Borrar mis datos» en «Mi colección».</p>
      </>
    ),
  reembolsos: (
      <>
        <p>
          Scent Engine es <strong>gratuito</strong>. No vende perfumes ni ningún otro producto, no procesa pagos, no muestra
          precios, no tiene anuncios y no usa enlaces de afiliado. Al no existir compras ni cobros, no hay pagos que reembolsar
          ni aplica el derecho de retracto de la Ley 1480 de 2011 frente a este sitio.
        </p>
        <H>Sin afiliación con marcas</H>
        <p>
          El proyecto no está afiliado, patrocinado ni respaldado por Parfumo ni por las marcas o casas de perfumería que
          aparecen en el catálogo. Que un perfume aparezca recomendado no implica ningún acuerdo comercial.
        </p>
        <H>Si compras un perfume</H>
        <p>
          Cualquier compra la haces directamente con un vendedor externo, bajo sus condiciones. Garantías, cambios, retracto y
          reembolsos se gestionan con ese vendedor de acuerdo con el Estatuto del Consumidor.
        </p>
      </>
    ),
  'advertencia-dermatologica': (
      <>
        <p>
          Los perfumes pueden contener sustancias capaces de causar irritación, dermatitis de contacto, fotosensibilidad o
          reacciones alérgicas (por ejemplo, linalool, limonene, citral, eugenol, coumarin o extractos de musgo de roble). Esta
          app <strong>no</strong> muestra la composición completa ni la lista de alérgenos de ningún producto.
        </p>
        <H>Antes de comprar</H>
        <ul className="flex list-disc flex-col gap-1 pl-5">
          <li>Prueba una muestra o decant en una zona pequeña de piel y espera de 24 a 48 horas.</li>
          <li>Lee siempre la etiqueta y las indicaciones del fabricante.</li>
          <li>No apliques perfume sobre piel irritada ni la expongas al sol justo después de aplicarlo.</li>
          <li>
            Si tienes piel sensible, antecedentes de alergia, estás en embarazo o lactancia, o tienes dudas, consulta con un
            profesional de la salud.
          </li>
        </ul>
        <p>
          Esta advertencia se ofrece como información clara y suficiente sobre los riesgos de uso, en línea con la Ley 1480 de
          2011 (Estatuto del Consumidor). No sustituye el consejo médico.
        </p>
      </>
    ),
  'datos-y-atribucion': (
      <>
        <H>Fuente</H>
        <p>
          Datos de la comunidad de <External href="https://www.parfumo.com/">Parfumo</External>, recopilados por Olga G.,
          curados para TidyTuesday (2024-12-10) y publicados en Hugging Face como{' '}
          <External href="https://huggingface.co/datasets/junyeong-nero/perfume-dataset">junyeong-nero/perfume-dataset</External>.
        </p>
        <H>Cambios realizados</H>
        <p>
          El catálogo se descarga fijado a una versión y se verifica su huella SHA-256. Se eliminaron reseñas, descripciones,
          URLs, imágenes y perfumistas; solo se conservan nombre, marca, concentración, año, calificación, votos, notas (con su
          capa de la pirámide) y acordes, transformados en vectores numéricos. Las calificaciones se muestran en la escala
          original de Parfumo (0 a 10), sin convertir.
        </p>
        <H>Licencias</H>
        <ul className="flex list-disc flex-col gap-1 pl-5">
          <li>
            Datos derivados: <External href="https://creativecommons.org/licenses/by-nc-sa/4.0/deed.es">CC BY-NC-SA 4.0</External>{' '}
            (atribución, no comercial, compartir igual).
          </li>
          <li>
            Código: licencia MIT, disponible en el <External href={REPO_URL}>repositorio público</External>. La licencia MIT no
            cubre los datos.
          </li>
          <li>Tipografías Fraunces e Instrument Sans: SIL Open Font License 1.1, servidas desde este mismo sitio.</li>
          <li>Iconos: Lucide (licencia ISC). Ilustraciones: gráficos SVG propios generados en código.</li>
        </ul>
      </>
    ),
}

/** Cuerpo del documento legal indicado. */
export function LegalBody({ doc }: { doc: LegalDocId }) {
  return <>{BODIES[doc]}</>
}
