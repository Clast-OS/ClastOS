# Zone Creator Panel — Design Spec
**Date:** 2026-04-10
**Status:** Approved
**Scope:** Zone dataset creation, canvas creation mode, Zones tab editor, Project Browser integration

---

## Overview

Three incremental slices delivered together:

1. **Zones Tab + Dataset Creation Dialog** — mount the existing ZoneCreatorPanel infrastructure into a new "Zones" tab in the ProjectBrowserDock; wire the "New Dataset" button to a creation form.
2. **Canvas Creation Mode + Track Header Dropdown** — right-click → "Create Zones" enters a green-crosshair mode; clicks partition the viewport depth range into zones; double-click exits. Zone tracks get a dataset dropdown in their header.
3. **Full Zones Tab Editor + Project Browser Empty Dataset** — inline name/top/bottom/color editing with linked boundary logic; "Auto-color" button; create empty datasets from Project Browser.

---

## Architecture

### Existing foundations used (not rebuilt)
- `ZoneCreatorPanel`, `ZoneCreatorWellPicker`, `ZoneCreatorDatasetPicker`, `ZoneCreatorSlotInspector`, `zoneCreatorStore` — already built, never mounted
- PIXI crosshair (`canvasHandleMouseMove`, `setupCanvasPixi`) — reused, color changed in zone creation mode
- `zonesApi.ts` — `createZoneDataset`, `postZoneEdit`, `fetchZoneDatasets`
- `zonesTrackStore` — `loadDatasetsForWell`, `loadDataset`, `invalidate`
- Backend edit-ops: `split`, `rename`, `recolor`, `resize_boundary`
- `DEFAULT_PALETTE` in `zonesSlotColors.ts`

### New tab in ProjectBrowserDock
`tab` union type grows from `'explorer' | 'palette'` to `'explorer' | 'zones' | 'palette'`. The Zones button appears between Explorer and Node Palette. Renders `<ZonesTabPanel />`.

### Zone creation mode state
New fields added to `useWellCanvasViewState`:
```ts
zoneCreationMode: boolean
setZoneCreationMode: (v: boolean) => void
```
Passed down to `CanvasOverlay` (cursor style) and canvas mouse handlers (crosshair color, click intercept).

---

## Slice 1 — Zones Tab + Dataset Creation Dialog

### ZoneDatasetCreateDialog.tsx (≤80 lines)
- **Trigger:** Clicking "+ New" in ZoneCreatorDatasetPicker (currently just clears selection)
- **Fields:** name (required), description (optional)
- **Envelope:** top_md and base_md default to the current canvas viewport depth range; editable
- **On submit:** calls `createZoneDataset({ well_id, name, description, kind: 'zonation', envelope_top_md, envelope_base_md })`, then `setDataset(newId)`, then `loadDataset(newId)`
- **Dismiss:** Escape key, Cancel button, or click outside
- **Styling:** Absolute overlay, `bg-gray-900 border border-gray-700 rounded-lg shadow-xl`, z-50. Matches JumpDepthDialog positioning pattern.

### ZonesTabPanel.tsx (≤80 lines)
- Top-level content for the Zones tab
- Renders: `ZoneCreatorWellPicker` → `ZoneCreatorDatasetPicker` (modified to open dialog) → `ZoneSlotList` (Slice 3)
- Before Slice 3 lands, renders existing `ZoneCreatorSlotInspector` + `ZoneCreatorSlotList`
- Owns dialog open/close state: `const [showCreate, setShowCreate] = useState(false)`

### ProjectBrowserDock.tsx (edit)
- Add `'zones'` to tab union
- Add "Zones" tab button with `Layers` icon (already imported in ZoneCreatorPanel)
- Render `<ZonesTabPanel />` when `tab === 'zones'`
- Auto-switch to Zones tab when `useZoneCreatorDataset()` becomes non-null (dataset selected or created)

---

## Slice 2 — Canvas Creation Mode + Track Header Dropdown

### useZoneCreationMode.ts (≤80 lines)
Hook owned by `WellCanvasView`, passed to canvas handlers.

**Interface:**
```ts
interface ZoneCreationMode {
  isActive: boolean
  activate: (envelopeTop: number, envelopeBase: number, datasetId: string) => void
  deactivate: () => void
  addSplit: (md: number) => Promise<void>  // posts split+rename+recolor ops
}
```

