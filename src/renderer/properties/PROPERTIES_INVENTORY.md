# ClastOS Properties Inventory

## Status Legend
✅ Implemented — full properties UI exists
🔲 Placeholder — component exists but shows nothing
❌ Missing — no properties component at all

## Plot Documents (via PlotRegistry)

### Well Canvas
- ✅ Curve on track (color, line width, scale min/max, log/linear, reversed, opacity, fill, presets)
- ✅ Track (width, scale type, background, move left/right)
- ✅ Shading/fill properties (reference curve, fill mode, colors)
- 🔲 Canvas document itself (name, theme, scale)
- 🔲 Depth track (width, units)

### Crossplot
- 🔲 Chart (axes, scale, grid)
- 🔲 Dataset (color, opacity, point size)
- 🔲 Filter (type, range, active)
- 🔲 Trendline (type, color, show equation)

### Workflow (future)
- 🔲 Node (config params, execution mode, output config)
- 🔲 Edge (type, label)

## Project Browser Items

### Well
- 🔲 Well metadata (name, UWI, operator, field)
- 🔲 Unit system (ft/m)

### Dataset
- 🔲 Name, type, source file
- 🔲 Created date, curve count

### Curve (float)
- 🔲 Name, unit, min/max, point count
- 🔲 Display defaults (color, scale)

### Curve (text)
- 🔲 Name, values count

### Formation Top
- 🔲 Name, depth, method, confidence
- 🔲 Color (for canvas rendering)

### Canvas document (in tree)
- 🔲 Name, created date
- 🔲 Track count, curve count

## Workspace Items

### Pane tab
- 🔲 Document title (rename)

## Global
- 🔲 Project (name, location, unit system)
