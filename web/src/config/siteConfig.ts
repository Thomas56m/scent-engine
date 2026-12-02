/**
 * Configuración editable del sitio: textos de la interfaz, ajustes visuales y parámetros de la
 * selección de resultados. Cambiar un texto aquí no exige tocar los componentes.
 *
 * Reglas (ver CLAUDE.md): nada de afirmaciones promocionales sin respaldo (Ley 1480 de 2011) y
 * clima, momento y estilo siempre presentados como estimaciones.
 */

export const site = {
  name: 'Scent Engine',
  repoUrl: 'https://github.com/Thomas56m/scent-engine',
} as const

/** Resultados: cuántos se calculan y cuántos se muestran por página. */
export const results = {
  pageSize: 12,
  /** Recomendaciones que se calculan y se paginan (12 por página → hasta 10 páginas). */
  max: 120,
  /** Candidatos que entran a la selección por diversidad (MMR). Escala con `max`. */
  poolSize: 480,
  /** Por debajo de estos votos un perfume se marca como «Poco conocido» (la mediana ronda 84). */
  fewVotes: 100,
  /** Tiempo de referencia de `rank` para 120 resultados, medido en un portátil (Node 24). */
  referenceMs: 13,
} as const

export const nav = [
  { href: '#coleccion', label: 'Colección' },
  { href: '#comparador', label: 'Comparador' },
  { href: '#recomendados', label: 'Recomendados' },
] as const

export const hero = {
  eyebrow: 'Recomendador de perfumes que funciona en tu navegador',
  titleLead: 'Tu próxima',
  titleAccent: 'fragancia',
  /** Palabra monumental detrás del frasco (decorativa). */
  backdropWord: 'Esencia',
  lead: (catalog: string) =>
    `Cuéntale qué perfumes tienes. Scent Engine compara sus notas y acordes con los de ${catalog} fragancias de la comunidad Parfumo y te sugiere las que se parecen a tu gusto o llenan un hueco en tu colección. El cálculo se hace en este dispositivo.`,
  ctaPrimary: 'Empezar mi colección',
  ctaSecondary: 'Qué pasa con mis datos',
} as const

export const metrics = {
  catalog: 'fragancias vectorizadas',
  latencyMeasured: 'tardó este equipo en calcular tus recomendaciones',
  latencyReference: 'de cálculo local, medido en un portátil',
  trackers: 'rastreadores, cookies o analíticas',
} as const

export const showcase = {
  label: 'Frasco de perfume en 3D',
  hint: 'Arrástralo para girarlo o usa los botones.',
  rotateLeft: 'Girar el frasco a la izquierda',
  rotateRight: 'Girar el frasco a la derecha',
  fallbackNote: 'Vista ilustrada: tu navegador no tiene WebGL o prefieres menos movimiento.',
  idle: 'Elige un perfume o un filtro y el frasco tomará su color.',
  fromPerfume: (name: string, brand: string) => `En el frasco: ${name}, de ${brand}.`,
  fromProfile: 'En el frasco: el promedio de tu colección.',
  fromFilters: (what: string) => `En el frasco: ${what}.`,
  toneReason: (tone: string, accords: string) => (accords ? `Tono ${tone}, por ${accords}.` : `Tono ${tone}.`),
  backToSelection: 'Volver a donde estaba',
  viewInBottle: 'Ver en el frasco',
  viewingInBottle: 'En el frasco',
} as const

/** Rótulos de origen. Ley 1480: se distingue siempre lo que viene de Parfumo de lo que no. */
export const origins = {
  supplement: 'Suplemento curado',
  supplementDetail: 'Añadido a mano desde fichas públicas · sin votos de Parfumo',
  custom: 'Personalizada',
  customDetail: 'Creada por ti en este navegador',
}