**addSplit logic:**
1. Appends `md` to sorted internal `splitMds[]`
2. Recomputes slot list: N+1 slots spanning `[envelopeTop, envelopeBase]`
3. Assigns `zone_1 … zone_N` names (sequential), random colors from `DEFAULT_PALETTE` (cycling)
4. Posts a single `postZoneEdit` call with all current ops (replace strategy: clear existing slots first via merge-all, then re-partition)
5. Calls `zonesTrackStore.invalidate(wellId)` → re-fetches → track re-renders

**Double-click to exit:** handled in the canvas pointer handler — if `zoneCreationMode.isActive` and event is `dblclick`, calls `deactivate()`.

### partitionSlots.ts (≤40 lines, pure function)
Extracted from `useZoneCreationMode` to stay within 80-line limit.
```ts
function partitionSlots(envelopeTop, envelopeBase, splitMds, palette): SlotSpec[]
```
Returns array of `{ top_md, base_md, zone_name, color }`. No side effects.

### TrackContextMenu.tsx (edit)
- Add "Create Zones" button with `Layers` icon
- Disabled if no active canvas or no well loaded
- On click:
  1. Read `viewportDepthFrom`, `viewportDepthTo` from canvas store
  2. If no zone dataset selected: auto-create one named "Zones" via `createZoneDataset`
  3. Call `zoneCreationMode.activate(viewportTop, viewportBase, datasetId)`
  4. Close context menu

### canvasHandleMouseMove.ts (edit)
- Add guard: if `zoneCreationMode` active → draw crosshair color `0x10B981` (green) instead of `0x3B82F6` (blue)

### canvasHandlePointerDown.ts (edit)
- Add guard at top: if `zoneCreationMode` active → call `addSplit(cursorDepth)` and return early (suppresses normal track-click behaviour)

### CanvasOverlay.tsx (edit)
- Apply `cursor-crosshair` CSS class to the surface div when `zoneCreationMode` is active
- Suppress context menu opening while in creation mode

### ZonesTrackHeader.tsx (≤80 lines)
- Rendered inside the zones track header region (similar to how CurveTrack headers render curve names)
- Shows current dataset name as a `<select>` dropdown
- Options populated from `useWellZoneDatasets(wellId)`
- On change: updates `track.datasetId` via canvas store action `updateZonesTrackDataset(trackId, datasetId)`
- Canvas store action triggers `loadDataset(newDatasetId)` and re-renders track

### Canvas store addition
New action: `updateZonesTrackDataset(canvasId, trackId, datasetId)` — updates the track's `datasetId` field in the canvas document.

---

## Slice 3 — Full Zones Tab Editor + Project Browser

### useLinkedBoundaries.ts (≤60 lines)
Pure hook for linked-boundary editing logic.
- Input: `slots: ZoneSlot[]`, `postEdit: (ops) => Promise<void>`
- Output: `editTop(slotId, newTopMd)`, `editBase(slotId, newBaseMd)`, `editName(slotId, name)`, `editColor(slotId, color)`
- `editTop(N)`: clamps to `[slots[N-1].top_md + 0.1, slots[N].base_md - 0.1]`, emits `resize_boundary` op for boundary between N-1 and N
- `editBase(N)`: clamps to `[slots[N].top_md + 0.1, slots[N+1].base_md - 0.1]`, emits `resize_boundary` op for boundary between N and N+1
- Batches linked ops: editing top of N automatically adjusts base of N-1

### ZoneColorPicker.tsx (≤50 lines)
- Small absolute popover showing `DEFAULT_PALETTE` color swatches (grid, 4 columns)
- Props: `currentColor`, `onPick(color: string)`, `onClose()`
- Calls `buildRecolorOp(slotId, color)` via parent
- Dismiss: click outside

