import { useMemo } from "react"
import { DiagramEditor } from "./components/DiagramEditor"
import { Toolbar } from "./components/Toolbar"
import { DiagramStoreProvider, createDiagramStore } from "./state/useDiagramStore"
import { loadSavedState } from "./utils/persistence"

function App() {
  const saved = useMemo(() => loadSavedState(), [])
  const store = useMemo(() => createDiagramStore(saved?.diagram), [saved?.diagram])

  return (
    <DiagramStoreProvider store={store} initialUiState={saved?.ui}>
      <div className="relative flex h-screen w-screen flex-col gap-4 overflow-hidden bg-surface text-white">
        <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_12%_12%,rgba(56,189,248,0.12),transparent_32%),radial-gradient(circle_at_80%_0%,rgba(14,165,233,0.12),transparent_30%)]" />
        <div className="relative z-10 flex h-full flex-col gap-4 p-4">
          <header className="flex flex-wrap items-baseline justify-between gap-2">
            <div className="flex items-center gap-3">
              <span className="rounded-full bg-accent/15 px-3 py-1 text-xs font-semibold uppercase tracking-[0.12em] text-accent">
                Nested diagrams
              </span>
              <h1 className="text-xl font-semibold tracking-tight text-white">In-place expansion canvas</h1>
            </div>
            <p className="max-w-xl text-sm text-white/60">
              Draw boxes, mark them expandable, and click to open nested diagrams without leaving the canvas.
              Everything autosaves in your browser.
            </p>
          </header>
          <Toolbar />
          <div className="min-h-0 flex-1">
            <DiagramEditor />
          </div>
        </div>
      </div>
    </DiagramStoreProvider>
  )
}

export default App
