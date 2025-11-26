import { Editor, createShapeId, createTLStore, defaultBindingUtils, defaultShapeUtils } from "@tldraw/tldraw"
import type { TLShapeId } from "@tldraw/tldraw"
import type { TLStore, TLStoreSnapshot } from "@tldraw/tlschema"
import type { PropsWithChildren } from "react"
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react"
import { ExpandableNodeShapeUtil, EXPANDABLE_NODE_TYPE } from "../shapes/ExpandableNodeShapeUtil"
import { clampShapeToBounds, computePushAdjustments, createLayoutSnapshot } from "../utils/layout"
import type { BasicShapeBounds } from "../utils/layout"
import { clearSavedState, defaultUiState, persistState } from "../utils/persistence"
import type { DiagramMode, UiState } from "../types/ui"

const DEFAULT_HUE = 210

type DiagramStoreContextValue = {
  store: TLStore
  uiState: UiState
  setEditor: (editor: Editor) => void
  expandNode: (nodeId: TLShapeId) => void
  collapseNode: (nodeId?: TLShapeId) => void
  toggleMode: () => void
  toggleTheme: () => void
  markSelectionAsExpandable: () => void
  resetDiagram: () => void
}

const DiagramStoreContext = createContext<DiagramStoreContextValue | null>(null)

export const customShapeUtils = [ExpandableNodeShapeUtil]
const shapeUtils = [...defaultShapeUtils, ...customShapeUtils]
const baseBlankSnapshot = createTLStore({
  shapeUtils,
  bindingUtils: defaultBindingUtils,
}).getStoreSnapshot("all")

type Debounced = (() => void) & { cancel: () => void }

const createDebounced = (fn: () => void, wait: number): Debounced => {
  let handle: ReturnType<typeof setTimeout> | null = null
  const wrapped = () => {
    if (handle) {
      clearTimeout(handle)
    }
    handle = setTimeout(() => {
      handle = null
      fn()
    }, wait)
  }
  wrapped.cancel = () => {
    if (handle) {
      clearTimeout(handle)
      handle = null
    }
  }
  return wrapped as Debounced
}

export function createDiagramStore(snapshot?: TLStoreSnapshot | null) {
  return createTLStore({
    shapeUtils,
    bindingUtils: defaultBindingUtils,
    snapshot: snapshot ?? undefined,
  })
}

