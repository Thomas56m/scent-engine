/**
 * Constantes del motor de recomendación (v4). Todo lo que se puede afinar está aquí, documentado; la
 * lógica vive en lib/ y nunca repite estos números. Las fórmulas completas están en el README.
 *
 *   IDF(t)   = ln((N + 1) / (df(t) + 1)) + 1                       (N perfumes del catálogo)
 *   x_p(t)   = λ_capa(t) · IDF(t) · r(t)                           r = decaimiento por posición del acorde
 *   A(u, v)  = (u|L(v) · v) / (‖u|L(v)‖ · ‖v‖)                      afinidad olfativa, en [0, 1]
 *              u|L(v): el perfil de tu colección restringido a las capas que v SÍ tiene (re-normalización
 *              por capas disponibles: una pirámide parcial no se castiga por lo que la fuente no publicó)
 *   B        = (v · r + m · μ) / (v + m)                            calificación bayesiana
 *   C        = clamp((B − B_p05) / (B_p95 − B_p05))  si hay votos;   C₀ si no hay (estimado / curado)
 *   M        = Σ_k w_k · M_k / Σ_k w_k   (k ∈ consenso, versatilidad, agrado; solo los disponibles)
 *   S        = w_a · R̂ + w_c · C + w_m · M                          R̂ = relevancia / máx. del lote
 *   luego: penalización de novedad, inclinación de popularidad y reordenación por diversidad (MMR).
 */

/** Peso de cada capa de la pirámide y de los acordes en el vector TF-IDF. */
export const layerWeights = {
  top: 0.85,
  heart: 1.15,
  base: 1.35,
  /** Notas sin capa conocida (suplementos con «otherNotes» y fragancias personalizadas). */
  untiered: 1.0,
  accord: 1.2,
} as const

/** Decaimiento del peso de un acorde según su posición en la lista de la fuente (1.º > 5.º). */
export const accordDecay = { step: 0.1, floor: 0.2 } as const

/** Calificación bayesiana (C). */
export const confidence = {
  /** m: votos «imaginarios» con la media del catálogo. Con pocos votos, B se acerca a μ. */
  priorVotes: 40,
  /** Percentiles del catálogo que se usan para llevar B a [0, 1]. */
  lowPercentile: 0.05,
  highPercentile: 0.95,
  /** C₀: confianza neutra para suplementos curados y fragancias sin votos. Ni los premia ni los hunde. */
  neutralPrior: 0.5,
} as const

/** Índice de aceptación (M): componentes y pesos. Se re-normalizan sobre los disponibles. */
export const massAppeal = {
  weights: { consensus: 0.45, versatility: 0.25, pleasantness: 0.3 },
  /** Consenso de la comunidad = mezcla de la calificación bayesiana y del alcance (popularidad log). */
  consensusMix: { confidence: 0.6, reach: 0.4 },
  /**
   * Agrado general de cada acorde en [0, 1]. Es una heurística revisable, no un dato: los acordes
   * difíciles (animal, cuero, humo) puntúan bajo pero nunca cero, así una composición equilibrada con
   * oud o madera se valora en proporción en vez de quedar vetada.
   */
  pleasantness: {
    fresh: 0.9, citrus: 0.88, sweet: 0.82, fruity: 0.8, aquatic: 0.78, floral: 0.75, creamy: 0.74, gourmand: 0.72,
    woody: 0.7, 'fougère': 0.7, green: 0.66, powdery: 0.62, oriental: 0.62, spicy: 0.6, synthetic: 0.58,
    resinous: 0.52, chypre: 0.5, earthy: 0.42, leathery: 0.4, smoky: 0.36, animal: 0.25,
  } as Readonly<Record<string, number>>,
} as const

