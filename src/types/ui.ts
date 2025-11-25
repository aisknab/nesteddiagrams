import type { TLStoreSnapshot } from "@tldraw/tlschema"

export type DiagramMode = "edit" | "view"
export type ThemeMode = "dark" | "light"

export interface LayoutSnapshotEntry {
  x: number
  y: number
  opacity?: number
}

export interface UiState {
  expandedNodeId: string | null
  preExpandLayout: Record<string, LayoutSnapshotEntry>
  mode: DiagramMode
  theme: ThemeMode
}

export interface SavedState {
  diagram: TLStoreSnapshot
  ui: UiState
}
