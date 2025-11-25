import type { LayoutSnapshotEntry } from "../types/ui"

export interface BasicShapeBounds {
  id: string
  x: number
  y: number
  width: number
  height: number
  opacity?: number
  parentNodeId?: string | null
}

export interface BoundsLike {
  x: number
  y: number
  width: number
  height: number
}

export interface PushAdjustment {
  id: string
  x: number
  y: number
}

export function createLayoutSnapshot(shapes: BasicShapeBounds[]): Record<string, LayoutSnapshotEntry> {
  return shapes.reduce<Record<string, LayoutSnapshotEntry>>((acc, shape) => {
    acc[shape.id] = {
      x: shape.x,
      y: shape.y,
      opacity: shape.opacity,
    }
    return acc
  }, {})
}

export function rectsIntersect(a: BoundsLike, b: BoundsLike) {
  return !(a.x + a.width <= b.x || a.x >= b.x + b.width || a.y + a.height <= b.y || a.y >= b.y + b.height)
}

export function computePushAdjustments(
  expanded: BoundsLike,
  siblings: BasicShapeBounds[],
  pushRatio = 0.85,
): PushAdjustment[] {
  const center = {
    x: expanded.x + expanded.width / 2,
    y: expanded.y + expanded.height / 2,
  }
  const baseDistance = Math.sqrt(expanded.width ** 2 + expanded.height ** 2) * pushRatio * 0.5

  return siblings
    .filter((shape) => rectsIntersect(expanded, boundsFromShape(shape)))
    .map((shape) => {
      const bounds = boundsFromShape(shape)
      const shapeCenter = {
        x: bounds.x + bounds.width / 2,
        y: bounds.y + bounds.height / 2,
      }
      let dx = shapeCenter.x - center.x
      let dy = shapeCenter.y - center.y
      if (Math.abs(dx) < 0.001 && Math.abs(dy) < 0.001) {
        dx = 1
        dy = 0
      }
      const len = Math.max(Math.sqrt(dx * dx + dy * dy), 0.001)
      const nx = dx / len
      const ny = dy / len
      return {
        id: shape.id,
        x: shape.x + nx * baseDistance,
        y: shape.y + ny * baseDistance,
      }
    })
}

export function clampToBounds(value: number, min: number, max: number) {
  if (Number.isNaN(value)) return min
  if (min > max) return min
  return Math.min(Math.max(value, min), max)
}

export function clampShapeToBounds(shape: BasicShapeBounds, bounds: BoundsLike, padding = 12) {
  const minX = bounds.x + padding
  const minY = bounds.y + padding
  const maxX = bounds.x + bounds.width - shape.width - padding
  const maxY = bounds.y + bounds.height - shape.height - padding

  return {
    x: clampToBounds(shape.x, minX, maxX),
    y: clampToBounds(shape.y, minY, maxY),
  }
}

export function boundsFromShape(shape: BasicShapeBounds): BoundsLike {
  return {
    x: shape.x,
    y: shape.y,
    width: shape.width,
    height: shape.height,
  }
}
