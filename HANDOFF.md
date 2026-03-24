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
  - Bug Fix: Database connection patterns
    - Fixed formation_tops_service.py: get_db(project_id) → with get_db.locked_connection() as conn:
    - Fixed loading.py: conn = get_db.locked_connection() → with get_db.locked_connection() as conn:
    - Fixed ft_import call signature
  - Bug Fix: ParseResult unpacking
    - parse_formation_tops_csv() returns ParseResult object, not tuple
    - Fixed in loading.py to access .records and .errors attributes
  - Bug Fix: Make well_name optional in CSV parsing
    - Added default_well_name parameter to parse_formation_tops_csv()
    - Removed well_name from required columns
    - Clear error when CSV has no well_name and no default provided
    - Updated API and loading pipeline to pass well_name as default
  - Feature: Column mapping dialog in FormationTopsImporter
    - Parse CSV header and show column mapping dialog
    - Auto-map columns based on name matching
    - Allow user to manually map each field
    - Require formation_name and top_depth to be mapped
    - Pass well_name to backend for CSV without well column
  - Bug Fix: Column mapping case sensitivity
    - Column mapping keys were not normalized to lowercase
    - Parser normalized CSV headers but not mapping keys
    - Added normalized_mapping to fix case-insensitive matching
    - Added column_mapping to CommitRequest in loading.py
    - Pass column_mapping from API to parser
  - Tests pass (77), TypeScript clean

Next:
  - Unblocks: crossplot formation filter

Warnings:
  - test_crossplot.py (722 lines) remains over 80-line cap as tech debt
