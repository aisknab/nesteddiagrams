import type { TLStore } from "@tldraw/tlschema"
import type { SavedState, UiState } from "../types/ui"

export const STORAGE_KEY = "hierarchical-diagram-state"

export const defaultUiState: UiState = {
  expandedNodeId: null,
  preExpandLayout: {},
  mode: "edit",
  theme: "dark",
}

const getStorage = () => {
  if (typeof window === "undefined") {
    return null
  }
  try {
    return window.localStorage
  } catch {
    return null
  }
}

export function loadSavedState(
  storage: Pick<Storage, "getItem"> | null = getStorage(),
): SavedState | null {
  if (!storage) return null
  try {
    const raw = storage.getItem(STORAGE_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as SavedState | null
    if (!parsed?.diagram || !parsed.ui) return null

    return {
      diagram: parsed.diagram,
      ui: {
        ...defaultUiState,
        ...parsed.ui,
        preExpandLayout: {},
        expandedNodeId: null,
      },
    }
  } catch (error) {
    if (import.meta.env.MODE !== "test") {
      console.warn("Failed to load saved state", error)
    }
    return null
  }
}

export function persistState(
  store: TLStore,
  ui: UiState,
  storage: Pick<Storage, "setItem"> | null = getStorage(),
) {
  if (!storage) return
  const snapshot = store.getStoreSnapshot("all")
  const payload: SavedState = { diagram: snapshot, ui }
  storage.setItem(STORAGE_KEY, JSON.stringify(payload))
}

export function clearSavedState(storage: Pick<Storage, "removeItem"> | null = getStorage()) {
  if (!storage) return
  storage.removeItem(STORAGE_KEY)
}
