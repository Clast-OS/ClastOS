Last agent: Codex
Completed:
  - TASK-025: Formation Tops Feature
    - Task A: CSV Import for Formation Tops
      - Created backend/loaders/formation_tops_parser.py (Layer 1 - pure CSV parsing)
      - Created backend/services/formation_tops_service.py (Layer 2 - DuckDB operations)
      - Created backend/api/formation_tops.py (Layer 3 - thin API routes)
      - Registered router in backend/main.py
      - Created frontend/src/renderer/lib/formationTopsApi.ts
    - Task B: Canvas horizontal lines on Well Canvas
      - Added setFormationTops() method to CanvasEngine
      - Added renderFormationTops() to draw horizontal lines at formation top depths
      - Added useEffect in WellCanvasView to fetch formation tops when active well changes
      - Lines colored by confidence level (green=high, amber=medium, red=low)
    - Task C: Formation labels on canvas
      - Added formationLabelsContainer to CanvasEngine
      - Added PIXI.Text labels showing formation name and depth
      - Labels displayed next to horizontal lines
    - Frontend CSV Importer UI
      - Created src/renderer/components/FormationTopsImporter.tsx
      - File upload button with CSV import functionality
      - Shows success/error messages
  - Bug Fix: CSV file detection in loader
    - Added _detect_file_type() function to detect LAS vs CSV
    - Modified /load/commit to route CSV files to formation tops import
    - CSV files dropped in project browser now auto-import as formation tops
  - Bug Fix: Database connection pattern
    - Fixed formation_tops_service.py: Changed get_db(project_id) to use with get_db.locked_connection() as conn:
    - Fixed loading.py: Changed conn = get_db.locked_connection() to with get_db.locked_connection() as conn:
    - Fixed ft_import call signature to pass (project_id, well_id, records, interpreter_id)
    - This fixes the '_GeneratorContextManager' object has no attribute 'execute' error
  - Tests pass (77), TypeScript clean

Next:
  - Unblocks: crossplot formation filter

Warnings:
  - test_crossplot.py (722 lines) remains over 80-line cap as tech debt
