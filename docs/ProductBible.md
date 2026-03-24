
---

## Part 26: Depth-Indexed Dataset Model (Session 021)

### D-197: text_curve_data and open dataset schema

All depth-indexed data — formation tops, core,
perforations, sidewall samples, text annotations —
is stored as a dataset with any mix of float and
text curves. User can add any number of curves to
any dataset. dataset_type is a hint for display
and default behavior only, not a constraint.

Two curve data tables:
  curve_data      → existing, float values
  text_curve_data → new, text values
    (curve_id UUID, depth FLOAT, value TEXT,
     quality_flag INT DEFAULT 0)

curve_type on curves table:
  'float' → stored in curve_data (existing)
  'text'  → stored in text_curve_data (new)

dataset_type on datasets table gains:
  'formation_tops', 'core', 'perforations',
  'sidewall_samples', 'annotations'
  (existing: 'raw_las', 'interpreted', 'synthetic')

The formation_tops standalone table is deprecated
and removed after migration (TASK-025A through 025F).

| # | Decision |
|---|---|
| D-197 | text_curve_data table added. All depth-indexed data stored as dataset+curves. formation_tops table deprecated. dataset_type is a display hint not a schema constraint. User can add any number of float or text curves to any dataset. |