### ZoneSlotRow.tsx (≤80 lines)
One editable row per slot.
- **Name:** click to enter inline edit mode (`<input>` replaces `<span>`), Enter/Escape to confirm/cancel
- **Top MD:** number input, blurs trigger `editTop()`
- **Base MD:** number input for bottom slot only (other bases are auto-derived); read-only with `text-gray-500` for middle slots (their base = next slot's top)
- **Color swatch:** colored square button, click opens `ZoneColorPicker`
- **Delete:** `×` button, only shown on hover, calls `buildMergeOp` with adjacent slot

### ZoneSlotList.tsx (≤80 lines)
- Renders `ZoneSlotRow` list ordered top→bottom
- "Add Zone" button: splits the last slot at its midpoint via `buildSplitOp`
- "Auto-color" button: cycles through `DEFAULT_PALETTE` and patches all slots with `buildRecolorOp` ops in one `postZoneEdit` call
- Uses `useLinkedBoundaries` for all edits
- Shows row count: `{slots.length} zones`

### Project Browser — Empty Dataset Creation
- Right-click on a well node in the Project Browser → "New Dataset" menu item
- Opens `ZoneDatasetCreateDialog` with well_id pre-filled, kind defaulting to `null` (unassigned)
- Created dataset appears in Properties as type "—" with a type dropdown: `raw | processed | zonation | …`
- Selecting "zonation" in Properties updates `dataset_type` via PATCH `/projects/datasets/{id}` (backend action to add)
- Dropping a `zonation` dataset onto the canvas creates a zones track (handled in canvas drop logic)

---

## Data Contracts

### Zone creation mode ops (sent as one batch per addSplit call)
```json
[
  { "op": "merge", "slot_ids": ["all-existing-slot-ids"] },
  { "op": "split", "slot_id": "root-slot-id", "split_md": 1200.0 },
  { "op": "split", "slot_id": "...", "split_md": 1500.0 },
  { "op": "rename", "slot_id": "...", "zone_name": "zone_1" },
  { "op": "rename", "slot_id": "...", "zone_name": "zone_2" },
  { "op": "recolor", "slot_id": "...", "color": "#E67E22" },
  { "op": "recolor", "slot_id": "...", "color": "#3498DB" }
]
```

### Linked boundary edit ops
```json
[
  { "op": "resize_boundary", "top_slot_id": "zone_1_id", "bottom_slot_id": "zone_2_id", "new_md": 1350.0 }
]
```

---

## Error Handling

| Scenario | Handling |
|----------|----------|
| Partition invariant violation (400) | Inline error on offending row; revert optimistic update |
| Edit conflict (409, base_seq mismatch) | Re-fetch dataset; re-apply local change |
| Creation mode with no dataset | Auto-create "Zones" dataset before activating mode |
| Drop zonation dataset on canvas | Creates zones track; if dataset has no slots, shows "Add zones" prompt |
| Linked boundary out of range | Clamp silently before submitting; no error shown |

---

## File Inventory

| File | Slice | Action |
|------|-------|--------|
| `ZoneDatasetCreateDialog.tsx` | 1 | New (≤80 lines) |
| `ZonesTabPanel.tsx` | 1 | New (≤80 lines) |
| `ProjectBrowserDock.tsx` | 1 | Edit — add Zones tab |
| `ZoneCreatorDatasetPicker.tsx` | 1 | Edit — wire dialog open |
| `useZoneCreationMode.ts` | 2 | New (≤80 lines) |
| `partitionSlots.ts` | 2 | New (≤40 lines) |
| `TrackContextMenu.tsx` | 2 | Edit — add Create Zones item |
| `canvasHandleMouseMove.ts` | 2 | Edit — green crosshair in creation mode |
| `canvasHandlePointerDown.ts` | 2 | Edit — intercept clicks in creation mode |
| `CanvasOverlay.tsx` | 2 | Edit — cursor-crosshair CSS + creation mode guard |
| `useWellCanvasViewState.ts` | 2 | Edit — add zoneCreationMode state |
| `ZonesTrackHeader.tsx` | 2 | New (≤80 lines) |
| `canvas store` | 2 | Edit — add updateZonesTrackDataset action |
| `useLinkedBoundaries.ts` | 3 | New (≤60 lines) |
| `ZoneColorPicker.tsx` | 3 | New (≤50 lines) |
| `ZoneSlotRow.tsx` | 3 | New (≤80 lines) |
| `ZoneSlotList.tsx` | 3 | New (≤80 lines) |
| `ZonesTabPanel.tsx` | 3 | Edit — swap in ZoneSlotList |
| Project Browser well node | 3 | Edit — add New Dataset action |
| `PropertiesRouter` + types | 3 | Edit — dataset type picker |

---

## Constraints

- All new files ≤ 80 lines. Files exporting exactly one thing.
- No new UI libraries. Use existing Tailwind + inline Pixi patterns.
- Zustand selectors only — never bare `useXxxStore()`.
- Backend edit-ops are the single source of truth; no optimistic writes that bypass `postZoneEdit`.
