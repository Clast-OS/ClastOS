# TASK-024 Addition -- Trendlines + Workflow Node Integration

Append this to task024_filters_agent.md.
This defines trendlines as first-class workflow node outputs
rendered on the crossplot canvas.

---

## Core Concept: Trendlines Are Workflow Node Results

A trendline on a crossplot is not a cosmetic overlay --
it is the output of a computation node applied to the
visible filtered dataset. This unifies the crossplot
with the Workflow Engine defined in ProductBible Part 17.

```
Linear trendline     = LinearRegression node
Quadratic trendline  = PolynomialRegression node (degree 2)
Cubic trendline      = PolynomialRegression node (degree 3)
Power law            = PowerLawRegression node
Exponential          = ExponentialRegression node
ML trendline         = ModelTrainer node (any algorithm)
Custom equation      = ExpressionNode (user-typed formula)
```

This means:
- Trendline parameters are saved in the workflow_instances table
- Trendline models (ML) are saved as model artifacts
- The same trendline can be applied to new wells via the Workflow Engine
- The agent can create, interpret, and apply trendlines

---

## Trendline Panel UI

Add a "Trendlines" tab next to "Filters" in the Analysis panel:

```
+-- Filters --+-- Trendlines --+-- Statistics ---------------------+
|            | [+ Add Trendline]    [Run All]                      |
|                                                                |
|  +-----------------------------------------------------------+  |
|  | * Linear               R2=0.847  RMSE=0.041   [edit] [x]  |  |
|  |   y = 2.847 - 0.523x                                      |  |
|  +-----------------------------------------------------------+  |
|  +-----------------------------------------------------------+  |
|  | * Polynomial (deg 2)   R2=0.891  RMSE=0.033   [edit] [x]  |  |
|  |   y = 2.91 - 0.48x - 0.21x^2                              |  |
|  +-----------------------------------------------------------+  |
|  +-----------------------------------------------------------+  |
|  | o Random Forest        not run yet              [run] [x] |  |
|  +-----------------------------------------------------------+  |
|                                                                |
|  Applied to: * All visible points  o Filtered points only       |
+------------------------------------------------------------------+
```

Applied to toggle is critical:
- "All visible points" -- trendline fits the full dataset
- "Filtered points only" -- trendline fits only points passing
  the active filter stack (e.g. trendline for clean sands only)
This allows comparing the trend of one facies vs another.

---

## Trendline Types

### [+ Add Trendline] picker:

```
Classical
  - Linear              y = a + bx
  - Quadratic           y = a + bx + cx^2
  - Cubic               y = a + bx + cx^2 + dx^3
  - Power Law           y = a * x^b
  - Exponential         y = a * e^(bx)
  - Logarithmic         y = a + b * ln(x)

Machine Learning
  - Random Forest
  - Gradient Boosting (XGBoost)
  - Neural Network (MLP)
  - Support Vector Regression
  - Gaussian Process      <- gives confidence interval band

Petrophysical
  - Pickett Plot          <- log(Rt) vs log(NPHI), extracts Rw, m
  - Hingle Plot           <- Rt^-1/2 vs porosity, linear water line
  - Custom equation       <- user types: "2.71 * exp(-1.8 * x)"
```

Petrophysical trendlines are the differentiator from generic
plotting tools. No Python library ships Pickett Plot as a
built-in trendline type. ClastOS does.

---

## Classical Trendlines

### Backend: POST /crossplot/trendline/classical

Request:
```json
{
  "well_ids": ["uuid1", "uuid2"],
  "x_curve_id": "...",
  "y_curve_id": "...",
  "trendline_type": "polynomial",
  "degree": 2,
  "filters": [...],           // same filter stack as the crossplot
  "apply_to": "filtered",     // "all" or "filtered"
  "x_range": [null, null],    // optional clamp for fit
  "confidence_interval": 0.95 // optional, 0.0 = no CI
}
```

Backend uses numpy/scipy for fitting:

