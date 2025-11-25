import {
  clampShapeToBounds,
  computePushAdjustments,
  createLayoutSnapshot,
} from "./layout"

describe("layout helpers", () => {
  it("pushes overlapping siblings away from an expanded region", () => {
    const expanded = { x: 0, y: 0, width: 120, height: 120 }
    const siblings = [
      { id: "a", x: 24, y: 24, width: 20, height: 20 },
      { id: "b", x: 200, y: 200, width: 30, height: 30 },
    ]

    const adjustments = computePushAdjustments(expanded, siblings)
    const movedA = adjustments.find((item) => item.id === "a")
    const movedB = adjustments.find((item) => item.id === "b")

    const originalDistance = Math.hypot(
      siblings[0].x - expanded.x,
      siblings[0].y - expanded.y,
    )
    const pushedDistance = Math.hypot((movedA?.x ?? 0) - expanded.x, (movedA?.y ?? 0) - expanded.y)

    expect(pushedDistance).toBeGreaterThan(originalDistance)
    expect(movedB).toBeUndefined()
  })

  it("clamps shapes into an expanded bounds with padding", () => {
    const clamped = clampShapeToBounds(
      { id: "x", x: 0, y: 0, width: 40, height: 40 },
      { x: 50, y: 50, width: 100, height: 100 },
      10,
    )
    expect(clamped.x).toBe(60)
    expect(clamped.y).toBe(60)
  })

  it("captures layout snapshots with opacity", () => {
    const snapshot = createLayoutSnapshot([
      { id: "a", x: 10, y: 5, width: 20, height: 20, opacity: 0.4 },
    ])

    expect(snapshot).toEqual({ a: { x: 10, y: 5, opacity: 0.4 } })
  })
})
