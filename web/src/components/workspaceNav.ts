import { workspaces, type WorkspaceId } from '../config/siteConfig'

/** IDs de pestañas y paneles, y resolución de anclas a pestañas (sin JSX). */

export const tabId = (id: WorkspaceId) => `tab-${id}`
export const panelId = (id: WorkspaceId) => `ws-${id}`

/** Pestaña que contiene un elemento (para llevar la vista a él aunque esté en otra pestaña). */
export function workspaceOf(el: Element | null): WorkspaceId | null {
  const id = el?.closest<HTMLElement>('[data-workspace]')?.dataset.workspace
  return workspaces.find((w) => w.id === id)?.id ?? null
}

export function workspaceFromHash(hash: string): WorkspaceId | null {
  const id = hash.replace(/^#/, '')
  return workspaces.find((w) => (w.hashes as readonly string[]).includes(id))?.id ?? null
}
