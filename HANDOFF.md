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

Previous work (TASK-025 series):
- 025A: Created text_curve_data table in schema
- 025B: Created migrate_formation_tops.py script
- 025C: CSV importer writes to dataset+curves model
- 025D: GET /wells returns all dataset types
- 025E: Frontend project browser uses dataset model
- 025F: Removed formation_tops table

Next:
- Verify formation tops datasets display with Layers icon in UI
- Continue with other features

Warnings:
- test_crossplot.py (722 lines) remains over 80-line cap as tech debt
