# TASK-025: Formation Tops - Implementation Plan (Refined)

## Overview
Implement formation tops feature - horizontal geological markers on well logs.

## Breaking into Separate Tasks

### Task A: CSV Import for Formation Tops
- **Goal**: Parse CSV files and store in `formation_tops` table
- **Backend**: Create loader at `backend/loaders/formation_tops_parser.py`
- **Backend**: Create service at `backend/services/formation_tops_service.py`
- **Backend**: Create API endpoint at `backend/api/formation_tops.py`
- **Frontend**: Create API client at `src/renderer/lib/formationTopsApi.ts`
- **Frontend**: Create import UI component

### Task B: Canvas Horizontal Lines on Well Canvas
- **Goal**: Render formation top markers as horizontal lines on track view
- **Backend**: Add endpoint to fetch formation tops by well
- **Frontend**: Extend CanvasEngine or create FormationTrack renderer
- **Frontend**: Add to auto-layout (D-121 pattern)

### Task C: Formation Labels on Canvas
- **Goal**: Display formation names as labels on the track
- **Frontend**: Add label rendering to formation track
- **Frontend**: Handle label positioning and collisions

## Data Model (from schema.py:349)

```
formation_tops:
- top_id: TEXT PRIMARY KEY (UUID)
- well_id: TEXT NOT NULL (FK to wells)
- formation_name: TEXT NOT NULL
- top_depth_md: DOUBLE NOT NULL
- top_depth_tvd: DOUBLE (optional)
- base_depth_md: DOUBLE (optional)
- base_depth_tvd: DOUBLE (optional)
- group_name: TEXT (optional) - e.g., "Tertiary", "Cretaceous"
- age: TEXT (optional) - e.g., "Miocene", "Jurassic"
- lithology: TEXT (optional) - e.g., "Sandstone", "Limestone"
- interpreter: TEXT NOT NULL (FK to users)
- interpretation_date: DATE NOT NULL
- confidence: TEXT (high, medium, low)
- method: TEXT (optional) - e.g., "Gamma Ray", "Seismic"
- notes: TEXT (optional)
- version_number: INTEGER DEFAULT 1
- is_active: BOOLEAN DEFAULT TRUE
```

## CSV Format Specification (Task A Detail)

### Primary CSV Format (Recommended)
```csv
well_name,formation_name,top_depth,base_depth,group_name,lithology,confidence,method,notes
WELL-001,Sandstone,1500.5,1650.0,Tertiary,Sandstone,high,Gamma Ray,
WELL-001,Limestone,1650.0,1800.0,Tertiary,Limestone,high,Seismic,
WELL-001,Shale,1800.0,1950.0,Cretaceous,Shale,medium,Gamma Ray,Intermittent
```

### Alternative: LAS-style (Well Name + Depth + Formation)
```csv
WELL_NAME,FORMATION,DEPTH,GROUP,LITHOLOGY
WELL-001,Sandstone,1500.5,Tertiary,Sandstone
WELL-001,Limestone,1650.0,Tertiary,Limestone
```

### Alternative: JSON (for programmatic import)
```json
[
  {"well_name": "WELL-001", "formation_name": "Sandstone", "top_depth": 1500.5, "base_depth": 1650.0}
]
```

## Validation Rules

### Required Fields
- `well_name` or `well_id` - must match existing well in DB
- `formation_name` - non-empty string, max 255 chars
- `top_depth` - positive number, must be within well's depth range

### Optional Fields with Defaults
- `confidence` - defaults to "medium" if not provided
- `group_name` - auto-assigned from formation name lookup (future)
- `lithology` - optional, free text
- `interpretation_date` - defaults to current date

### Validation Logic
1. **Well existence check**: `well_name` must exist in `wells` table
2. **Depth range check**: `top_depth` must be within well's min/max depth
3. **Depth ordering**: `base_depth` (if provided) must be > `top_depth`
4. **Duplicate check**: Warn if same well+formation+depth combination exists
5. **Confidence enum**: Must be one of: high, medium, low

### Error Handling
- Invalid rows → skip with warning, continue processing
- Missing required fields → reject entire file with error message
- Unknown wells → report in summary, allow partial import

## Frontend UI Flow (Task A)

1. **Import Button**: In Well Canvas toolbar or Settings
2. **File Picker**: Accept .csv, .txt, .json files
3. **Preview Table**: Show parsed rows with validation status
4. **Column Mapping**: Auto-detect headers, allow manual override
5. **Import Action**: POST to /formation-tops/import
6. **Success Feedback**: Toast with count of imported tops

## API Endpoints (Task A)

```
POST /formation-tops/import
  - Body: { well_id: string, tops: FormationTopImport[] }
  - Response: { imported: number, errors: string[] }

GET /formation-tops/{well_id}
  - Response: FormationTop[] (active tops only)

GET /formation-tops/{well_id}/all
  - Response: FormationTop[] (including inactive/archived)

DELETE /formation-tops/{top_id}
  - Soft delete (is_active = false)

PATCH /formation-tops/{top_id}
  - Update fields (creates new version)
```

## Architecture (Three-Layer)

### Layer 1: Petrophysics
- `backend/loaders/formation_tops_parser.py` - pure CSV parsing, no DB
- Input: CSV string, column mapping
- Output: List of parsed records with validation errors
- No FastAPI imports, no DuckDB

### Layer 2: Services
- `backend/services/formation_tops_service.py` - business logic, knows DuckDB
- `import_tops(project_id, well_id, tops)` - bulk insert with version control
- `get_tops_for_well(well_id)` - retrieve formation markers
- `get_all_formations(project_id)` - for crossplot filter dropdown
- Does NOT import from fastapi

### Layer 3: API
- `backend/api/formation_tops.py` - thin routes only
- Max 20 lines per route function
- No SQL, no numpy

## Unblocks
- Crossplot formation filter becomes functional (currently empty skeleton)
- Auto-populate formation dropdown in crossplot
- Canvas displays geological markers