/** Pesos de la puntuación compuesta S. Cada trío suma 1. */
export const composite = {
  /** Con «Compra segura» activada. */
  massAppealOn: { affinity: 0.65, confidence: 0.2, massAppeal: 0.15 },
  /** Sin «Compra segura»: el índice de aceptación no cuenta. */
  massAppealOff: { affinity: 0.75, confidence: 0.25, massAppeal: 0 },
  /**
   * El control «Joyas ocultas» (h ∈ [0, 1]) baja w_c de forma continua: w_c' = w_c · (1 − γ · h).
   * Lo que pierde w_c pasa a la afinidad, así la suma sigue siendo 1.
   */
  gemsConfidenceDrop: 0.8,
  /** Inclinación de popularidad: S · exp(κ · (1 − 2h) · π). Con h = 0,5 es neutra. */
  popularityTilt: 1.0,
} as const

/** Mezcla afinidad/contexto cuando hay colección y filtros de clima, momento o estilo. */
export const relevance = { affinityShare: 0.6 } as const

/** Anti-redundancia: umbral de coseno según el nivel de novedad ν: τ(ν) = base − slope · ν. */
export const novelty = { base: 0.97, slope: 0.37, penalty: 0.5, band: 0.3 } as const

/** Diversidad (MMR) por defecto. */
export const diversity = { lambda: 0.75, tauPicked: 0.85 } as const

/**
 * Duración y estela estimadas (el dataset no trae votos de duración ni de estela).
 * Mezcla la concentración (si se conoce) con la composición (acordes y peso de las notas de fondo).
 */
export const performance = {
  concentrationShare: 0.55,
  /** Expresiones regulares (sin distinguir mayúsculas) → intensidad de la concentración en [0, 1]. */
  concentrations: [
    { match: 'extrait|parfum extract|pure parf|pure perf|attar|oil|huile|elixir', value: 0.92 },
    { match: 'parfum intense|eau de parfum intense|eau de parfum extr', value: 0.82 },
    { match: '^parfum$|^perfume$|^le parfum$|profumo$|^extracto$', value: 0.85 },
    { match: 'eau de parfum|edp|parfum de toilette', value: 0.7 },
    { match: 'eau de toilette intense|toilette concentr', value: 0.58 },
    { match: 'eau de toilette|edt|toilet water', value: 0.5 },
    { match: 'cologne|colonia|eau fra|acqua di', value: 0.3 },
    { match: 'mist|brume|body spray|splash|hair|after.?shave|rasage|deodorant', value: 0.18 },
  ],
  /** Tenacidad (duración) y proyección (estela) de cada acorde en [0, 1]. Heurística revisable. */
  tenacity: {
    animal: 0.9, resinous: 0.88, leathery: 0.85, oriental: 0.85, smoky: 0.82, woody: 0.78, gourmand: 0.78,
    sweet: 0.72, earthy: 0.72, powdery: 0.68, creamy: 0.66, chypre: 0.66, spicy: 0.6, synthetic: 0.6, floral: 0.52,
    'fougère': 0.5, fruity: 0.42, green: 0.38, aquatic: 0.32, fresh: 0.3, citrus: 0.22,
  } as Readonly<Record<string, number>>,
  projection: {
    oriental: 0.82, sweet: 0.8, gourmand: 0.78, animal: 0.75, spicy: 0.72, resinous: 0.7, smoky: 0.68,
    synthetic: 0.66, leathery: 0.62, fruity: 0.6, floral: 0.58, woody: 0.55, powdery: 0.5, aquatic: 0.5,
    citrus: 0.45, fresh: 0.45, 'fougère': 0.45, creamy: 0.42, chypre: 0.42, earthy: 0.4, green: 0.38,
  } as Readonly<Record<string, number>>,
  /** Peso de la proporción de notas de fondo en la duración estimada. */
  baseShareWeight: 0.3,
} as const

/** Cortes para rotular las escalas (0–1) en texto. */
export const scaleLabels = {
  longevity: [
    { below: 0.4, label: 'Corta' },
    { below: 0.58, label: 'Moderada' },
    { below: 0.74, label: 'Larga' },
    { below: Infinity, label: 'Muy larga' },
  ],
  sillage: [
    { below: 0.45, label: 'Cercana a la piel' },
    { below: 0.6, label: 'Moderada' },
    { below: 0.72, label: 'Notable' },
    { below: Infinity, label: 'Intensa' },
  ],
} as const
