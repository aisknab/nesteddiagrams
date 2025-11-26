import { Editor, createShapeId, defaultBindingUtils, defaultShapeUtils, defaultTools } from "@tldraw/tldraw"
import { act, render } from "@testing-library/react"
import { describe, expect, it } from "vitest"
import { DiagramStoreProvider, createDiagramStore, useDiagramStore } from "./useDiagramStore"
import { ExpandableNodeShapeUtil } from "../shapes/ExpandableNodeShapeUtil"

function createTestEditor() {
  const store = createDiagramStore()
  const div = document.createElement("div")
  div.getBoundingClientRect = () =>
    ({
      x: 0,
      y: 0,
      width: 1200,
      height: 800,
      top: 0,
      left: 0,
      right: 1200,
      bottom: 800,
      toJSON: () => ({}),
    } as DOMRect)

  const editor = new Editor({
    store,
    shapeUtils: [...defaultShapeUtils, ExpandableNodeShapeUtil],
    bindingUtils: defaultBindingUtils,
    tools: defaultTools,
    getContainer: () => div,
    inferDarkMode: true,
    initialState: "select",
  })

  return { store, editor }
}

function mountProvider(editor: Editor, store: ReturnType<typeof createDiagramStore>) {
  let ctx: ReturnType<typeof useDiagramStore> | null = null

  function Harness() {
    const c = useDiagramStore()
    ctx = c
    return null
  }

  act(() => {
    render(
      <DiagramStoreProvider store={store}>
        <Harness />
      </DiagramStoreProvider>,
    )
  })

  if (!ctx) {
    throw new Error("failed to mount provider")
  }

  act(() => ctx.setEditor(editor))
  return ctx
}