```python
import numpy as np
from scipy import stats
from scipy.optimize import curve_fit
from sklearn.preprocessing import PolynomialFeatures
from sklearn.linear_model import LinearRegression
from sklearn.metrics import r2_score, mean_squared_error

def fit_trendline(x: np.ndarray, y: np.ndarray,
                  trendline_type: str, degree: int = 1,
                  confidence: float = 0.95) -> dict:

    if trendline_type == 'linear':
        slope, intercept, r, p, se = stats.linregress(x, y)
        y_pred = slope * x + intercept
        coefficients = [intercept, slope]

    elif trendline_type == 'polynomial':
        coefficients = np.polyfit(x, y, degree)
        y_pred = np.polyval(coefficients, x)

    elif trendline_type == 'power_law':
        # y = a * x^b -- fit in log space
        log_x = np.log(np.maximum(x, 1e-10))
        log_y = np.log(np.maximum(y, 1e-10))
        b, log_a, *_ = stats.linregress(log_x, log_y)
        a = np.exp(log_a)
        y_pred = a * np.power(x, b)
        coefficients = [a, b]

    elif trendline_type == 'exponential':
        # y = a * e^(bx)
        def exp_func(x, a, b):
            return a * np.exp(b * x)
        popt, _ = curve_fit(exp_func, x, y, maxfev=10000)
        y_pred = exp_func(x, *popt)
        coefficients = popt.tolist()

    r2 = r2_score(y, y_pred)
    rmse = np.sqrt(mean_squared_error(y, y_pred))

    # Confidence interval band (if requested)
    ci_upper = ci_lower = None
    if confidence > 0:
        ci_upper, ci_lower = compute_prediction_interval(
            x, y, y_pred, confidence
        )

    # Generate smooth curve for rendering (200 points across x range)
    x_smooth = np.linspace(x.min(), x.max(), 200)
    if trendline_type == 'polynomial':
        y_smooth = np.polyval(coefficients, x_smooth)
    # ... etc per type

    return {
        "coefficients": coefficients,
        "equation_str": format_equation(trendline_type, coefficients, degree),
        "r2": round(r2, 4),
        "rmse": round(rmse, 4),
        "n_points": len(x),
        "curve_points": [{"x": float(xi), "y": float(yi)}
                         for xi, yi in zip(x_smooth, y_smooth)],
        "ci_upper": ci_band_to_dict(x_smooth, ci_upper),
        "ci_lower": ci_band_to_dict(x_smooth, ci_lower)
    }
```

Response:
```json
{
  "trendline_id": "uuid",
  "trendline_type": "polynomial",
  "degree": 2,
  "equation_str": "y = 2.91 - 0.48x - 0.21x^2",
  "coefficients": [2.91, -0.48, -0.21],
  "r2": 0.891,
  "rmse": 0.033,
  "n_points": 8241,
  "applied_to": "filtered",
  "curve_points": [
    {"x": -0.05, "y": 2.889},
    {"x": -0.02, "y": 2.873}
  ],
  "ci_upper": [...],
  "ci_lower": [...]
}
```

---

## ML Trendlines -- Workflow Node Integration

ML trendlines are the Model Trainer node from D-145
applied directly from the crossplot context.

When user adds an ML trendline, the crossplot creates
a mini workflow automatically:

```
[CrossplotData (X,Y filtered)] -> [ModelTrainer] -> [TrendlineRenderer]
```

This is not a new system -- it reuses the exact workflow nodes
defined in ProductBible Part 17, D-145.

### Backend: POST /crossplot/trendline/ml

```json
{
  "well_ids": ["uuid1"],
  "x_curve_id": "...",
  "y_curve_id": "...",
  "filters": [...],
  "apply_to": "filtered",
  "algorithm": "random_forest",
  "hyperparameters": {
    "n_estimators": 100,
    "max_depth": 5
  },
  "cross_validate": true,
  "cv_folds": 5,
  "save_as_workflow_node": true  // saves to workflow_instances table
}
```

