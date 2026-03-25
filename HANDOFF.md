Last agent: Qwen Code
Completed:
- TASK-025E Regression Fix: Formation Tops datasets now visible in Project Browser
- Bug: GET /wells endpoint did not return dataset_type field
- Fixed backend/api/projects.py:
  - Added dataset_type to dataset SELECT query (line 143)
  - Added dataset_type to dataset response object (line 181)
  - Removed separate formation_tops table query (was lines 161-176)
  - Removed formationTops array from well response
- All 77 tests passing
- TypeScript typecheck clean

- FEAT: Versioned datasets + depth unit conversion for CSV import
  - Added get_unique_dataset_name() helper (dataset_import_service.py)
  - Formation tops and LAS imports now version: "Raw LAS" → "Raw LAS_2", etc.
  - Added convert_depth() for ft/m unit conversion
  - Frontend detects depth unit from CSV units row (ft, m, etc.)
  - Amber warning shown when CSV unit ≠ project unit
  - Depths converted automatically on import
  - Created cleanup_duplicate_datasets.py for one-time test DB cleanup
- All 77 tests passing
- TypeScript typecheck clean

- FIX: Temporal dead zone in ConfirmedState.tsx useEffect
  - Moved formCandidates and depthCandidates to top of useEffect
  - Fixed ReferenceError: Cannot access 'depthCandidates' before initialization

- FIX: Depth unit mismatch false positive
  - Normalized project unit to 'ft' or 'm' before comparison
  - Warning now only shows when units genuinely differ
  - No warning when both CSV and project use same unit (case-insensitive)

- FIX: Project browser hardcoded 'm' unit
  - Replaced three instances of hardcoded 'm' with projectUnit
  - Float curves now display correct project unit system
  - Text curves still show 'text' as expected

- FEAT: Delete support for all project browser nodes
  - Added DELETE /text-curve-data/{curve_id}/{depth} endpoint
  - Extended context menu with delete for canvas nodes
  - DeleteConfirm type extended to include 'canvas'
  - handleDelete now handles canvas deletion
  - Right-click on canvas → Delete Canvas → confirm → delete

- FEAT: Delete individual formation top rows
  - Added GET /text-curve-data/{curve_id} endpoint
  - TOPS text curves now expandable to show individual tops
  - Each top shows formation name + depth value
  - Right-click on top → "Delete top" → confirm bar → delete
  - Confirm message: "Remove {name} at {depth} {unit}?"
  - Uses DELETE /text-curve-data/{curve_id}/{depth}

- FIX: React hooks violation in renderCurve
  - Converted renderCurve function to CurveNode component
  - useEffect now legally called inside React component
  - Fixed "Rendered more hooks" error

- FIX: Remove button executes delete correctly
  - Added null check at top of handleDelete
  - onClick uses void operator: onClick={() => void handleDelete(...)}
  - Error handling logs error to console

- FIX: Formation tops compatibility endpoint + cascade deletes
  - Added GET /formation-tops/{well_id} compatibility endpoint
  - Reads from new dataset model (text_curve_data via TOPS curve)
  - Fixed DELETE /datasets/{id} cascade: text_curve_data → curve_data → curves → dataset
  - Fixed DELETE /curves/{id} cascade: text_curve_data → curve_data → curves
  - All deletes now properly handle text_curve_data foreign keys

- FIX: Register formation-tops compatibility router
  - Created backend/api/formation_tops_compat.py with dedicated router
  - Router registered in main.py without /projects prefix
  - Endpoint now accessible at /formation-tops/{well_id} as frontend expects

- FIX: formationTops not iterable in CanvasEngine
  - Added defensive guard: !this.formationTops?.length in renderFormationTops
  - Fixed API response mapping in WellCanvasView.tsx
  - getFormationTops returns {formation_tops: [...]} not array directly
  - Response mapped to FormationTop[] format for CanvasEngine

- FIX: Curve drag-and-drop from project browser
  - Removed unnecessary wrapper div in CurveNode component
  - Changed from <div key={id}><div draggable...></div></div> to <><div id={id} draggable...></div></>
  - Drag events now properly propagate to WellCanvasView drop handler

- FIX: dragover preventDefault for curve drop
  - Added native dragover listener with passive: false option
  - Belt-and-suspenders: inline onDragOver handler on surface div
  - Drop events now fire correctly when curves are dragged onto canvas

- FIX: transparent overlay for curve drag-drop on Pixi canvas
  - Added transparent overlay div on top of Pixi canvas
  - Overlay has pointerEvents: 'auto' only during drag (isDragging state)
  - Added isDragging state to appStore
  - ProjectBrowser sets isDragging on curve drag start/end
  - Overlay catches dragover/drop events that Pixi canvas blocks
  - Removed unused handleDragLeave/handleDrop handlers

Previous work (TASK-025 series):
- 025A: Created text_curve_data table in schema
- 025B: Created migrate_formation_tops.py script
- 025C: CSV importer writes to dataset+curves model
- 025D: GET /wells returns all dataset types
- 025E: Frontend project browser uses dataset model
- 025F: Removed formation_tops table

- FIX: Remove view switch from curve drag start
  - Removed setCurrentView('wellCanvas') from handleCurveDragStart in ProjectBrowser.tsx
  - View switch mid-drag caused re-render that fired onDragEnd immediately, setting isDragging=false before drop could happen
  - Drag-and-drop now completes reliably without premature drag end

- FIX: Sync drag overlay pointer-events via DOM ref, not React state
  - React setState is async — overlay had pointer-events:none when first dragover fired
  - Added overlayRef + window dragstart/dragend/drop listeners in WellCanvasView.tsx
  - Listeners directly set overlayRef.current.style.pointerEvents synchronously
  - Removed isDragging from useAppStore() destructure in WellCanvasView (no longer needed there)

Next:
- Run cleanup_duplicate_datasets.py on test project if needed
- Continue with other features

Warnings:
- test_crossplot.py (722 lines) remains over 80-line cap as tech debt