export const customFragrance = {
  open: 'Añadir fragancia',
  openLabel: '¿No encuentras un perfume? Añádelo a mano a tu colección',
  title: 'Añadir fragancia',
  intro:
    'Para perfumes que tienes y no están en el catálogo. Se guardan solo en este navegador y cuentan para tu perfil, el detector de vacíos y el frasco.',
  name: 'Nombre',
  brand: 'Marca',
  accords: 'Acordes principales',
  accordsHint: 'Marca al menos uno, en orden de importancia: el primero que marques pesa más.',
  notes: 'Notas (opcional)',
  notesHint:
    'Separadas por comas y en inglés, como en el catálogo: bergamot, vanilla, ambergris. Las que el catálogo no reconozca se guardan, pero no cuentan para el cálculo.',
  proposalNote:
    'Si quieres que entre al catálogo para todos, después podrás usar «Proponer al catálogo»: se abre GitHub con los datos listos, tú decides si lo envías desde tu cuenta (el reporte es público) y lo revisamos a mano antes de añadirlo. Desde aquí no se envía nada.',
  save: 'Guardar en mi colección',
  cancel: 'Cancelar',
  close: 'Cerrar «Añadir fragancia»',
  errorSummary: 'Revisa los campos marcados.',
  added: (name: string) => `Añadiste ${name} a tu colección como fragancia personalizada.`,
  duplicate: 'Ya tienes una fragancia personalizada con esa marca y ese nombre.',
  limit: (max: number) => `Llegaste al máximo de ${max} fragancias personalizadas.`,
  listTitle: 'Tus fragancias personalizadas',
  propose: 'Proponer al catálogo',
  proposeLabel: (name: string, brand: string) =>
    `Proponer ${name}, de ${brand}, al catálogo (abre GitHub en una pestaña nueva; el reporte es público)`,
  remove: (name: string) => `Eliminar ${name} de tus fragancias personalizadas`,
  removeConfirm: (name: string) => `¿Eliminar «${name}»? Se borra de este navegador y no se puede deshacer.`,
  removed: (name: string) => `Eliminaste ${name}.`,
  unknownNotes: (n: number) => (n === 1 ? '1 nota no está en el catálogo' : `${n} notas no están en el catálogo`),
}

export const notice = {
  label: 'Aviso inicial',
  text: 'Es una herramienta estadística gratuita y no trabaja con ninguna marca. Tus datos no salen de este dispositivo. Antes de comprar, prueba el perfume en tu piel: puede causar alergias.',
  read: 'Leer la advertencia',
  ok: 'Entendido',
} as const

export const sections = {
  collection: { eyebrow: 'I. Tu armario', title: 'Mi colección' },
  gaps: { eyebrow: 'II. Diagnóstico', title: 'Detector de vacíos' },
  filters: {
    eyebrow: 'III. Contexto',
    title: 'Afinar la búsqueda',
    description:
      'Clima, momento del día y estilo no vienen de la fuente. Los estimamos a partir de los acordes principales de cada perfume.',
  },
  compare: {
    eyebrow: 'IV. Comparador',
    title: 'Cara a cara',
    description:
      'Tu colección frente a la recomendación más afín y a la mejor opción poco conocida. Las barras muestran el peso de cada acorde respecto al primero de la lista de Parfumo.',
  },
  recs: { eyebrow: 'V. Selección', title: 'Recomendados' },
} as const

export const footer = {
  privacyNote:
    'Tu colección se guarda solo en este navegador. No hay servidores propios, cookies ni analíticas. Las recomendaciones son orientativas y no tienen relación comercial con ninguna marca.',
  legalTitle: 'Legal y transparencia',
} as const

/** Documentos legales: ancla, título y nombre corto. Los textos están en LegalContent.tsx. */
export const legalDocs = {
  privacidad: { title: 'Política de Privacidad', short: 'Privacidad' },
  terminos: { title: 'Términos y Condiciones', short: 'Términos' },
  cookies: { title: 'Política de Cookies y Analíticas', short: 'Cookies' },
  reembolsos: { title: 'Política de Reembolsos y Aclaración Comercial', short: 'Reembolsos' },
  dermatologia: { title: 'Advertencia Dermatológica', short: 'Salud y piel' },
  atribucion: { title: 'Datos del Proyecto y Atribución', short: 'Datos y atribución' },
} as const

/** Anclas anteriores que siguen funcionando (enlaces ya compartidos). */
export const legalAliases = {
  'advertencia-dermatologica': 'dermatologia',
  'datos-y-atribucion': 'atribucion',
} as const

export const legalUpdated = 'diciembre de 2026'
