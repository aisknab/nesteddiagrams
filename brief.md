# brief.md

# Interactive Hierarchical Diagram Canvas (Dark Mode, Expand/Collapse in Place)

## 1. Project Summary

Build a browser-based diagramming tool with an infinite canvas where:

- Users can draw simple boxes, arrows, and labels.
- Certain boxes can be marked as **expandable nodes**.
- Clicking an expandable node **expands it in place**:
  - The node grows into a larger region.
  - A nested **sub-diagram** is revealed inside that region.
  - Other elements are **pushed away or de-emphasised** so the sub-diagram is clearly visible.
- Clicking again **collapses** the node:
  - It returns to its original size.
  - The sub-diagram is hidden.
  - The outer layout is restored.
- The application is **dark mode by default**.

This is not simple linking to another page/diagram. Expansion and collapse happen on the **same canvas**, with smooth animations and preservation of layout.

---

## 2. Tech Stack

Use the following stack:

- **Language**: TypeScript
- **Frontend Framework**: React 18+ (functional components)
- **Bundler/Dev Tooling**: Vite (React + TypeScript template)
- **Canvas / Diagram SDK**: `tldraw` (React-based infinite canvas library)
- **Styling**: Tailwind CSS (preferred) or CSS Modules if simpler
- **State / Store**:
  - Use tldraw’s built-in store/editor APIs for shapes and geometry.
  - Use React state/context (or a small store wrapper) for UI state (expanded node, mode, etc.).
- **Persistence (Phase 1)**: `localStorage` only  
  No backend or database in the initial version.

Assume a fresh repo where the build/run commands will be:

- `npm install`
- `npm run dev`

---

## 3. Core Features

1. **Infinite Canvas Whiteboard**
   - Pan and zoom.
   - Basic shapes:
     - Rectangles
     - Text labels
     - Arrows / connectors
   - Multi-selection, moving, and deleting of shapes.

2. **Expandable Nodes (Core Concept)**
   - A special shape type: **Expandable Node**.
   - Collapsed state:
     - Appears as a labelled rectangle with an expand icon (chevron or similar).
   - Expanded state:
     - Enlarges into a larger region.
     - Reveals a nested sub-diagram (child shapes) inside.
   - Click behavior:
     - Click on collapsed node → expand.
     - Click on expanded node header/title area → collapse.

3. **In-Place Expansion (No Navigation to Another Page)**
   - When expanding, everything happens on the **same canvas**.
   - No routing, no “go to another diagram” behavior.
   - Other shapes are pushed away from the expanded area and/or visually de-emphasised.
   - When collapsing:
     - The node shrinks back.
     - Other shapes return towards their prior positions.

4. **Dark Mode**
   - Dark theme by default.
   - Canvas background and UI chrome in dark tones.
   - High-contrast strokes and text.
   - Optional: simple toggle to switch between dark and light modes, if easy.

5. **Auto-Save**
   - Diagram auto-saves to `localStorage` on changes.
   - On reload, the last diagram state is restored.

6. **Modes (if not too heavy)**
   - **Edit Mode**:
     - Full toolbar for adding shapes.
     - Can mark rectangles as expandable nodes.
     - Can create and edit sub-diagrams.
   - **View Mode**:
     - Read-only interaction:
       - Pan, zoom, expand/collapse nodes.
       - No editing of shapes.

---

## 4. Detailed Behaviour

### 4.1 Expandable Node Shape

Create a **custom shape type** in tldraw representing an Expandable Node.

**Shape properties (minimum example):**

    interface ExpandableNodeShapeProps {
      id: string;
      parentId?: string | null;   // tldraw metadata if required
      title: string;
      isExpanded: boolean;
      width: number;
      height: number;
    }

(Adapt this to the exact shape model expected by tldraw’s custom shape utilities.)

**Collapsed state:**

- Render:
  - Rounded rectangle.
  - Title text centered or aligned at the top.
  - Expand icon (e.g. `>` or a chevron) in top-right or left.
- Behaviour:
  - A single click on the rectangle (or header area) triggers expand.

**Expanded state:**

- Render:
  - Larger rectangle (expanded bounds).
  - Same title, but now clearly designated as an “open panel”.
  - Collapse icon (chevron flipped or similar).
- Behaviour:
  - Click on the header area triggers collapse.
- The node acts as a **container region** for child shapes:
  - Child shapes are drawn on top, but logically scoped to this node.

---

### 4.2 Sub-Diagram / Child Shapes

Any tldraw shape can be a child of an Expandable Node.

**Representation:**

For each shape in the tldraw store, add a property like:

    interface HierarchicalShapeMeta {
      parentNodeId?: string | null;
    }

- `parentNodeId` is:
  - `undefined` / `null` → a top-level (root) shape.
  - `someNodeId` → belongs to that Expandable Node’s sub-diagram.

**Visibility rules:**

- When a node `N` is **collapsed**:
  - All shapes where `parentNodeId === N.id` are **hidden** (not rendered or easily ignored at render time).