export function DiagramStoreProvider({
  children,
  store,
  initialUiState,
}: PropsWithChildren<{ store: TLStore; initialUiState?: UiState | null }>) {
  const [uiState, setUiState] = useState<UiState>({ ...defaultUiState, ...initialUiState })
  const uiStateRef = useRef(uiState)
  const editorRef = useRef<Editor | null>(null)
  const layoutRef = useRef<Record<string, { x: number; y: number; opacity?: number }>>({})
  const expandedRef = useRef<string | null>(uiState.expandedNodeId)
  const createHandlerCleanupRef = useRef<(() => void) | null>(null)
  const moveHandlerCleanupRef = useRef<(() => void) | null>(null)
  const isAdjustingChildrenRef = useRef(false)
  const parentAttachCleanupRef = useRef<(() => void) | null>(null)
  const isExpandingRef = useRef(false)
  const skipAdoptionRef = useRef(false)

  useEffect(() => {
    uiStateRef.current = uiState
    expandedRef.current = uiState.expandedNodeId
  }, [uiState])

  const persistDebounced = useMemo(
    () =>
      createDebounced(() => {
        persistState(store, uiStateRef.current)
      }, 650),
    [store],
  )

  useEffect(() => {
    const stop = store.listen((entry) => {
      if (entry.source === "user") {
        persistDebounced()
      }
    })
    return () => {
      stop()
      persistDebounced.cancel()
    }
  }, [persistDebounced, store])

  useEffect(() => {
    persistDebounced()
  }, [persistDebounced, uiState])

  const applyTheme = useCallback((theme: UiState["theme"]) => {
    if (typeof document !== "undefined") {
      const root = document.documentElement
      root.classList.toggle("dark", theme === "dark")
    }
    const editor = editorRef.current
    if (editor) {
      editor.user.updateUserPreferences({ colorScheme: theme })
    }
  }, [])

  useEffect(() => {
    applyTheme(uiState.theme)
  }, [applyTheme, uiState.theme])

  useEffect(() => {
    const editor = editorRef.current
    if (editor) {
      editor.updateInstanceState({ isReadonly: uiState.mode === "view" })
    }
  }, [uiState.mode])

  const setChildVisibility = useCallback((nodeId: TLShapeId, visible: boolean) => {
    const editor = editorRef.current
    if (!editor) return
    const updates = editor
      .getCurrentPageShapes()
      .filter((shape) => (shape.meta as any)?.parentNodeId === nodeId)
      .map((shape) => ({
        id: shape.id,
        type: shape.type,
        opacity: visible ? 1 : 0,
        isLocked: !visible,
        meta: { ...shape.meta, hiddenByParent: !visible },
      }))

    if (updates.length) {
      editor.animateShapes(updates, { animation: { duration: 220 } })
    }
  }, [])

  const captureLayout = useCallback(() => {
    const editor = editorRef.current
    if (!editor) return {}
    const shapes = editor.getCurrentPageShapes()
    const mapped: BasicShapeBounds[] = []
    shapes.forEach((shape) => {
      const bounds = editor.getShapePageBounds(shape)
      if (!bounds) return
      mapped.push({
        id: shape.id,
        x: shape.x,
        y: shape.y,
        width: bounds.width,
        height: bounds.height,
        opacity: shape.opacity,
        parentNodeId: (shape.meta as any)?.parentNodeId ?? null,
      })
    })
    return createLayoutSnapshot(mapped)
  }, [])

  const hideCollapsedChildren = useCallback(() => {
    const editor = editorRef.current
    if (!editor) return
    const updates: { id: TLShapeId; type: string; opacity: number; isLocked: boolean }[] = []
    editor.getCurrentPageShapes().forEach((shape) => {
      const parentNodeId = (shape.meta as any)?.parentNodeId
      if (!parentNodeId) return
      const parentShape = editor.getShape(parentNodeId as TLShapeId)
      const shouldShow = (parentShape as any)?.props?.isExpanded
      if (!shouldShow) {
        updates.push({ id: shape.id, type: shape.type, opacity: 0, isLocked: true })
      }
    })
    if (updates.length) {
      editor.updateShapes(updates)
    }
  }, [])

  const ensureShapeCreateHandler = useCallback(
    (editor: Editor) => {
      if (createHandlerCleanupRef.current) return
      createHandlerCleanupRef.current = editor.store.sideEffects.registerBeforeCreateHandler(
        "shape",
        (shape) => {
          const targetExpandedId = expandedRef.current as TLShapeId | null
          if (uiStateRef.current.mode !== "edit" || !targetExpandedId) return shape
        const expandedShape = editor.getShape(targetExpandedId)
        if (!expandedShape) return shape
        const expandedBounds = editor.getShapePageBounds(expandedShape)
        if (!expandedBounds) {
          return {
            ...shape,
            props:
              shape.type === EXPANDABLE_NODE_TYPE
                ? { ...(shape as any).props, hue: (shape as any).props?.hue ?? DEFAULT_HUE }
                : (shape as any).props,
            meta: { ...shape.meta, parentNodeId: targetExpandedId },
          }
        }
          const sizeGuess = {
            width: (shape as any).props?.w ?? 120,
            height: (shape as any).props?.h ?? 80,
          }
          const clamped = clampShapeToBounds(
            {
              id: shape.id as string,
              x: shape.x,
              y: shape.y,
              width: sizeGuess.width,
              height: sizeGuess.height,
              opacity: shape.opacity,
            },
            {
              x: expandedBounds.x,
              y: expandedBounds.y,
              width: expandedBounds.width,
              height: expandedBounds.height,
            },
            18,
          )

          return {
            ...shape,
            x: clamped.x,
            y: clamped.y,
            props:
              shape.type === EXPANDABLE_NODE_TYPE
                ? { ...(shape as any).props, hue: (shape as any).props?.hue ?? DEFAULT_HUE }
                : (shape as any).props,
            meta: { ...shape.meta, parentNodeId: targetExpandedId },
          }
        },
      )
    },
    [],
  )

  const ensureMovementHandler = useCallback(
    (editor: Editor) => {
      moveHandlerCleanupRef.current?.()
      moveHandlerCleanupRef.current = editor.store.sideEffects.registerAfterChangeHandler(
        "shape",
        (prev, next, source) => {
          if (source !== "user") return
          if (isAdjustingChildrenRef.current) return
          if (next.type !== EXPANDABLE_NODE_TYPE) return
          if ((next as any).props?.hue === undefined) {
            editor.updateShapes([{ id: next.id, type: next.type, props: { hue: DEFAULT_HUE } }])
          }
          if (next.x === prev.x && next.y === prev.y) return

          const dx = next.x - prev.x
          const dy = next.y - prev.y
          if (Math.abs(dx) < 0.0001 && Math.abs(dy) < 0.0001) return

          const children = editor
            .getCurrentPageShapes()
            .filter((s) => (s.meta as any)?.parentNodeId === next.id)
          const hasChildren = children.length > 0

          isAdjustingChildrenRef.current = true
          try {
            if (hasChildren) {
              editor.run(
                () =>
                  editor.updateShapes(
                    children.map((child) => ({
                      id: child.id,
                      type: child.type,
                      x: child.x + dx,
                      y: child.y + dy,
                    })),
                  ),
                { ignoreShapeLock: true },
              )
            }
          } finally {
            isAdjustingChildrenRef.current = false
          }
        },
      )
    },
    [],
  )

  const ensureParentAttachHandler = useCallback(
    (editor: Editor) => {
      parentAttachCleanupRef.current?.()
      parentAttachCleanupRef.current = editor.store.sideEffects.registerAfterChangeHandler(
        "shape",
        (prev, next, source) => {
          if (source !== "user") return
          if (isExpandingRef.current) return
          if (next.isLocked) return
          if (next.type === EXPANDABLE_NODE_TYPE) return
          if (!expandedRef.current) return
          const expandedShape = editor.getShape(expandedRef.current as TLShapeId)
          if (!expandedShape) return
          if ((expandedShape as any).props?.hue === undefined) {
            editor.updateShapes([{ id: expandedShape.id, type: expandedShape.type, props: { hue: DEFAULT_HUE } }])
          }
          const expandedBounds = editor.getShapePageBounds(expandedShape)
          if (!expandedBounds) return

          const shapeBounds = editor.getShapePageBounds(next.id)
          if (!shapeBounds) return
          const inside =
            shapeBounds.center.x >= expandedBounds.x &&
            shapeBounds.center.x <= expandedBounds.x + expandedBounds.width &&
            shapeBounds.center.y >= expandedBounds.y &&
            shapeBounds.center.y <= expandedBounds.y + expandedBounds.height

          const isAlreadyChild = (next.meta as any)?.parentNodeId === expandedShape.id
          if (skipAdoptionRef.current && inside && !isAlreadyChild) {
            return
          }

          if (inside && !isAlreadyChild) {
            const clamped = clampShapeToBounds(
              {
                id: next.id,
                x: next.x,
                y: next.y,
                width: shapeBounds.width,
                height: shapeBounds.height,
                opacity: next.opacity,
              },
              {
                x: expandedBounds.x,
                y: expandedBounds.y,
                width: expandedBounds.width,
                height: expandedBounds.height,
              },
              12,
            )

            editor.updateShapes([
              {
                id: next.id,
                type: next.type,
                x: clamped.x,
                y: clamped.y,
                meta: { ...next.meta, parentNodeId: expandedShape.id },
              },
            ])
          } else if (!inside && isAlreadyChild) {
            editor.updateShapes([
              {
                id: next.id,
                type: next.type,
                meta: { ...next.meta, parentNodeId: null, hiddenByParent: false },
                opacity: 1,
                isLocked: false,
              },
            ])
          }
        },
      )
    },
    [],
  )

  const collapseNode = useCallback(
    (nodeId?: TLShapeId) => {
      const editor = editorRef.current
      const targetId = (nodeId ?? expandedRef.current) as TLShapeId | null
      if (!editor || !targetId) return

      const shape = editor.getShape(targetId)
      const layout =
        Object.keys(uiStateRef.current.preExpandLayout).length > 0
          ? uiStateRef.current.preExpandLayout
          : layoutRef.current

      const restorePartials: any[] = []
      Object.entries(layout).forEach(([id, snapshot]) => {
        const current = editor.getShape(id as TLShapeId)
        if (!current) return
        if (current.id === targetId) return
        const parentId = (current.meta as any)?.parentNodeId
        // Do not override child positions; preserve edits made while expanded.
        if (parentId === targetId) return
        restorePartials.push({
          id: current.id,
          type: current.type,
          x: snapshot.x,
          y: snapshot.y,
          opacity: snapshot.opacity ?? 1,
          isLocked: false,
        })
      })

      if (shape?.type === EXPANDABLE_NODE_TYPE) {
        const collapsedWidth =
          (shape as any).props?.collapsedWidth ?? (shape as any).props?.w ?? 240
        const collapsedHeight =
          (shape as any).props?.collapsedHeight ?? (shape as any).props?.h ?? 160
        restorePartials.unshift({
          id: targetId,
          type: shape.type,
          x: shape.x,
          y: shape.y,
          props: { isExpanded: false, w: collapsedWidth, h: collapsedHeight },
        })
      }

      if (restorePartials.length) {
        editor.updateShapes(restorePartials)
        editor.animateShapes(restorePartials, { animation: { duration: 240 } })
      }
      setChildVisibility(targetId, false)
      layoutRef.current = {}
      if (expandedRef.current === targetId) {
        expandedRef.current = null
      }
      setUiState((prev) => ({
        ...prev,
        expandedNodeId: prev.expandedNodeId === targetId ? null : prev.expandedNodeId,
        preExpandLayout: {},
      }))
    },
    [setChildVisibility],
  )

  const expandNode = useCallback(
    (nodeId: TLShapeId) => {
      const editor = editorRef.current
      if (!editor) return

      editor.updateInstanceState({ isReadonly: false })
      isExpandingRef.current = true
      skipAdoptionRef.current = true
      try {
        const shape = editor.getShape(nodeId)
        if (!shape || shape.type !== EXPANDABLE_NODE_TYPE) return
        if ((shape as any).props?.hue === undefined) {
          editor.updateShapes([{ id: nodeId, type: shape.type, props: { hue: DEFAULT_HUE } }])
        }

        const bounds = editor.getShapePageBounds(shape)
        if (!bounds) return

        const layout = captureLayout()
        layoutRef.current = layout

        const expandedWidth = (shape as any).props?.expandedWidth ?? bounds.width * 2.2
        const expandedHeight = (shape as any).props?.expandedHeight ?? bounds.height * 2

        const expandedBounds = {
          x: bounds.x,
          y: bounds.y,
          width: expandedWidth,
          height: expandedHeight,
        }

        const children = editor
          .getCurrentPageShapes()
          .filter((s) => (s.meta as any)?.parentNodeId === nodeId)
          .map((s) => ({ id: s.id, type: s.type }))

        const ancestors = new Set<string>()
        let cursor: string | null | undefined = (shape.meta as any)?.parentNodeId
        while (cursor) {
          ancestors.add(cursor)
          const parentShape = editor.getShape(cursor)
          cursor = parentShape ? (parentShape.meta as any)?.parentNodeId : null
        }

        const siblings = editor
          .getCurrentPageShapes()
          .filter(
            (s) =>
              s.id !== nodeId &&
              (s.meta as any)?.parentNodeId !== nodeId &&
              !ancestors.has(s.id),
          )
          .map((s) => {
            const b = editor.getShapePageBounds(s)
            if (!b) return null
            return {
              id: s.id,
              x: s.x,
              y: s.y,
              width: b.width,
              height: b.height,
              opacity: s.opacity,
              parentNodeId: (s.meta as any)?.parentNodeId ?? null,
            } satisfies BasicShapeBounds
          })
          .filter(Boolean) as BasicShapeBounds[]

        const pushPartials = computePushAdjustments(expandedBounds, siblings).map((update) => {
          const sibling = editor.getShape(update.id as TLShapeId)
          if (!sibling) return null
          return {
            id: sibling.id,
            type: sibling.type,
            x: update.x,
            y: update.y,
            opacity: 0,
            isLocked: true,
          }
        })

        const dimPartials = siblings
          .filter((s) => !pushPartials.some((p) => p?.id === s.id))
          .map((s) => {
            const sibling = editor.getShape(s.id as TLShapeId)
            if (!sibling) return null
            return { id: sibling.id, type: sibling.type, opacity: 0, isLocked: true }
          })

        const nodePartial = {
          id: nodeId,
          type: EXPANDABLE_NODE_TYPE,
          x: expandedBounds.x,
          y: expandedBounds.y,
          isLocked: false,
          props: {
            isExpanded: true,
            w: expandedWidth,
            h: expandedHeight,
            expandedWidth,
            expandedHeight,
            collapsedWidth: (shape as any).props?.collapsedWidth ?? bounds.width,
            collapsedHeight: (shape as any).props?.collapsedHeight ?? bounds.height,
          },
        }

        const updates = [nodePartial, ...pushPartials.filter(Boolean), ...dimPartials.filter(Boolean)].filter(
          Boolean,
        ) as any[]

        editor.run(() => editor.updateShapes(updates), { ignoreShapeLock: true })
        editor.animateShapes(updates, { animation: { duration: 280 } })
        setChildVisibility(nodeId, true)
        expandedRef.current = nodeId
        setUiState((prev) => ({ ...prev, expandedNodeId: nodeId, preExpandLayout: layout }))
      } finally {
        isExpandingRef.current = false
        setTimeout(() => {
          skipAdoptionRef.current = false
        }, 0)
      }
    },
    [captureLayout, collapseNode, setChildVisibility],
  )

  const markSelectionAsExpandable = useCallback(() => {
    const editor = editorRef.current
    if (!editor || uiStateRef.current.mode === "view") return
    const selection = editor.getSelectedShapes()
    if (!selection.length) return

    const creations = selection
      .map((shape) => {
        if (shape.type === EXPANDABLE_NODE_TYPE) return null
        const bounds = editor.getShapePageBounds(shape)
        if (!bounds) return null
        const expandedWidth = bounds.width * 2.2
        const expandedHeight = bounds.height * 1.8
        const titleCandidate =
          (shape as any).props?.name ||
          (shape as any).props?.text ||
          (shape as any).props?.label ||
          "Expandable node"
        return {
          id: createShapeId(),
          type: EXPANDABLE_NODE_TYPE,
          x: bounds.x,
          y: bounds.y,
          meta: { ...shape.meta },
          props: {
            w: bounds.width,
            h: bounds.height,
            collapsedWidth: bounds.width,
            collapsedHeight: bounds.height,
            expandedWidth,
            expandedHeight,
            title: String(titleCandidate).slice(0, 48),
            isExpanded: false,
            hue: DEFAULT_HUE,
          },
        }
      })
      .filter(Boolean) as Parameters<Editor["createShapes"]>[0]

    if (!creations.length) return

    const creationIds = creations
      .map((s) => s.id)
      .filter(Boolean)
      .map((id) => id as TLShapeId)

    editor.run(() => {
      editor.createShapes(creations)
      editor.deleteShapes(selection.map((s) => s.id as TLShapeId))
      if (creationIds.length) {
        editor.select(...creationIds)
      }
    })
  }, [])

  const toggleMode = useCallback(() => {
    setUiState((prev) => {
      const nextMode: DiagramMode = prev.mode === "edit" ? "view" : "edit"
      const editor = editorRef.current
      if (editor) {
        editor.updateInstanceState({ isReadonly: false })
        if (nextMode === "view") {
          editor.setCurrentTool("hand")
        }
      }
      return { ...prev, mode: nextMode }
    })
  }, [])

  const toggleTheme = useCallback(() => {
    setUiState((prev) => {
      const nextTheme = prev.theme === "dark" ? "light" : "dark"
      applyTheme(nextTheme)
      return { ...prev, theme: nextTheme }
    })
  }, [applyTheme])

  const resetDiagram = useCallback(() => {
    store.loadStoreSnapshot(baseBlankSnapshot)
    layoutRef.current = {}
    clearSavedState()
    setUiState(defaultUiState)
    const editor = editorRef.current
    if (editor) {
      hideCollapsedChildren()
    }
  }, [hideCollapsedChildren, store])

  const setEditor = useCallback(
    (editor: Editor) => {
      editorRef.current = editor
      applyTheme(uiStateRef.current.theme)
      editor.updateInstanceState({ isReadonly: false })
      hideCollapsedChildren()
      ensureShapeCreateHandler(editor)
      ensureMovementHandler(editor)
      ensureParentAttachHandler(editor)
    },
    [applyTheme, ensureMovementHandler, ensureParentAttachHandler, ensureShapeCreateHandler, hideCollapsedChildren],
  )

  useEffect(() => {
    return () => {
      createHandlerCleanupRef.current?.()
      moveHandlerCleanupRef.current?.()
      parentAttachCleanupRef.current?.()
    }
  }, [])

  useEffect(() => {
    const handleEsc = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        collapseNode()
      }
    }
    window.addEventListener("keydown", handleEsc)
    return () => window.removeEventListener("keydown", handleEsc)
  }, [collapseNode])

  const value = useMemo(
    () => ({
      store,
      uiState,
      setEditor,
      expandNode,
      collapseNode,
      toggleMode,
      toggleTheme,
      markSelectionAsExpandable,
      resetDiagram,
    }),
    [
      collapseNode,
      expandNode,
      markSelectionAsExpandable,
      resetDiagram,
      setEditor,
      store,
      toggleMode,
      toggleTheme,
      uiState,
    ],
  )

  return <DiagramStoreContext.Provider value={value}>{children}</DiagramStoreContext.Provider>
}

export function useDiagramStore() {
  const context = useContext(DiagramStoreContext)
  if (!context) {
    throw new Error("useDiagramStore must be used inside DiagramStoreProvider")
  }
  return context
}
