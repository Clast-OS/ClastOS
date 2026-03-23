Last agent: Codex
Completed:
  - TASK-025 Task A: CSV Import for Formation Tops
  - Created backend/loaders/formation_tops_parser.py (Layer 1 - pure CSV parsing)
  - Created backend/services/formation_tops_service.py (Layer 2 - DuckDB operations)
  - Created backend/api/formation_tops.py (Layer 3 - thin API routes)
  - Registered router in backend/main.py
  - Created frontend/src/renderer/lib/formationTopsApi.ts
  - Tests pass (77), TypeScript clean

Next:
  - TASK-025 Task B: Canvas horizontal lines on Well Canvas
  - TASK-025 Task C: Formation labels on canvas
  - Unblocks: crossplot formation filter

Warnings:
  - test_crossplot.py (722 lines) remains over 80-line cap as tech debt