- When node `N` is **expanded**:
  - All shapes where `parentNodeId === N.id` are visible and interactive inside the expanded area.

Child shapes should be standard tldraw shapes (rectangles, text, arrows). The hierarchical relationship is maintained purely via `parentNodeId`.

---

### 4.3 Creating Expandable Nodes & Sub-Diagrams

In **Edit Mode**:

1. User draws a regular rectangle.
2. User opens a context menu (right-click or small toolbar) and chooses:
   - “Mark as expandable node”.
3. This converts the shape into an Expandable Node:
   - Attach the Expandable Node props and behaviors.

When it is **expanded for the first time**:

- If it has no children yet:
  - The expansion area appears.
  - Put the editor into a “sub-diagram edit mode” relative to that node.
  - Any newly drawn shapes while this mode is active:
    - Are assigned `parentNodeId = <nodeId>`.
    - Are constrained in placement to lie within the node’s expanded bounds (basic clamp logic is enough).

Sub-diagram editing:

- When the node is expanded:
  - Child shapes can be created, moved, and deleted like normal shapes.
- When collapsed:
  - Those child shapes are hidden and not interactable.

---

### 4.4 Expansion Layout: Pushing Other Shapes Away

When an Expandable Node is expanded:

1. **Compute expanded bounds**
   - Determine the target expanded rectangle:
     - For example, 2–3x its original width/height, centered on the node’s current center.
   - Derive node center coordinates.

2. **Capture current positions**
   - Before moving anything, take a snapshot of positions of all shapes:
     - Example: `preExpandLayout[shapeId] = { x, y }`.
   - This snapshot is used to restore everything on collapse.

3. **Shift overlapping siblings**
   - For each sibling shape that:
     - Does **not** have `parentNodeId === thisNodeId`, and
     - Intersects the expanded rectangle:
       - Compute a vector from the node center to the sibling’s center.
       - Normalize the vector.
       - Move the sibling outward along that vector by a fixed distance
         (for example, 1.5× the expanded node’s half-diagonal or a configurable distance).
       - Apply the movement via tldraw’s store/editor APIs.

4. **Animate**
   - Animate the movement and growth over ~250–300ms:
     - Node expands smoothly.
     - Surrounding shapes slide outwards.

On collapse:

1. Restore all shapes’ positions from `preExpandLayout`.
2. Hide child shapes of this node (`parentNodeId === nodeId`).
3. Shrink node’s bounds back to its original size.
4. Animate the shrink and movement backwards over ~250–300ms.

For the first version, support **only one expanded node at a time**:

- If a node is expanded and another is clicked:
  - Collapse the current node and restore layout.
  - Then expand the new node and compute layout anew.

If the “push away” logic proves too complex initially, acceptable fallback:

- When a node expands:
  - Dim non-child shapes (reduce opacity).
  - Disable interactions with them.
- But the target behaviour is actual spatial push-away, as above.

---

## 5. Dark Mode Requirements

- Default theme must be **dark**.
- Canvas background:
  - Dark grey or near-black, e.g. `#111111`–`#181818`.
- Text / stroke:
  - Light greys / white for good contrast.
- UI (toolbars, panels):
  - Dark grey backgrounds, subtle borders, simple icons.

Implementation detail:

- Use tldraw’s dark mode / theme support.
- Override defaults so new shapes render with colors that look good on dark background.
- If a theme toggle is implemented:
  - Store the current theme (light/dark) in React state and in `localStorage`.
  - Configure tldraw and global CSS based on this.

---

## 6. Data Model & Persistence

Use `localStorage` for Phase 1 persistence.

### 6.1 Data structures

Example interfaces:

    export interface DiagramSnapshot {
      // Raw tldraw store snapshot (shapes, bindings, etc.)
      // This should align with tldraw’s store snapshot format.
      storeSnapshot: any;
    }

    export interface UiState {
      expandedNodeId: string | null;
      preExpandLayout?: Record<string, { x: number; y: number }>;
      mode: "edit" | "view";
      theme: "dark" | "light";
    }

    export interface SavedState {
      diagram: DiagramSnapshot;
      ui: UiState;
    }

- Save this under a fixed key (for example: `"hierarchical-diagram-state"`).

### 6.2 Persistence behaviour

- On relevant changes (shapes moved, nodes marked expandable, nodes expanded/collapsed, mode changes, theme changes):
  - Debounce (e.g. 500–1000ms).
  - Serialize `SavedState` to JSON.
  - Save to `localStorage`.
- On app load:
  - Attempt to load from `localStorage`.
  - If parsing fails or there is no data:
    - Initialize a new empty diagram and default UI state:
      - Dark theme
      - Edit mode
      - No expanded node.

Add a “Reset diagram” button which:

- Clears the `localStorage` key.
- Resets the diagram and UI state to defaults.

---

## 7. Application Structure

Under `src/`, use a structure similar to:

- `main.tsx`
  - Bootstraps React/Vite.
  - Renders `<App />`.

