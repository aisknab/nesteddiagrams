import { BaseBoxShapeUtil, HTMLContainer, Rectangle2d, useEditor } from "@tldraw/editor"
import type { TLBaseShape } from "@tldraw/editor"
import { T } from "@tldraw/validate"
import clsx from "clsx"
import { memo, useCallback, useEffect, useRef, useState } from "react"
import { useDiagramStore } from "../state/useDiagramStore"

export const EXPANDABLE_NODE_TYPE = "expandable-node" as const

export type ExpandableNodeShape = TLBaseShape<
  typeof EXPANDABLE_NODE_TYPE,
  {
    w: number
    h: number
    collapsedWidth: number
    collapsedHeight: number
    expandedWidth: number
    expandedHeight: number
    title: string
    isExpanded: boolean
    hue: number
  }
>

export class ExpandableNodeShapeUtil extends BaseBoxShapeUtil<ExpandableNodeShape> {
  static override type = EXPANDABLE_NODE_TYPE
  static override props = {
    w: T.number,
    h: T.number,
    collapsedWidth: T.number,
    collapsedHeight: T.number,
    expandedWidth: T.number,
    expandedHeight: T.number,
    title: T.string,
    isExpanded: T.boolean,
    hue: T.number.optional(),
  }

  override canEdit() {
    return true
  }

  override onResize(shape: ExpandableNodeShape, info: any) {
    const next = super.onResize(shape, info)
    const size = { w: next.props.w, h: next.props.h }
    return {
      ...next,
      props: {
        ...next.props,
        ...(shape.props.isExpanded
          ? { expandedWidth: size.w, expandedHeight: size.h }
          : { collapsedWidth: size.w, collapsedHeight: size.h }),
      },
    }
  }

  override getDefaultProps(): ExpandableNodeShape["props"] {
    return {
      w: 220,
      h: 140,
      collapsedWidth: 220,
      collapsedHeight: 140,
      expandedWidth: 420,
      expandedHeight: 320,
      title: "",
      isExpanded: false,
      hue: 210,
    }
  }

  override getGeometry(shape: ExpandableNodeShape) {
    return new Rectangle2d({ width: shape.props.w, height: shape.props.h, isFilled: true })
  }

  override component(shape: ExpandableNodeShape) {
    return <ExpandableNodeComponent shape={shape} />
  }

  override indicator(shape: ExpandableNodeShape) {
    return (
      <rect
        className="stroke-[1.25] stroke-white/50"
        width={shape.props.w}
        height={shape.props.h}
        rx={14}
        ry={14}
        fill="none"
      />
    )
  }
}

