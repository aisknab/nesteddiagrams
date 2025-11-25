import { describe, expect, it } from "vitest"
import { createDiagramStore } from "../state/useDiagramStore"
import { STORAGE_KEY, defaultUiState, loadSavedState, persistState } from "./persistence"

const createMemoryStorage = () => {
  const store: Record<string, string> = {}
  return {
    getItem: (key: string) => store[key] ?? null,
    setItem: (key: string, value: string) => {
      store[key] = value
    },
    removeItem: (key: string) => {
      delete store[key]
    },
  }
}

describe("persistence helpers", () => {
  it("guards against malformed payloads", () => {
    const storage = createMemoryStorage()
    storage.setItem(STORAGE_KEY, "{")
    expect(loadSavedState(storage)).toBeNull()
  })

  it("saves and restores ui state plus diagram snapshot", () => {
    const storage = createMemoryStorage()
    const store = createDiagramStore()

    persistState(store, defaultUiState, storage)
    const restored = loadSavedState(storage)

    expect(restored?.ui.mode).toBe("edit")
    expect(restored?.diagram.store).toBeTruthy()
  })
})
