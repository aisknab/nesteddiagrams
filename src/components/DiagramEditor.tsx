import { Tldraw } from "@tldraw/tldraw"
import { customShapeUtils, useDiagramStore } from "../state/useDiagramStore"

export function DiagramEditor() {
  const { store, setEditor, uiState } = useDiagramStore()

  return (
    <div className="relative h-full w-full overflow-hidden rounded-2xl border border-white/5 bg-[#0b0f16] shadow-2xl">
      <Tldraw
        store={store}
        inferDarkMode={false}
        onMount={setEditor}
        autoFocus
        hideUi={false}
        shapeUtils={customShapeUtils}
        className={uiState.theme === "dark" ? "tl-theme__dark" : "tl-theme__light"}
      />
    </div>
  )
}