describe("nested diagram creation flow", () => {
  it("creates a main node with a nested node and a grandchild shape two levels deep", () => {
    const { editor } = createTestEditor()

    const rootId = createShapeId()
    const childId = createShapeId()
    const grandChildId = createShapeId()

    editor.createShapes([
      {
        id: rootId,
        type: "expandable-node",
        x: 100,
        y: 100,
        props: {
          w: 240,
          h: 140,
          collapsedWidth: 240,
          collapsedHeight: 140,
          expandedWidth: 420,
          expandedHeight: 260,
          title: "Root",
          isExpanded: true,
        },
      },
      {
        id: childId,
        type: "expandable-node",
        x: 140,
        y: 140,
        meta: { parentNodeId: rootId },
        props: {
          w: 180,
          h: 110,
          collapsedWidth: 180,
          collapsedHeight: 110,
          expandedWidth: 320,
          expandedHeight: 200,
          title: "Child",
          isExpanded: true,
        },
      },
      {
        id: grandChildId,
        type: "frame",
        x: 180,
        y: 180,
        meta: { parentNodeId: childId },
        props: { w: 120, h: 70, name: "Grandchild", color: "black" },
      },
    ])

    const shapes = editor.getCurrentPageShapes()
    const root = shapes.find((s) => s.id === rootId)
    const child = shapes.find((s) => s.id === childId)
    const grandChild = shapes.find((s) => s.id === grandChildId)

    expect(root?.type).toBe("expandable-node")
    expect(child?.type).toBe("expandable-node")
    expect((child?.meta as any)?.parentNodeId).toBe(rootId)
    expect((grandChild?.meta as any)?.parentNodeId).toBe(childId)
  })

  it("keeps expanded nodes movable and unlocks siblings after collapse", () => {
    const { editor, store } = createTestEditor()
    const ctx = mountProvider(editor, store)
    const rootId = createShapeId()
    const siblingId = createShapeId()

    editor.createShapes([
      {
        id: rootId,
        type: "expandable-node",
        x: 100,
        y: 100,
        props: {
          w: 200,
          h: 120,
          collapsedWidth: 200,
          collapsedHeight: 120,
          expandedWidth: 360,
          expandedHeight: 220,
          title: "Root",
          isExpanded: false,
        },
      },
      {
        id: siblingId,
        type: "frame",
        x: 400,
        y: 120,
        props: { w: 120, h: 90, name: "Sibling", color: "black" },
      },
    ])

    act(() => ctx.expandNode(rootId))
    const afterExpandRoot = editor.getShape(rootId)
    const afterExpandSibling = editor.getShape(siblingId)

    expect(afterExpandRoot?.isLocked).toBe(false)
    expect(afterExpandSibling?.isLocked).toBe(true)

    // Drag / move while expanded should be allowed
    act(() => {
      editor.updateShapes([{ id: rootId, type: "expandable-node", x: afterExpandRoot!.x + 10, y: afterExpandRoot!.y + 5 }])
    })
    const movedRoot = editor.getShape(rootId)
    expect(movedRoot?.x).toBe(afterExpandRoot!.x + 10)

    // Collapse and ensure sibling unlocked again
    act(() => ctx.collapseNode(rootId))
    const afterCollapseSibling = editor.getShape(siblingId)
    expect(afterCollapseSibling?.isLocked).toBe(false)
  })

  it("preserves child positions across collapse/expand cycles", () => {
    const { editor, store } = createTestEditor()
    const ctx = mountProvider(editor, store)
    const rootId = createShapeId()
    const childId = createShapeId()

    editor.createShapes([
      {
        id: rootId,
        type: "expandable-node",
        x: 100,
        y: 100,
        props: {
          w: 220,
          h: 130,
          collapsedWidth: 220,
          collapsedHeight: 130,
          expandedWidth: 360,
          expandedHeight: 220,
          title: "Root",
          isExpanded: false,
        },
      },
    ])

    act(() => ctx.expandNode(rootId))
    act(() => {
      editor.createShapes([
        {
          id: childId,
          type: "frame",
          x: 160,
          y: 160,
          meta: { parentNodeId: rootId },
          props: { w: 100, h: 70, name: "Child", color: "black" },
        },
      ])
      editor.updateShapes([{ id: childId, type: "frame", x: 190, y: 180 }])
    })

    const beforeCollapseChild = editor.getShape(childId)

    act(() => ctx.collapseNode(rootId))
    act(() => ctx.expandNode(rootId))

    const afterReexpandChild = editor.getShape(childId)
    expect(afterReexpandChild?.x).toBe(beforeCollapseChild?.x)
    expect(afterReexpandChild?.y).toBe(beforeCollapseChild?.y)
    expect(afterReexpandChild?.isLocked).toBe(false)
  })

  it("keeps parent position when collapsing after moving while expanded", () => {
    const { editor, store } = createTestEditor()
    const ctx = mountProvider(editor, store)
    const rootId = createShapeId()

    editor.createShapes([
      {
        id: rootId,
        type: "expandable-node",
        x: 50,
        y: 50,
        props: {
          w: 160,
          h: 100,
          collapsedWidth: 160,
          collapsedHeight: 100,
          expandedWidth: 260,
          expandedHeight: 180,
          title: "Root",
          isExpanded: false,
        },
      },
    ])

    act(() => ctx.expandNode(rootId))
    const beforeMove = editor.getShape(rootId)!
    act(() => {
      editor.updateShapes([{ id: rootId, type: "expandable-node", x: beforeMove.x + 40, y: beforeMove.y + 25 }])
    })
    const moved = editor.getShape(rootId)!
    act(() => ctx.collapseNode(rootId))
    const afterCollapse = editor.getShape(rootId)!
    expect(afterCollapse.x).toBeCloseTo(moved.x, 5)
    expect(afterCollapse.y).toBeCloseTo(moved.y, 5)
  })

  it("moves children along with an expanded parent", () => {
    const { editor, store } = createTestEditor()
    const ctx = mountProvider(editor, store)
    const rootId = createShapeId()
    const childId = createShapeId()

    editor.createShapes([
      {
        id: rootId,
        type: "expandable-node",
        x: 50,
        y: 50,
        props: {
          w: 200,
          h: 120,
          collapsedWidth: 200,
          collapsedHeight: 120,
          expandedWidth: 340,
          expandedHeight: 220,
          title: "Root",
          isExpanded: false,
        },
      },
    ])

    act(() => ctx.expandNode(rootId))
    act(() => {
      editor.createShapes([
        {
          id: childId,
          type: "frame",
          x: 80,
          y: 90,
          meta: { parentNodeId: rootId },
          props: { w: 90, h: 60, name: "Inner", color: "black" },
        },
      ])
    })

    const beforeMoveChild = editor.getShape(childId)!
    // Simulate user drag by updating position
    act(() => {
      editor.updateShapes([{ id: rootId, type: "expandable-node", x: 120, y: 120 }])
    })
    const dx = 120 - 50
    const dy = 120 - 50
    const afterMoveChild = editor.getShape(childId)!
    expect(afterMoveChild.x).toBeCloseTo(beforeMoveChild.x + dx, 5)
    expect(afterMoveChild.y).toBeCloseTo(beforeMoveChild.y + dy, 5)
  })

  it("moves children when collapsed parent is dragged then re-expanded", () => {
    const { editor, store } = createTestEditor()
    const ctx = mountProvider(editor, store)
    const rootId = createShapeId()
    const childId = createShapeId()

    editor.createShapes([
      {
        id: rootId,
        type: "expandable-node",
        x: 200,
        y: 200,
        props: {
          w: 200,
          h: 120,
          collapsedWidth: 200,
          collapsedHeight: 120,
          expandedWidth: 320,
          expandedHeight: 200,
          title: "Root",
          isExpanded: false,
        },
      },
    ])

    act(() => ctx.expandNode(rootId))
    act(() => {
      editor.createShapes([
        {
          id: childId,
          type: "frame",
          x: 230,
          y: 230,
          meta: { parentNodeId: rootId },
          props: { w: 80, h: 60, name: "Inner", color: "black" },
        },
      ])
    })

    const beforeCollapseChild = editor.getShape(childId)!

    act(() => ctx.collapseNode(rootId))
    // Move collapsed node
    act(() => {
      editor.updateShapes([{ id: rootId, type: "expandable-node", x: 260, y: 260 }])
    })
    // Re-expand
    act(() => ctx.expandNode(rootId))

    const afterReexpandChild = editor.getShape(childId)!
    expect(afterReexpandChild.x).toBeCloseTo(beforeCollapseChild.x + 60, 5)
    expect(afterReexpandChild.y).toBeCloseTo(beforeCollapseChild.y + 60, 5)

    // Move an unparented shape into the expanded node to ensure parenting kicks in
    const looseId = createShapeId()
    const expandedBounds = editor.getShapePageBounds(rootId)!
    act(() => {
      editor.createShapes([
        {
          id: looseId,
          type: "frame",
          x: expandedBounds.x + 10,
          y: expandedBounds.y + 10,
          props: { w: 60, h: 60, name: "Loose", color: "black" },
        },
      ])
    })
    const adopted = editor.getShape(looseId)!
    expect((adopted.meta as any)?.parentNodeId).toBe(rootId)
  })

  it("drag-in child persists through collapse -> move collapsed -> re-expand", () => {
    const { editor, store } = createTestEditor()
    const ctx = mountProvider(editor, store)

    const expandableId = createShapeId()
    act(() => {
      editor.createShapes([
        {
          id: expandableId,
          type: "expandable-node",
          x: 100,
          y: 100,
          props: {
            w: 140,
            h: 90,
            collapsedWidth: 140,
            collapsedHeight: 90,
            expandedWidth: 260,
            expandedHeight: 180,
            title: "Base",
            isExpanded: false,
          },
        },
      ])
    })

    const expandable = editor.getShape(expandableId)
    expect(expandable).toBeTruthy()

    // Expand and create a child square dragged inside
    const childId = createShapeId()
    act(() => ctx.expandNode(expandable!.id))
    act(() => {
      editor.createShapes([
        {
          id: childId,
          type: "frame",
          x: expandable.x + 10,
          y: expandable.y + 10,
          props: { w: 60, h: 60, name: "child", color: "black" },
        },
      ])
    })
    const beforeCollapseChild = editor.getShape(childId)!

    // Collapse, move collapsed parent, re-expand
    act(() => ctx.collapseNode(expandable.id))
    act(() => {
      editor.updateShapes([{ id: expandable.id, type: "expandable-node", x: expandable.x + 80, y: expandable.y + 40 }])
    })
    act(() => ctx.expandNode(expandable.id))

    const afterReexpandChild = editor.getShape(childId)!
    expect((afterReexpandChild.meta as any)?.parentNodeId).toBe(expandable.id)
    expect(afterReexpandChild.x).toBeCloseTo(beforeCollapseChild.x + 80, 5)
    expect(afterReexpandChild.y).toBeCloseTo(beforeCollapseChild.y + 40, 5)
  })

  it("moves hidden children when collapsed parent is dragged", () => {
    const { editor, store } = createTestEditor()
    const ctx = mountProvider(editor, store)
    const parentId = createShapeId()
    const childId = createShapeId()

    editor.createShapes([
      {
        id: parentId,
        type: "expandable-node",
        x: 200,
        y: 200,
        props: {
          w: 180,
          h: 120,
          collapsedWidth: 180,
          collapsedHeight: 120,
          expandedWidth: 300,
          expandedHeight: 200,
          title: "HiddenMove",
          isExpanded: false,
        },
      },
    ])

    act(() => ctx.expandNode(parentId))
    act(() => {
      editor.createShapes([
        {
          id: childId,
          type: "frame",
          x: 230,
          y: 230,
          meta: { parentNodeId: parentId },
          props: { w: 60, h: 60, name: "Child", color: "black" },
        },
      ])
    })
    const beforeCollapseChild = editor.getShape(childId)!

    act(() => ctx.collapseNode(parentId))
    act(() => {
      editor.updateShapes([{ id: parentId, type: "expandable-node", x: 260, y: 260 }])
    })
    act(() => ctx.expandNode(parentId))

    const afterReopenChild = editor.getShape(childId)!
    expect(afterReopenChild.x).toBeCloseTo(beforeCollapseChild.x + 60, 5)
    expect(afterReopenChild.y).toBeCloseTo(beforeCollapseChild.y + 60, 5)
    expect(afterReopenChild.isLocked).toBe(false)
  })

  it("hides non-child siblings on expand and restores on collapse", () => {
    const { editor, store } = createTestEditor()
    const ctx = mountProvider(editor, store)
    const parentId = createShapeId()
    const siblingId = createShapeId()

    editor.createShapes([
      {
        id: parentId,
        type: "expandable-node",
        x: 100,
        y: 100,
        props: {
          w: 180,
          h: 120,
          collapsedWidth: 180,
          collapsedHeight: 120,
          expandedWidth: 300,
          expandedHeight: 220,
          title: "Focus",
          isExpanded: false,
        },
      },
      {
        id: siblingId,
        type: "frame",
        x: 400,
        y: 120,
        props: { w: 90, h: 60, name: "Sibling", color: "black" },
      },
    ])

    const beforeOpacity = editor.getShape(siblingId)!.opacity
    act(() => ctx.expandNode(parentId))
    const duringOpacity = editor.getShape(siblingId)!.opacity
    expect(duringOpacity).toBeCloseTo(0, 5)

    act(() => ctx.collapseNode(parentId))
    const afterOpacity = editor.getShape(siblingId)!.opacity
    expect(afterOpacity).toBeCloseTo(beforeOpacity, 5)
  })

  it("does not auto-adopt hidden free nodes when moving expanded parent over them", () => {
    const { editor, store } = createTestEditor()
    const ctx = mountProvider(editor, store)
    const parentId = createShapeId()
    const freeId = createShapeId()

    editor.createShapes([
      {
        id: parentId,
        type: "expandable-node",
        x: 100,
        y: 100,
        props: {
          w: 180,
          h: 120,
          collapsedWidth: 180,
          collapsedHeight: 120,
          expandedWidth: 300,
          expandedHeight: 220,
          title: "NoAdopt",
          isExpanded: false,
        },
      },
      {
        id: freeId,
        type: "frame",
        x: 400,
        y: 140,
        props: { w: 80, h: 60, name: "Free", color: "black" },
      },
    ])

    act(() => ctx.expandNode(parentId))
    // move parent over where the free node sits while the free node is hidden/locked
    act(() => {
      editor.updateShapes([{ id: parentId, type: "expandable-node", x: 360, y: 120 }])
    })
    act(() => ctx.collapseNode(parentId))

    const freeShape = editor.getShape(freeId)!
    expect((freeShape.meta as any)?.parentNodeId).toBeUndefined()
  })

  it("detaches child when dragged outside expanded parent", () => {
    const { editor, store } = createTestEditor()
    const ctx = mountProvider(editor, store)
    const parentId = createShapeId()
    const childId = createShapeId()

    editor.createShapes([
      {
        id: parentId,
        type: "expandable-node",
        x: 100,
        y: 100,
        props: {
          w: 180,
          h: 120,
          collapsedWidth: 180,
          collapsedHeight: 120,
          expandedWidth: 300,
          expandedHeight: 220,
          title: "Parent",
          isExpanded: false,
        },
      },
    ])

    act(() => ctx.expandNode(parentId))
    act(() => {
      editor.createShapes([
        {
          id: childId,
          type: "frame",
          x: 140,
          y: 140,
          meta: { parentNodeId: parentId },
          props: { w: 80, h: 60, name: "Child", color: "black" },
        },
      ])
    })
    expect((editor.getShape(childId)?.meta as any)?.parentNodeId).toBe(parentId)

    // Drag child far outside parent bounds
    act(() => {
      editor.updateShapes([{ id: childId, type: "frame", x: 500, y: 500 }])
    })

    expect((editor.getShape(childId)?.meta as any)?.parentNodeId).toBeNull()
    expect(editor.getShape(childId)?.opacity).toBe(1)
    expect(editor.getShape(childId)?.isLocked).toBe(false)
  })

  it("collapsing a nested child does not collapse its ancestor", () => {
    const { editor, store } = createTestEditor()
    const ctx = mountProvider(editor, store)

    const parentId = createShapeId()
    const childId = createShapeId()

    editor.createShapes([
      {
        id: parentId,
        type: "expandable-node",
        x: 100,
        y: 100,
        props: {
          w: 180,
          h: 120,
          collapsedWidth: 180,
          collapsedHeight: 120,
          expandedWidth: 300,
          expandedHeight: 220,
          title: "Parent",
          isExpanded: false,
        },
      },
      {
        id: childId,
        type: "expandable-node",
        x: 140,
        y: 140,
        meta: { parentNodeId: parentId },
        props: {
          w: 140,
          h: 90,
          collapsedWidth: 140,
          collapsedHeight: 90,
          expandedWidth: 240,
          expandedHeight: 160,
          title: "Child",
          isExpanded: false,
        },
      },
    ])

    act(() => ctx.expandNode(parentId))
    act(() => ctx.expandNode(childId))
    expect(editor.getShape(parentId)?.props.isExpanded).toBe(true)
    expect(editor.getShape(childId)?.props.isExpanded).toBe(true)

    act(() => ctx.collapseNode(childId))

    expect(editor.getShape(childId)?.props.isExpanded).toBe(false)
    expect(editor.getShape(parentId)?.props.isExpanded).toBe(true)
  })

  it("expand/collapse works in view mode", () => {
    const { editor, store } = createTestEditor()
    const ctx = mountProvider(editor, store)
    const parentId = createShapeId()
    editor.createShapes([
      {
        id: parentId,
        type: "expandable-node",
        x: 100,
        y: 100,
        props: {
          w: 180,
          h: 120,
          collapsedWidth: 180,
          collapsedHeight: 120,
          expandedWidth: 300,
          expandedHeight: 220,
          title: "Parent",
          isExpanded: false,
        },
      },
    ])

    act(() => ctx.toggleMode()) // view mode
    act(() => ctx.expandNode(parentId))
    expect(editor.getShape(parentId)?.props.isExpanded).toBe(true)
    act(() => ctx.collapseNode(parentId))
    expect(editor.getShape(parentId)?.props.isExpanded).toBe(false)
  })
})