Backend:
```python
from sklearn.ensemble import RandomForestRegressor, GradientBoostingRegressor
from sklearn.neural_network import MLPRegressor
from sklearn.svm import SVR
from sklearn.model_selection import cross_val_score
import joblib
import json

def fit_ml_trendline(x: np.ndarray, y: np.ndarray,
                     algorithm: str, hyperparams: dict,
                     cv_folds: int = 5) -> dict:

    models = {
        'random_forest': RandomForestRegressor,
        'gradient_boosting': GradientBoostingRegressor,
        'neural_network': MLPRegressor,
        'svr': SVR
    }

    ModelClass = models[algorithm]
    model = ModelClass(**hyperparams)

    # Cross-validation first
    cv_scores = cross_val_score(
        model, x.reshape(-1,1), y,
        cv=cv_folds, scoring='r2'
    )

    # Full fit
    model.fit(x.reshape(-1,1), y)
    y_pred = model.predict(x.reshape(-1,1))

    r2 = r2_score(y, y_pred)
    rmse = np.sqrt(mean_squared_error(y, y_pred))

    # Feature importance (for tree models)
    importance = None
    if hasattr(model, 'feature_importances_'):
        importance = float(model.feature_importances_[0])

    # Generate smooth prediction curve
    x_smooth = np.linspace(x.min(), x.max(), 200)
    y_smooth = model.predict(x_smooth.reshape(-1,1))

    # Confidence interval via bootstrap (for non-GP models)
    ci = bootstrap_confidence_interval(model, x, y, x_smooth)

    # Serialize model for storage
    model_bytes = joblib.dumps(model)

    return {
        "r2": round(r2, 4),
        "rmse": round(rmse, 4),
        "cv_r2_mean": round(cv_scores.mean(), 4),
        "cv_r2_std": round(cv_scores.std(), 4),
        "cv_scores": cv_scores.tolist(),
        "n_points": len(x),
        "curve_points": list(zip(x_smooth.tolist(), y_smooth.tolist())),
        "ci_upper": ci['upper'],
        "ci_lower": ci['lower'],
        "feature_importance": importance,
        "model_bytes": model_bytes  # stored in DB, not returned to frontend
    }
```

For Gaussian Process specifically:
GP gives native confidence intervals -- the CI band shows
model uncertainty, which widens in data-sparse regions.
This is the most scientifically honest trendline available.

```python
from sklearn.gaussian_process import GaussianProcessRegressor
from sklearn.gaussian_process.kernels import RBF, WhiteKernel

kernel = RBF() + WhiteKernel()
gp = GaussianProcessRegressor(kernel=kernel, n_restarts_optimizer=5)
gp.fit(x.reshape(-1,1), y)

y_smooth, sigma = gp.predict(x_smooth.reshape(-1,1), return_std=True)
ci_upper = y_smooth + 2 * sigma   # 95% CI
ci_lower = y_smooth - 2 * sigma
```

---

## Petrophysical Trendlines

These are domain-specific and not available in any
generic plotting library.

### Pickett Plot

Classic Archie analysis. On a log(Rt) vs log(NPHI) crossplot:
- The water line has slope = -m (cementation exponent)
- Where it crosses porosity axis = log(Rw^(1/n)) roughly

Backend computes:
```python
def fit_pickett_plot(log_rt: np.ndarray,
                     log_phi: np.ndarray) -> dict:
    # Linear regression on log-log scale
    slope, intercept, r, _, _ = stats.linregress(log_phi, log_rt)
    m = -slope                    # cementation exponent
    rw_apparent = 10**(intercept) # apparent Rw

    # Draw water saturation lines (Sw = 100%, 80%, 60%, 40%)
    sw_lines = []
    for sw in [1.0, 0.8, 0.6, 0.4]:
        # Shift water line by log(Sw^n) -- assume n=2
        offset = 2 * np.log10(sw)
        sw_lines.append({
            "sw": sw,
            "label": f"Sw={int(sw*100)}%",
            "intercept": intercept - offset,
            "slope": slope
        })

    return {
        "m": round(m, 3),
        "rw_apparent": round(rw_apparent, 4),
        "r2": round(r**2, 4),
        "water_line": {"slope": slope, "intercept": intercept},
        "sw_lines": sw_lines,
        "interpretation": f"m={m:.2f}, Rw~{rw_apparent:.4f} ohm.m"
    }
```

Pickett is only offered when:
X axis = porosity-type curve AND Y axis = resistivity-type curve
(detected via PWLS quantity_type)
Otherwise not shown in the picker.

### Custom Equation

User types an equation using x as the variable:
```
Examples:
  2.71 * exp(-1.8 * x)
  2.87 - 0.98 * x + 0.15 * x**2
  (2.65 * (1 - x)) + (1.0 * x)   <- density-porosity line
```