export const ExpandableNodeComponent = memo(function ExpandableNodeComponent({
  shape,
}: {
  shape: ExpandableNodeShape
}) {
  const { expandNode, collapseNode, uiState } = useDiagramStore()
  const editor = useEditor()
  const isExpanded = shape.props.isExpanded
  const [isEditing, setIsEditing] = useState(false)
  const [draftTitle, setDraftTitle] = useState(shape.props.title)
  const [label, setLabel] = useState(shape.props.title)
  const [hue, setHue] = useState(shape.props.hue ?? 210)
  const inputRef = useRef<HTMLInputElement | null>(null)

  useEffect(() => {
    setDraftTitle(shape.props.title)
    setLabel(shape.props.title)
    setHue(shape.props.hue ?? 210)
  }, [shape.props.title, shape.props.hue])

  useEffect(() => {
    if (isEditing) {
      inputRef.current?.focus()
      inputRef.current?.select()
    }
  }, [isEditing])

  const handleToggle = useCallback(() => {
    editor.select(shape.id)
    if (isExpanded) {
      collapseNode(shape.id)
    } else {
      expandNode(shape.id)
    }
  }, [collapseNode, editor, expandNode, isExpanded, shape.id])

  const commitTitle = useCallback(() => {
    setIsEditing(false)
    setLabel(draftTitle)
    editor.updateShapes([
      {
        id: shape.id,
        type: shape.type,
        props: { title: draftTitle || "Untitled expandable" },
      },
    ])
  }, [draftTitle, editor, shape.id, shape.type])

  const handleHueChange = useCallback(
    (val: number) => {
      const clamped = Math.min(360, Math.max(0, val))
      setHue(clamped)
      editor.updateShapes([
        {
          id: shape.id,
          type: shape.type,
          props: { hue: clamped },
        },
      ])
    },
    [editor, shape.id, shape.type],
  )

  const effectiveHue = hue ?? 210
  const background = `linear-gradient(135deg, hsl(${effectiveHue} 14% 16%), hsl(${effectiveHue} 14% 10%))`

  return (
    <HTMLContainer
      className={clsx(
        "relative flex h-full w-full overflow-hidden rounded border",
        "border-white/15 bg-[#0f1116] text-white shadow-sm",
        isExpanded ? "border-accent/50" : "border-white/15",
      )}
      style={{ pointerEvents: "auto", background }}
    >
      <div className="absolute right-3 top-2 z-10">
        <button
          className={clsx(
            "flex items-center gap-2 rounded-full px-3 py-1 text-xs font-semibold transition",
            isExpanded ? "bg-white/15 text-accent" : "bg-accent/20 text-accent",
          )}
          onClick={(e) => {
            e.stopPropagation()
            e.preventDefault()
            handleToggle()
          }}
          onPointerDown={(e) => {
            e.stopPropagation()
            e.preventDefault()
          }}
        >
          <span className={clsx("transition-transform", isExpanded ? "rotate-90" : "rotate-0")}>▸</span>
          {isExpanded ? "Collapse" : "Expand"}
        </button>
      </div>
      {isExpanded ? (
        <div className="absolute left-3 top-3 z-10 max-w-[60%]">
          {isEditing ? (
            <input
              ref={inputRef}
              value={draftTitle}
              onChange={(e) => setDraftTitle(e.target.value)}
              onBlur={commitTitle}
              data-testid="expandable-title-input"
              onKeyDown={(e) => {
                if (e.key === "Enter") commitTitle()
                if (e.key === "Escape") {
                  setDraftTitle(shape.props.title)
                  setIsEditing(false)
                }
              }}
              className="w-full rounded bg-[#1b1e24] px-2 py-1 text-base font-semibold text-white outline-none ring-1 ring-white/10"
            />
          ) : (
            <button
              className="text-left text-base font-semibold text-white truncate"
              data-testid="expandable-title"
              onClick={(e) => {
                e.stopPropagation()
                setIsEditing(true)
              }}
              onPointerDown={(e) => {
                e.stopPropagation()
                e.preventDefault()
              }}
            >
              {label || " "}
            </button>
          )}
          <div className="mt-2 flex items-center gap-2 text-xs text-white/60">
            <label className="whitespace-nowrap">Hue</label>
            <input
              type="range"
              min={0}
              max={360}
              value={hue}
              data-testid="expandable-hue-slider"
              onChange={(e) => {
                e.stopPropagation()
                handleHueChange(Number(e.target.value))
              }}
              onPointerDown={(e) => e.stopPropagation()}
            />
          </div>
        </div>
      ) : (
        <div className="absolute inset-0 flex items-center justify-center px-4">
          {isEditing ? (
            <input
              ref={inputRef}
              value={draftTitle}
              onChange={(e) => setDraftTitle(e.target.value)}
              onBlur={commitTitle}
              data-testid="expandable-title-input"
              onKeyDown={(e) => {
                if (e.key === "Enter") commitTitle()
                if (e.key === "Escape") {
                  setDraftTitle(shape.props.title)
                  setIsEditing(false)
                }
              }}
              className="w-full max-w-xs rounded bg-[#1b1e24] px-3 py-2 text-2xl font-extrabold text-white text-center outline-none ring-1 ring-white/10"
            />
          ) : (
            <button
              className="w-full text-center text-2xl font-extrabold text-white truncate"
              data-testid="expandable-title"
              onClick={(e) => {
                e.stopPropagation()
                setIsEditing(true)
              }}
              onPointerDown={(e) => {
                e.stopPropagation()
                e.preventDefault()
              }}
            >
              {label || " "}
            </button>
          )}
        </div>
      )}
    </HTMLContainer>
  )
})
