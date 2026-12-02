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
  /** Tiempo de referencia de `rank` para 120 resultados sobre 15 071 perfumes (mediana de 8 medidas, Chromium 148 en un portátil Apple Silicon). */
  referenceMs: 12,
} as const

/**
 * Espacios de trabajo (pestañas). `hashes`: anclas que abren cada pestaña; incluye las antiguas
 * (#recomendados, #coleccion, #comparador) para que los enlaces ya compartidos sigan funcionando.
 */
export const workspaces = [
  { id: 'descubrir', label: 'Descubrir', hint: 'Escaparate y recomendaciones', hashes: ['descubrir', 'inicio', 'recomendados', 'frasco', 'filtros'] },
  { id: 'explorar', label: 'Explorador', hint: 'Todo el catálogo con filtros', hashes: ['explorar'] },
  { id: 'coleccion', label: 'Mi colección', hint: 'Tu armario y sus vacíos', hashes: ['coleccion'] },
  { id: 'comparador', label: 'Comparador', hint: 'Hasta 3 fragancias lado a lado', hashes: ['comparador'] },
] as const

export type WorkspaceId = (typeof workspaces)[number]['id']

/** Navegación de la barra superior: lleva a las pestañas. */
export const nav = [
  { href: '#coleccion', label: 'Colección' },
  { href: '#explorar', label: 'Explorador' },
  { href: '#comparador', label: 'Comparador' },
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
  openLabel: 'Añadir fragancia a mano a tu colección',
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

/** Segmento por casa. */
export const segmentLabels = {
  designer: 'Diseñador',
  niche: 'Nicho',
  arab: 'Árabe',
  classic: 'Clásico',
} as const

/** Posicionamiento orientativo: símbolo y nombre. Nunca es un precio (Ley 1480). */
export const tierLabels = {
  accessible: { symbol: '$', label: 'Accesible' },
  mid_range: { symbol: '$$', label: 'Gama media' },
  luxury_niche: { symbol: '$$$', label: 'Lujo o nicho' },
} as const

export const positioning = {
  disclaimer: 'Posicionamiento orientativo por casa (no constituye precio ni oferta comercial)',
  basis: {
    house: 'Según la casa',
    manual: 'Ajustado a mano por el curador',
    heuristic: 'Casa sin clasificar: segmento estimado',
  },
  unknown: 'Sin datos',
} as const

/** Procedencia de cada dato. El estado nunca se comunica solo con color: va con icono y texto. */
export const provenanceLabels = {
  observed: { short: 'Dato de la fuente', long: 'Publicado por la comunidad Parfumo o por la ficha del perfume.' },
  estimated: { short: 'Estimado', long: 'Lo calculamos a partir de otros datos. Puede no coincidir con tu experiencia.' },
  insufficient_data: { short: 'Sin datos', long: 'No hay información suficiente para calcularlo, así que no lo inventamos.' },
} as const

/** Nombres y explicaciones de las métricas del detalle y del comparador. */
export const metricCopy = {
  accordAffinity: {
    label: 'Afinidad de acordes',
    hint: 'Cuánto se parecen sus acordes a los de tu colección.',
  },
  affinity: {
    label: 'Afinidad olfativa',
    hint: 'Notas y acordes frente a tu colección. Las notas raras pesan más que las comunes, y si a la ficha le falta una capa no se le resta por eso.',
  },
  sharedNotes: { label: 'Notas en común', hint: 'Notas que este perfume comparte con alguno de los tuyos.' },
  longevity: {
    label: 'Duración',
    hint: 'La estimamos con la concentración y el peso de las notas de fondo. La fuente no trae votos de duración.',
  },
  sillage: {
    label: 'Estela',
    hint: 'Cuánto se proyecta, estimado a partir de la concentración y los acordes. No hay votos de estela en la fuente.',
  },
  massAppeal: {
    label: 'Índice de aceptación',
    hint: 'Qué tan fácil es que guste a mucha gente. Mezcla la valoración de la comunidad (si hay votos), lo versátil que es y lo amables que suelen ser sus acordes. No mide cumplidos reales.',
    parts: { consensus: 'Valoración de la comunidad', versatility: 'Versatilidad (estimada)', pleasantness: 'Agrado de sus acordes (estimado)' },
  },
  confidence: {
    label: 'Confianza en la valoración',
    hint: 'La calificación de Parfumo ajustada por el número de votos: con pocos votos se acerca a la media del catálogo.',
  },
  pyramid: { label: 'Pirámide', partial: 'Datos parciales', complete: 'Completa', none: 'Sin pirámide' },
} as const

/** Interruptor «Compra segura» (Mass-Appeal). */
export const massAppealToggle = {
  label: 'Compra segura',
  on: 'Activada: suben las fragancias que suelen gustar a mucha gente.',
  off: 'Desactivada: manda tu gusto y la confianza en la valoración.',
} as const

export const explorer = {
  eyebrow: 'Catálogo completo',
  title: 'Explorador',
  description: 'Busca y filtra todo el catálogo, sin depender de tu colección.',
  search: 'Buscar por nombre o marca',
  searchPlaceholder: 'Ej.: Hawas, Guerlain, Khamrah…',
  category: 'Categoría',
  tier: 'Posicionamiento',
  accords: 'Acordes',
  include: 'Notas que debe tener',
  exclude: 'Notas que no quieres',
  sort: 'Ordenar por',
  sorts: {
    relevance: 'Relevancia',
    massAppeal: 'Aceptación',
    rating: 'Valoración',
    recent: 'Recientes',
  },
  clear: 'Quitar filtros',
  empty: 'Ninguna fragancia cumple todos estos filtros. Prueba a quitar alguno.',
  relevanceNote: (hasCollection: boolean) =>
    hasCollection
      ? 'Relevancia: parecido con tu colección.'
      : 'Relevancia: valoración ajustada por votos. Añade perfumes a tu colección para ordenar por parecido.',
} as const

export const comparatorCopy = {
  eyebrow: 'Lado a lado',
  title: 'Comparador',
  description: 'Fija hasta 3 fragancias desde cualquier parte de la app y compáralas aquí.',
  pin: 'Comparar',
  pinned: 'En el comparador',
  /** Texto solo para lectores de pantalla tras «Comparar» / «En el comparador» (WCAG 2.5.3: la etiqueta visible va primero). */
  pinSuffix: (name: string) => `: ${name}`,
  unpinLabel: (name: string) => `Quitar ${name} del comparador`,
  full: 'Ya tienes 3 fragancias fijadas. Quita una para añadir otra.',
  empty: 'Todavía no has fijado fragancias. Usa «Comparar» en una tarjeta o en el detalle de un perfume.',
  clear: 'Vaciar comparador',
  max: 3,
} as const

export const detailCopy = {
  open: 'Ver detalle',
  openLabel: (name: string, brand: string) => `Ver detalle de ${name}, de ${brand}`,
  close: 'Cerrar el detalle',
  addToCollection: 'Añadir a mi colección',
  inCollection: 'En tu colección',
  creatorsTitle: 'Reseñas en video',
  creatorsNote:
    'Son búsquedas que se abren en otra pestaña, en sitios con sus propias políticas. Solo llevan el nombre y la marca del perfume. No copiamos reseñas ni opiniones de nadie.',
  creatorTag: 'Reseñado en video por',
} as const

/**
 * Creadores con enlace de búsqueda. La URL se arma en el navegador con URLSearchParams y solo lleva
 * el nombre del perfume y la marca (nunca la colección ni los filtros).
 */
export const creators = [
  { id: 'gus-fragrance', name: 'Gus Fragrance', kind: 'tiktok', query: 'Gus Fragrance', link: (p: string) => `Buscar «${p}» con Gus Fragrance en TikTok` },
  { id: 'el-veritas', name: 'El Veritas', kind: 'tiktok', query: 'El Veritas perfume', link: (p: string) => `Buscar «${p}» con El Veritas en TikTok` },
  { id: 'youtube', name: 'YouTube', kind: 'youtube', query: 'reseña perfume', link: (p: string) => `Buscar reseñas de «${p}» en YouTube` },
] as const

export const notice = {
  label: 'Aviso inicial',
  text: 'Es una herramienta estadística gratuita y no trabaja con ninguna marca. Tus datos no salen de este dispositivo. Antes de comprar, prueba el perfume en tu piel: puede causar alergias.',
  read: 'Leer la advertencia',
  ok: 'Entendido',
} as const

export const sections = {
  collection: { eyebrow: 'Tu armario', title: 'Mi colección' },
  gaps: { eyebrow: 'Diagnóstico', title: 'Detector de vacíos' },
  filters: {
    eyebrow: 'Contexto',
    title: 'Afinar la búsqueda',
    description:
      'Clima, momento del día y estilo no vienen de la fuente. Los estimamos a partir de los acordes principales de cada perfume.',
  },
  compare: {
    eyebrow: 'Tu perfil frente a tus recomendaciones',
    title: 'Cara a cara',
    description:
      'Tu colección frente a la recomendación más afín y a la mejor opción poco conocida. Las barras muestran el peso de cada acorde respecto al primero de la lista de Parfumo.',
  },
  recs: { eyebrow: 'Selección', title: 'Recomendados' },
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

export const legalUpdated = '2 de diciembre de 2026'
