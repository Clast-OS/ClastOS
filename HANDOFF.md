Last agent: Codex
Completed:
  - TASK-025 Task A: CSV Import for Formation Tops
    - Created backend/loaders/formation_tops_parser.py (Layer 1 - pure CSV parsing)
    - Created backend/services/formation_tops_service.py (Layer 2 - DuckDB operations)
    - Created backend/api/formation_tops.py (Layer 3 - thin API routes)
    - Registered router in backend/main.py
    - Created frontend/src/renderer/lib/formationTopsApi.ts
  - TASK-025 Task B: Canvas horizontal lines on Well Canvas
    - Added setFormationTops() method to CanvasEngine
    - Added renderFormationTops() to draw horizontal lines at formation top depths
    - Added useEffect in WellCanvasView to fetch formation tops when active well changes
    - Lines colored by confidence level (green=high, amber=medium, red=low)
  - TASK-025 Task C: Formation labels on canvas
    - Added formationLabelsContainer to CanvasEngine
    - Added PIXI.Text labels showing formation name and depth
    - Labels displayed next to horizontal lines
  - Tests pass (77), TypeScript clean

Next:
  - Unblocks: crossplot formation filter

Warnings:
  - test_crossplot.py (722 lines) remains over 80-line cap as tech debt