- `App.tsx`
  - Top-level layout:
    - Toolbar
    - Diagram editor canvas
  - Sets up contexts/providers:
    - UI state (mode, expandedNodeId, theme)
    - Persistence load/save

- `components/DiagramEditor.tsx`
  - Wraps the `<Tldraw />` component.
  - Registers the Expandable Node custom shape.
  - Hooks into tldraw store/editor:
    - Selection changes
    - Pointer events for clicks on expandable nodes
  - Calls higher-level actions:
    - `expandNode(nodeId)`
    - `collapseNode(nodeId)`
    - `markSelectionAsExpandable()`

- `components/Toolbar.tsx`
  - Buttons:
    - Edit/View mode toggle
    - “Mark as expandable” (acts on current selection)
    - “Reset diagram”
    - Optional: theme toggle (dark/light)

- `shapes/ExpandableNodeShapeUtil.tsx`
  - Implementation of the custom Expandable Node shape.
  - Responsible for:
    - Shape definition and props
    - Render logic for collapsed vs expanded states
    - Hit testing and bounds calculation

- `state/useDiagramStore.ts`
  - Custom hook or context that:
    - Wraps tldraw’s store/editor where necessary.
    - Manages UI state (`UiState`) including:
      - `expandedNodeId`
      - `preExpandLayout`
      - `mode` and `theme`
    - Exposes high-level functions:
      - `expandNode(nodeId: string)`
      - `collapseNode(nodeId: string)`
      - `toggleMode()`
      - `toggleTheme()`
      - `resetDiagram()`

---

## 8. Behavioural Details

### 8.1 Marking a Shape as Expandable

In **Edit Mode**:

- When a rectangle is selected, the toolbar or context menu shows “Mark as expandable node”.
- Clicking this:
  - Converts the selected rectangle(s) into Expandable Node shape(s).
  - Initializes node props:
    - `title` (use existing text on shape if any, otherwise a default)
    - `isExpanded = false`.

The node remains movable and resizable like a normal shape.

### 8.2 Expand / Collapse Flow

**Expand:**

1. User clicks an Expandable Node.
2. If another node is currently expanded:
   - Collapse that node and restore layout.
3. Capture layout snapshot into `preExpandLayout`.
4. Set `isExpanded = true` on this node.
5. Show child shapes (where `parentNodeId === nodeId`).
6. Apply layout shifting for overlapping siblings as described earlier.
7. Animate growth and sibling movement.

**Collapse:**

1. User clicks on the header/collapse icon of the expanded node (or presses Esc while node is focused).
2. Set `isExpanded = false` on this node.
3. Hide child shapes.
4. Restore positions for all shapes from `preExpandLayout`.
5. Animate shrink and movement back.
6. Clear `expandedNodeId` in UI state.

### 8.3 Modes

- **Edit Mode**
  - Full tldraw toolbar enabled.
  - Can draw and edit shapes, mark nodes expandable, and edit sub-diagrams.

- **View Mode**
  - Drawing/creation tools disabled.
  - Shapes cannot be moved or edited.
  - Only allowed actions:
    - Pan & zoom
    - Expand/collapse nodes

Mode setting is part of `UiState` and should be persisted.

---

## 9. Acceptance Criteria

The initial implementation is “done” when:

1. Running `npm install` and `npm run dev` opens the app in a browser without errors.
2. The app shows:
   - A full-screen **dark** canvas.
   - A basic toolbar.
3. I can:
   - Draw rectangles, text, and arrows.
   - Pan and zoom the canvas.
4. I can:
   - Select a rectangle and mark it as an expandable node.
   - Click the node and see:
     - It expands smoothly with an animated transition.
     - Either:
       - Other shapes move away from the expanded region, or
       - Other shapes are clearly de-emphasised (fallback).
   - While expanded, draw shapes inside it (in Edit Mode) and have them treated as part of the sub-diagram (via `parentNodeId`).
   - Click again to collapse and see:
     - Child shapes disappear.
     - The node returns to its original size.
     - Other shapes return close to their original positions or visual state.
5. Reloading the page restores:
   - The shapes on the diagram.
   - Which mode I’m in (edit/view).
   - Theme preference (dark/light).
6. Clicking “Reset diagram”:
   - Clears the canvas.
   - Resets UI state.
   - Clears the associated `localStorage` entry.

Optional but desirable:

- Visible indicator (e.g. in the toolbar or header) showing which node is currently expanded.
- Keyboard shortcuts:
  - `Delete` to remove selected shapes.
  - `Esc` to:
    - Exit text editing, and/or
    - Collapse the currently expanded node if one is open.
- Theme toggle persisted to `localStorage`.

---

## 10. Implementation Notes for Codex

- Use ES module imports everywhere, for example:

    import React from "react";
    import { Tldraw } from "@tldraw/tldraw";

- Focus on clean, typed interfaces and clear separation between:
  - tldraw’s underlying store (geometry and shapes)
  - higher-level UI behaviour (expansion, layout, modes, persistence)

This file (`brief.md`) is the specification to implement.