Backend evaluates safely using numpy:
```python
import numpy as np

def evaluate_custom_equation(equation: str,
                              x: np.ndarray) -> np.ndarray:
    # Whitelist allowed operations -- no exec, no eval on raw string
    allowed = {
        'x': x, 'exp': np.exp, 'log': np.log, 'log10': np.log10,
        'sqrt': np.sqrt, 'sin': np.sin, 'cos': np.cos,
        'abs': np.abs, 'pi': np.pi, 'e': np.e
    }
    # Use asteval for safe mathematical expression evaluation
    # pip install asteval
    from asteval import Interpreter
    aeval = Interpreter(usersyms=allowed)
    result = aeval(equation)
    if aeval.error:
        raise ValueError(f"Invalid equation: {aeval.error_msg}")
    return np.asarray(result)
```

---

## Rendering Trendlines in Pixi.js

Add to CrossplotEngine.ts:

```typescript
interface RenderedTrendline {
  trendlineId: string
  label: string
  color: string
  lineWidth: number
  dashPattern: number[] | null  // null = solid, [5,3] = dashed
  curvePoints: {x: number, y: number}[]
  ciUpper: {x: number, y: number}[] | null
  ciLower: {x: number, y: number}[] | null
  equation: string
  r2: number
}

renderTrendlines(trendlines: RenderedTrendline[]): void {
  this.trendlineGraphics.clear()

  for (const trendline of trendlines) {
    if (!trendline.visible) continue

    // Draw CI band first (behind the line)
    if (trendline.ciUpper && trendline.ciLower) {
      this.drawCIBand(
        trendline.ciUpper,
        trendline.ciLower,
        trendline.color,
        0.12  // very subtle fill
      )
    }

    // Draw the trendline
    this.trendlineGraphics.lineStyle({
      width: trendline.lineWidth,
      color: parseInt(trendline.color.replace('#', ''), 16),
      alpha: 0.9
    })

    // Dash pattern support
    if (trendline.dashPattern) {
      this.drawDashedLine(trendline.curvePoints, trendline.dashPattern)
    } else {
      this.drawSolidLine(trendline.curvePoints)
    }

    // Label at right end of line
    this.drawTrendlineLabel(trendline)
  }
}

private drawCIBand(upper: Point[], lower: Point[],
                   color: string, alpha: number): void {
  // Draw polygon: upper points forward + lower points backward
  const allPoints = [
    ...upper.map(p => ({ x: this.xToPixel(p.x), y: this.yToPixel(p.y) })),
    ...[...lower].reverse().map(p => ({
      x: this.xToPixel(p.x), y: this.yToPixel(p.y)
    }))
  ]

  this.trendlineGraphics.beginFill(
    parseInt(color.replace('#',''), 16), alpha
  )
  this.trendlineGraphics.drawPolygon(
    allPoints.flatMap(p => [p.x, p.y])
  )
  this.trendlineGraphics.endFill()
}
```

Default trendline colors (distinct from scatter point colors):
```
Linear:              #FBBF24  (bright amber -- prominent)
Quadratic:           #60A5FA  (light blue)
Cubic:               #A78BFA  (lavender)
Power Law:           #34D399  (emerald)
Exponential:         #F87171  (rose)
Gaussian Process:    #E879F9  (fuchsia -- with CI band)
Random Forest:       #FB923C  (orange)
Gradient Boosting:   #4ADE80  (green)
Pickett water line:  #94A3B8  (slate -- reference line)
Sw lines:            #64748B  (darker slate -- dashed)
Custom:              #FCD34D  (gold)
Mineral lines:       per formation (pre-defined)
```

---

## Trendline Comparison Panel

When multiple trendlines are active, show a comparison table
below the trendline list:

```
+-- Model Comparison ---------------------------------------------+
|  Model              R2       RMSE     CV R2    Points           |
|  -------------------------------------------------------------- |
|  Linear             0.847    0.041    -        8,241            |
|  Polynomial deg2    0.891    0.033    -        8,241            |
|  Random Forest      0.934    0.024    0.921     8,241           |  <- best
|  Gaussian Process   0.928    0.027    -        8,241            |
+-----------------------------------------------------------------+
Best model: Random Forest (R2=0.934)
```

The best model row is highlighted. This is the information
a petrophysicist needs to choose which trendline to trust.

---

## Saving ML Trendlines as Workflow Nodes

When save_as_workflow_node=true in the ML trendline request,
the backend creates a WorkflowInstance record:

```python
workflow = {
  "workflow_id": new_uuid(),
  "project_id": active_project_id,
  "name": f"ML Trendline: {x_curve_name} vs {y_curve_name}",
  "scope": "project",
  "template_only": False,
  "status": "complete",
  "workflow_json": json.dumps({
    "nodes": [
      {
        "node_id": "n1",
        "node_type": "feature_builder",
        "config": {"input_curves": [x_curve_id]},
        "position": {"x": 100, "y": 200}
      },
      {
        "node_id": "n2",
        "node_type": "model_trainer",
        "config": {
          "algorithm": algorithm,
          "hyperparameters": hyperparams,
          "target_curve_id": y_curve_id,
          "model_bytes_key": model_storage_key
        },
        "position": {"x": 400, "y": 200}
      }
    ],
    "edges": [
      {"from": "n1.output", "to": "n2.feature_matrix"}
    ]
  })
}
```

This means:
- The trendline model appears in the Workflow Builder (Cmd+W)
- It can be applied to NEW wells via the Model Applier node
- The petrophysicist trained a model on one well, applies to 50
- The crossplot became the ML training interface

---

## Agent Integration with Trendlines

The agent understands trendlines natively:

```
User: "fit a line through the clean sands"
Agent: Checks active filters. Finds "Clean sands (GR < 50)" filter.
       Proposes: Linear trendline applied to filtered points only.

+-----------------------------------------+
| Agent Proposal                          |
|                                         |
| Add linear trendline                    |
| Applied to: filtered points (GR < 50)   |
| Estimated R2: ~0.82 (based on preview)  |
|                                         |
| [Accept]  [Modify]  [Reject]            |
+-----------------------------------------+

User: "which model fits best?"
Agent: Runs Linear + Polynomial(2) + Random Forest.
       Reports comparison table.
       "Random Forest has the best fit (R2=0.934) but only
        marginally better than Polynomial degree 2 (R2=0.891).
        For petrophysical interpretation, the simpler polynomial
        is more defensible -- it avoids overfitting noise."

User: "what does the slope tell us?"
Agent: Reads the linear regression slope.
       "The slope of -0.523 on the RHOB vs NPHI crossplot
        indicates that as neutron porosity increases by 0.1 V/V,
        bulk density decreases by 0.052 g/cc. This is consistent
        with a sandstone-dominated interval (clean sand slope
        is typically -0.5 to -0.6 on this crossplot).
        The matrix density implied by the y-intercept (2.847 g/cc)
        is close to sandstone grain density (2.65 g/cc), suggesting
        some mixed lithology or shaliness."

User: "apply this model to all wells"
Agent: Detects saved workflow node from last ML trendline.
       Proposes: Run Model Applier on all wells with compatible data.
       [Accept] opens Workflow Builder with the node pre-loaded.

User: "is this a pickett plot?"
Agent: Checks if Y=resistivity and X=porosity.
       If yes: "This is a candidate for Pickett analysis.
                Shall I add a Pickett water line?
                I'll need to know the formation water
                resistivity (Rw) -- do you have a value?"
       Proposes: Add Pickett trendline with Rw input dialog.
```

---

## New Backend Tests

Add to test_crossplot.py:

- test_linear_trendline_returns_equation_and_r2
- test_polynomial_degree2_fit
- test_polynomial_degree3_fit
- test_power_law_fit_positive_values
- test_exponential_fit
- test_trendline_applied_to_filtered_points_only
- test_trendline_applied_to_all_points
- test_ml_trendline_random_forest
- test_ml_trendline_cross_validation
- test_ml_trendline_saves_workflow_instance
- test_gaussian_process_returns_confidence_interval
- test_pickett_plot_only_for_rt_phi_axes
- test_custom_equation_valid
- test_custom_equation_invalid_raises_error
- test_custom_equation_no_exec_injection
- test_trendline_curve_points_200_steps

---

## Updated Done Condition (adds to TASK-024)

21. Add linear trendline to DEN vs NEU crossplot ->
    line renders with equation and R2 shown
22. Add polynomial degree 2 -> comparison table appears
23. Apply trendline to filtered points (GR < 50) only ->
    fit excludes shaly points
24. Run Random Forest trendline -> CV R2 shown
25. Gaussian Process shows CI band on canvas
26. Type "fit a line through the clean sands" in agent ->
    agent proposes linear fit on active filter
27. Type "which model fits best" -> agent runs 3 models,
    reports comparison, recommends simpler model
28. Save ML trendline as workflow node ->
    appears in Workflow Builder (Cmd+W)
29. All 16 new trendline tests pass
