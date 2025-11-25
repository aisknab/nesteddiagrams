import clsx from "clsx"
import { useDiagramStore } from "../state/useDiagramStore"

export function Toolbar() {
  const {
    uiState,
    toggleMode,
    toggleTheme,
    markSelectionAsExpandable,
    resetDiagram,
    collapseNode,
  } = useDiagramStore()

  const modeLabel = uiState.mode === "edit" ? "Edit" : "View"

  return (
    <div className="panel pointer-events-auto flex flex-wrap items-center justify-between gap-3 px-4 py-3 shadow-lg shadow-black/40">
      <div className="flex flex-wrap items-center gap-2">
        <button
          className="toolbar-button"
          type="button"
          onClick={toggleMode}
          aria-label="Toggle edit mode"
        >
          <span className="h-2 w-2 rounded-full bg-accent" />
          {modeLabel} mode
        </button>
        <button
          className={clsx(
            "toolbar-button",
            uiState.mode === "view" && "cursor-not-allowed opacity-40 hover:border-white/10",
          )}
          type="button"
          onClick={markSelectionAsExpandable}
          disabled={uiState.mode === "view"}
        >
          Mark selection expandable
        </button>
        <button className="toolbar-button" type="button" onClick={() => collapseNode()}>
          Collapse open node
        </button>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        {uiState.expandedNodeId && (
          <span className="rounded-full border border-accent/30 bg-accent/10 px-3 py-1 text-xs font-semibold text-accent">
            Expanded #{uiState.expandedNodeId.replace("shape:", "")}
          </span>
        )}
        <button className="toolbar-button" type="button" onClick={toggleTheme}>
          Theme: {uiState.theme === "dark" ? "Dark" : "Light"}
        </button>
        <button
          className="toolbar-button border-red-400/40 bg-red-500/15 text-red-100 hover:border-red-300/70 hover:bg-red-500/25"
          type="button"
          onClick={resetDiagram}
        >
          Reset diagram
        </button>
      </div>
    </div>
  )
}
