import { fireEvent, render, screen } from "@testing-library/react"
import { describe, expect, it, vi } from "vitest"
import { ExpandableNodeComponent, EXPANDABLE_NODE_TYPE } from "./ExpandableNodeShapeUtil"

vi.mock("@tldraw/editor", () => {
  const HTMLContainer = ({ children, ...rest }: any) => <div {...rest}>{children}</div>
  const updateShapes = vi.fn()
  return {
    HTMLContainer,
    useEditor: () => ({
      select: vi.fn(),
      updateShapes,
    }),
    BaseBoxShapeUtil: class {},
    Rectangle2d: class {},
    __updateShapesSpy: updateShapes,
  }
})

vi.mock("../state/useDiagramStore", () => ({
  useDiagramStore: () => ({
    expandNode: vi.fn(),
    collapseNode: vi.fn(),
    uiState: { mode: "edit", expandedNodeId: null, preExpandLayout: {}, theme: "dark" },
  }),
}))

describe("ExpandableNodeComponent", () => {
  const shape = {
    id: "shape:test",
    type: EXPANDABLE_NODE_TYPE,
    props: {
      w: 100,
      h: 80,
      collapsedWidth: 100,
      collapsedHeight: 80,
      expandedWidth: 200,
      expandedHeight: 160,
      title: "",
      isExpanded: false,
      hue: 210,
    },
  } as any

  it("enters edit mode on title click and commits text", () => {
    render(<ExpandableNodeComponent shape={shape} />)

    const titleButton = screen.getByTestId("expandable-title")
    fireEvent.pointerDown(titleButton)
    fireEvent.click(titleButton)

    const input = screen.getByTestId("expandable-title-input") as HTMLInputElement
    expect(input).toBeInTheDocument()
    fireEvent.change(input, { target: { value: "My title" } })
    fireEvent.keyDown(input, { key: "Enter", code: "Enter" })

    // After committing, input disappears and button shows new text
    expect(screen.queryByTestId("expandable-title-input")).toBeNull()
    expect(screen.getByTestId("expandable-title").textContent).toBe("My title")
  })

  it("shows title in expanded state at top-left", () => {
    const expandedShape = {
      ...shape,
      props: { ...shape.props, isExpanded: true, title: "TopLeft" },
    }
    render(<ExpandableNodeComponent shape={expandedShape} />)

    expect(screen.getByTestId("expandable-title").textContent).toBe("TopLeft")
  })
})
