import { useMemo } from 'react'
import {
  averageAccords,
  DEFAULT_TONE,
  toneFromAccords,
  toneFromFilters,
  type BottleTone,
} from '../config/olfactoryPalette'
import { showcase } from '../config/siteConfig'
import { SEASON_LABELS, STYLE_LABELS, TIME_LABELS, type ContextIndex, type ContextProfile } from '../lib/context'
import type { Preferences } from '../lib/prefs'
import type { Perfume } from '../lib/schema'

/** Qué muestra el frasco. `returnTo` es el id del control que lo pidió (para devolver el foco). */
export type BottleSelection =
  | { kind: 'perfume'; id: string; returnTo?: string }
  | { kind: 'profile'; returnTo?: string }
  | null

interface Input {
  selection: BottleSelection
  byId: ReadonlyMap<string, Perfume>
  contexts: ContextIndex
  prefs: Preferences
  ownedProfiles: readonly ContextProfile[]
}

function reason(tone: BottleTone): string {
  return showcase.toneReason(tone.label, tone.because.join(' y '))
}

/**
 * Prioridad: perfume elegido → filtros de clima/momento/estilo → promedio de la colección → reposo.
 * Devuelve el tono para la escena y un texto que lo explica (se anuncia a lectores de pantalla).
 */
export function useBottleTone({ selection, byId, contexts, prefs, ownedProfiles }: Input): {
  tone: BottleTone
  caption: string
} {
  const profileAccords = useMemo(() => averageAccords(ownedProfiles.map((p) => p.accordWeights)), [ownedProfiles])

  return useMemo(() => {
    if (selection?.kind === 'perfume') {
      const perfume = byId.get(selection.id)
      const ctx = contexts.get(selection.id)
      if (perfume && ctx) {
        const tone = toneFromAccords(ctx.accordWeights)
        return { tone, caption: `${showcase.fromPerfume(perfume.name, perfume.brand)} ${reason(tone)}` }
      }
    }

    const fromProfile = () => {
      const tone = toneFromAccords(profileAccords)
      return { tone, caption: `${showcase.fromProfile} ${reason(tone)}` }
    }
    if (selection?.kind === 'profile' && profileAccords.length > 0) return fromProfile()

    const filterTone = toneFromFilters(prefs.season, prefs.time, prefs.style)
    if (filterTone) {
      const chosen = [
        prefs.season && SEASON_LABELS[prefs.season],
        prefs.time && TIME_LABELS[prefs.time],
        prefs.style && STYLE_LABELS[prefs.style],
      ].filter(Boolean)
      return {
        tone: filterTone,
        caption: `${showcase.fromFilters(`tus filtros (${chosen.join(', ')}, estimado)`)} ${reason(filterTone)}`,
      }
    }

    if (profileAccords.length > 0) return fromProfile()
    return { tone: DEFAULT_TONE, caption: showcase.idle }
  }, [selection, byId, contexts, prefs.season, prefs.time, prefs.style, profileAccords])
}
