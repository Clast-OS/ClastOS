Last agent: Codex
Completed:
- TASK-025: Formation Tops Feature - COMPLETE
- All tasks 025A through 025F completed
- 025A: Created text_curve_data table in schema
- 025B: Created migrate_formation_tops.py script
- 025C: CSV importer writes to dataset+curves model
- Created backend/services/dataset_import_service.py
- CSV import now creates dataset with DEPT (float) and TOPS (text) curves
- 025D: GET /wells returns all dataset types
- Updated endpoint to include dataset_type in response
- Removed formationTops array from response
- 025E: Frontend project browser uses dataset model
- Removed renderFormationTops function
- Added dataset_type icon mapping (raw_las, formation_tops, core, etc.)
- Added curve_type icon for text curves
- 025F: Removed formation_tops table
- Deleted formation_tops.py, formation_tops_service.py, formation_tops_parser.py
- Updated crossplot_filters_query.py to query from dataset model
- Updated test_crossplot.py formation filter test
- All 77 tests passing, TypeScript clean

- Feature: Units row detection in CSV import
- Frontend detects if row 2 looks like units (ft, m, gapi, etc.)
- Shows amber warning with option to toggle data start row
- Backend respects data_start_row parameter
- Skips units row when data_start_row=3

Next:
- Continue with other features

Warnings:
- test_crossplot.py (722 lines) remains over 80-line cap as tech debt
