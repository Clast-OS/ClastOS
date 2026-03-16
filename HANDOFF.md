Last agent: Antigravity
Completed:
  - Cross-referenced DesignerUX/src/components/ with current implementation.
  - Added wells legend overlay (below COLOR BY, shows well names with colored dots).
  - Added Y-axis label (rotated, reads curveName from store).
  - Added X-axis label (centered bottom, reads curveName from store).
  - Added right-click context menu (Pan/Box/Facies/Copy/Export/Share/Settings).
  - Capitalized COLOR BY modes to match designer spec (Well/Depth/Formation/Fluid/Cluster).
  - Fixed crossplot mouse interaction: all pan/zoom/select via engine native DOM listeners.
  - Added cursor management (grab/grabbing/crosshair) inside CrossplotEngine.
  - Added viewport auto-fit (fitToData with 10% padding) and double-click to reset.
  - Removed debug console.log from crossplotStore.ts.
Next:
  - Implement histograms (X top, Y right) in CrossplotEngine or as SVG overlays.
  - Wire RightPanel Display section (point size, opacity) to CrossplotEngine config.
  - Wire RightPanel Reference Lines section toggles to show/hide mineral lines.
  - Add Selection Insight popup when box-select captures points.
  - Fix legacy type errors in WellCanvasView.tsx (16 errors).
Warnings:
  - WellCanvasView.tsx has 16 pre-existing type errors.
  - Histograms are not yet implemented — they were SVG in the designer but would need engine-level support for real data.
