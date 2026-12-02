import type { ReactNode } from 'react'
import { site } from '../config/siteConfig'
import type { LegalDocId } from '../lib/legal'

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
  ['scent-engine:collection:v1', 'Los identificadores de los perfumes de tu colección (máximo 500).'],
  ['scent-engine:custom:v1', 'Las fragancias que añadiste a mano: nombre, marca, acordes y notas (máximo 50).'],
  ['scent-engine:preferences:v1', 'Tus filtros: clima, momento, estilo, novedad, balance, «Compra segura» y lista negra.'],
  ['scent-engine:notice-ack:v1', 'Que ya cerraste el aviso inicial (guarda un 1).'],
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
              Qué guarda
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
        Scent Engine funciona entero en tu navegador. No tiene servidor propio, base de datos remota, cuentas ni
        formularios, y nada de lo que hace envía tu colección o tus filtros fuera de tu dispositivo. Por eso el proyecto no
        recolecta ni trata datos personales en los términos de la Ley 1581 de 2012 (Habeas Data) y su Decreto 1377 de 2013:
        no existe una base de datos de personas.
      </p>
      <H>Qué se guarda y dónde</H>
      <p>
        Solo lo justo para que la app recuerde tu colección entre visitas, en el almacenamiento local
        (<code>localStorage</code>) de este navegador:
      </p>
      <StorageTable />
      <p>
        Nada de eso incluye tu nombre, tu correo, tu ubicación ni identificadores del equipo. Si el navegador bloquea el
        almacenamiento (por ejemplo, en modo privado), la app sigue funcionando y lo olvida todo al cerrar la pestaña. El
        perfume que eliges para ver en el frasco 3D no se guarda, y tampoco las fragancias que fijas en el comparador ni los
        filtros del explorador.
      </p>
      <H>Enlaces a reseñas en video</H>
      <p>
        En el detalle de cada perfume hay enlaces de búsqueda en TikTok y YouTube (por ejemplo, con Gus Fragrance o El
        Veritas). Solo se abren si haces clic, en una pestaña nueva, y la búsqueda lleva únicamente el nombre y la marca de
        ese perfume, nunca tu colección ni tus filtros. Desde ese momento rigen las condiciones y la política de privacidad
        de esa plataforma. Scent Engine no carga nada de esos sitios, no tiene relación con esos creadores y no copia sus
        reseñas ni sus opiniones.
      </p>
      <H>Proponer una fragancia al catálogo</H>
      <p>
        Junto a cada fragancia personalizada hay un enlace, «Proponer al catálogo». Al usarlo, tu navegador abre GitHub
        con un reporte ya escrito que lleva el nombre, la marca, los acordes y las notas de esa fragancia, y nada más.
        Hasta ese momento no se ha enviado nada: eres tú quien decide si lo publica, con tu cuenta de GitHub y bajo las
        condiciones y la política de privacidad de GitHub. Ten en cuenta que los reportes son públicos y muestran tu
        usuario. Las propuestas se revisan a mano y solo entran al catálogo si se pueden comprobar con fuentes públicas.
        No escribas datos personales en ellas.
      </p>
      <H>Tus derechos</H>
      <p>
        Como los datos están solo en tu equipo, los controlas tú. Puedes eliminar cada fragancia personalizada
        desde «Mi colección». Puedes exportarlos a un archivo <code>.json</code> que
        queda en tu dispositivo e importarlos de nuevo; cada importación te pide una autorización expresa. También puedes
        borrarlos cuando quieras con «Borrar mis datos» o limpiando los datos del sitio en el navegador.
      </p>
      <H>Alojamiento</H>
      <p>
        Los archivos públicos del sitio se sirven desde Cloudflare Pages. Como cualquier proveedor de alojamiento, Cloudflare
        procesa datos técnicos de la conexión (por ejemplo, la dirección IP) para entregar las páginas y proteger el servicio,
        según su propia política de privacidad. Scent Engine no usa esos datos para medir visitas ni para perfilar a nadie, y
        no instala scripts de seguimiento.
      </p>
      <H>Si instalas la app</H>
      <p>
        El navegador guarda en caché los archivos públicos de la aplicación (incluido el visor 3D) y el catálogo, para que
        funcione sin conexión. Esa caché no contiene información tuya.
      </p>
      <p>
        ¿Dudas o solicitudes? Abre un reporte en el <External href={`${site.repoUrl}/issues`}>repositorio público del proyecto</External>,
        sin incluir datos personales.
      </p>
    </>
  ),
  terminos: (
    <>
      <p>Si usas Scent Engine, aceptas estos términos. Si no estás de acuerdo, no la uses.</p>
      <H>Qué es</H>
      <p>
        Una herramienta estadística gratuita y personal que calcula parecidos entre perfumes a partir de las notas y acordes
        que publica la comunidad de Parfumo. No es una tienda ni una asesoría profesional, y no tiene relación comercial con
        ninguna marca.
      </p>
      <H>Las recomendaciones son orientativas</H>
      <p>
        Los puntajes y las estimaciones de clima, momento del día, estilo y familia se calculan de forma automática. Así lo
        indicamos en la interfaz, por el deber de información veraz de la Ley 1480 de 2011. No garantizan que un perfume te
        guste, que dure o que le siente bien a tu piel, y los datos de la fuente pueden tener errores. El color del frasco 3D
        es una representación visual de los acordes, no el color real del producto, y las siluetas de frasco son
        ilustraciones genéricas, no los frascos reales.
      </p>
      <H>Métricas estimadas</H>
      <p>
        Cada dato lleva su procedencia: «Dato de la fuente» si viene de Parfumo o de la ficha del perfume, «Estimado» si lo
        calculamos y «Sin datos» si no hay con qué calcularlo. La duración, la estela y el índice de aceptación son siempre
        estimaciones: la fuente no trae votos de duración ni de estela, y el índice no mide cumplidos reales. A los perfumes
        sin votos no les inventamos calificación; usamos un valor neutro para ordenarlos.
      </p>
      <H>Segmento y posicionamiento</H>
      <p>
        El segmento (diseñador, nicho, árabe o clásico) y el símbolo $, $$ o $$$ se asignan según la casa, con ajustes a
        mano en algunos lanzamientos. Es un posicionamiento orientativo por casa: no es un precio ni una oferta comercial,
        y el precio real depende del vendedor, el tamaño y el país. Las casas que no tenemos clasificadas se marcan como
        estimadas o sin datos.
      </p>
      <H>Uso permitido</H>
      <p>
        Puedes usarla para fines personales y no comerciales. Los datos derivados tienen licencia CC BY-NC-SA 4.0 y el código,
        licencia MIT (lo explicamos en «Datos y atribución»). Las marcas y los nombres de productos pertenecen a sus dueños y
        aparecen solo para identificarlos.
      </p>
      <H>Fragancias personalizadas y propuestas</H>
      <p>
        Lo que añades con «Añadir fragancia» es tuyo y se queda en tu navegador. Si lo propones al catálogo, confirmas que
        los datos salen de fuentes públicas y que no incluyen datos personales. Cada propuesta se revisa a mano: podemos
        corregirla, pedir fuentes o no incluirla. Si se acepta, se publica como «suplemento curado», con licencia
        CC BY-NC-SA 4.0 como el resto de los datos.
      </p>
      <H>Sin garantías</H>
      <p>
        El servicio se ofrece tal cual, sin garantía de que esté siempre disponible. En la medida que lo permita la ley, el
        autor no responde por compras decididas a partir de la herramienta.
      </p>
      <H>Ley aplicable</H>
      <p>Estos términos se rigen por las leyes de Colombia.</p>
    </>
  ),
  cookies: (
    <>
      <p>
        Scent Engine <strong>no crea cookies</strong> y <strong>no usa analíticas</strong>, ni propias ni de terceros: nada de
        Google Analytics, píxeles, mapas de calor ni kits de seguimiento. Por eso no verás un banner de cookies. No hay nada
        que aceptar.
      </p>
      <p>
        La política de seguridad del sitio (CSP) solo deja cargar scripts, estilos, fuentes y datos desde este mismo dominio.
        Si alguien intentara añadir un rastreador externo, el navegador lo bloquearía.
      </p>
      <H>Almacenamiento local, que no es lo mismo que una cookie</H>
      <p>
        La app usa <code>localStorage</code> solo para recordar tu colección, tus fragancias personalizadas y tus
        filtros en este dispositivo. Esos datos no
        viajan con cada petición ni salen del navegador:
      </p>
      <StorageTable />
      <p>
        Puedes borrarlos con «Borrar mis datos», en «Mi colección». Los enlaces a reseñas en video no instalan nada: solo
        abren otra pestaña si haces clic, y allí aplican las cookies de esa plataforma.
      </p>
    </>
  ),
  reembolsos: (
    <>
      <p>
        Scent Engine es <strong>gratuito</strong>. No vende perfumes ni nada más, no cobra, no muestra precios, no tiene
        anuncios y no usa enlaces de afiliado. Como no hay compras, tampoco hay pagos que devolver, y el derecho de retracto
        de la Ley 1480 de 2011 no aplica frente a este sitio.
      </p>
      <H>Sin relación con las marcas</H>
      <p>
        El proyecto no está afiliado a Parfumo ni a las casas de perfumería del catálogo, y ninguna lo patrocina. Que un
        perfume salga recomendado no implica ningún acuerdo comercial.
      </p>
      <H>Si compras un perfume</H>
      <p>
        La compra la haces directamente con otro vendedor y bajo sus condiciones. Garantías, cambios, retracto y reembolsos se
        tramitan con él, según el Estatuto del Consumidor.
      </p>
    </>
  ),
  dermatologia: (
    <>
      <p>
        Los perfumes pueden contener sustancias que causan irritación, dermatitis de contacto, fotosensibilidad o alergias
        (por ejemplo, linalool, limonene, citral, eugenol, coumarin o extractos de musgo de roble). Esta app{' '}
        <strong>no</strong> muestra la composición completa ni la lista de alérgenos de ningún producto.
      </p>
      <H>Antes de comprar</H>
      <ul className="flex list-disc flex-col gap-1 pl-5">
        <li>Prueba una muestra o un decant en una zona pequeña de la piel y espera entre 24 y 48 horas.</li>
        <li>Lee la etiqueta y las indicaciones del fabricante.</li>
        <li>No te pongas perfume sobre piel irritada ni te expongas al sol justo después de aplicarlo.</li>
        <li>
          Si tienes la piel sensible, antecedentes de alergia, estás en embarazo o lactancia, o tienes dudas, consulta a un
          profesional de la salud.
        </li>
      </ul>
      <p>
        Damos esta advertencia como información clara sobre los riesgos de uso, en línea con la Ley 1480 de 2011 (Estatuto
        del Consumidor). No reemplaza el consejo médico.
      </p>
    </>
  ),
  atribucion: (
    <>
      <H>De dónde salen los datos</H>
      <p>
        De la comunidad de <External href="https://www.parfumo.com/">Parfumo</External>. Los recopiló Olga G., se curaron para
        TidyTuesday (2024-12-10) y están publicados en Hugging Face como{' '}
        <External href="https://huggingface.co/datasets/junyeong-nero/perfume-dataset">junyeong-nero/perfume-dataset</External>.
      </p>
      <H>Suplementos curados</H>
      <p>
        El dataset llega hasta 2024, y el catálogo deja fuera los perfumes con menos de 15 votos. Para cubrir algunos
        huecos, añadimos a mano unos pocos perfumes. Casi todos son lanzamientos de 2024 a 2026 (Rasasi Hawas Malibu,
        Lattafa Khamrah Dukhan); otros son referencias que la fuente no trae o trae sin votos, como Baccarat Rouge 540 o
        Lattafa Khamrah. Cada uno lleva solo marca, nombre, año, concentración, acordes y notas tomados de fichas públicas
        (del fabricante, de Parfumo o de tiendas), sin calificaciones ni votos, y en la interfaz aparece como «suplemento
        curado». Cuando la fuente no publica acordes, los deducimos de las notas, y así queda anotado en el archivo de
        suplementos. Como no tienen votos, no se presentan como «poco conocidos».
      </p>
      <H>Clasificación por casa</H>
      <p>
        El segmento y el posicionamiento ($, $$, $$$) salen de una lista de casas que mantiene el proyecto
        (<code>pipeline/data/houses.json</code>). Es un criterio editorial propio y orientativo, no un dato de Parfumo ni
        un precio.
      </p>
      <H>Qué cambiamos</H>
      <p>
        El catálogo se descarga fijado a una versión y se comprueba su huella SHA-256. Quitamos reseñas, descripciones, URLs,
        imágenes y perfumistas. Quedan nombre, marca, concentración, año, calificación, votos, notas (con su capa de la
        pirámide) y acordes, convertidos en vectores numéricos. Las calificaciones se muestran en la escala original de
        Parfumo, de 0 a 10.
      </p>
      <H>Licencias</H>
      <ul className="flex list-disc flex-col gap-1 pl-5">
        <li>
          Datos derivados: <External href="https://creativecommons.org/licenses/by-nc-sa/4.0/deed.es">CC BY-NC-SA 4.0</External>{' '}
          (atribución, uso no comercial y compartir igual).
        </li>
        <li>
          Código: licencia MIT, en el <External href={site.repoUrl}>repositorio público</External>. La MIT no cubre los datos.
        </li>
        <li>Tipografías Fraunces e Instrument Sans: SIL Open Font License 1.1, servidas desde este mismo sitio.</li>
        <li>Iconos: Lucide (licencia ISC). Motor 3D: three.js (licencia MIT). Validación: zod (licencia MIT).</li>
        <li>El frasco 3D, su ilustración de respaldo y los demás gráficos son propios y se generan en código.</li>
      </ul>
    </>
  ),
}

/** Cuerpo del documento legal indicado. */
export function LegalBody({ doc }: { doc: LegalDocId }) {
  return <>{BODIES[doc]}</>
}

