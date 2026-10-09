from __future__ import annotations

import io
from types import SimpleNamespace

import joblib
import numpy as np
import pytest

from petrophysics.prediction.regressor import (
    ALGORITHM_CAPABILITIES,
    SUPPORTED_ALGORITHMS,
    CalibratedGardner,
    algorithm_capabilities,
    deserialize_estimator,
    fit_gardner,
    fit_regressor,
    predict_regressor,
    serialize_estimator,
)
from services.workflow_regressor import with_well_indicators


def _power_law_data(n: int = 200, seed: int = 0):
    rng = np.random.default_rng(seed)
    rhob = rng.uniform(1.8, 2.8, n)
    dt = 10.0 ** (0.4 + 0.9 * np.log10(rhob)) * (1 + rng.normal(0, 0.005, n))
    gr = rng.uniform(20, 120, n)
    return np.column_stack([gr, rhob]), dt


def test_supported_algorithms_include_tier1():
    assert set(SUPPORTED_ALGORITHMS) >= {"extratrees", "random_forest", "ridge", "gardner"}


def test_gardner_recovers_power_law():
    matrix, target = _power_law_data()
    model = fit_regressor(
        matrix, target, "gardner", 42,
        feature_names=["gamma_ray", "bulk_density"], log_flags=[False, False],
    )
    assert isinstance(model, CalibratedGardner)
    assert model.slope == pytest.approx(0.9, abs=0.02)
    predicted = predict_regressor(model, matrix)
    assert np.isfinite(predicted).all()


def test_gardner_accepts_logged_density_column():
    matrix, target = _power_law_data()
    logged = matrix.copy()
    logged[:, 1] = np.log10(logged[:, 1])
    model = fit_regressor(
        logged, target, "gardner", 42,
        feature_names=["gamma_ray", "bulk_density"], log_flags=[False, True],
    )
    assert model.density_logged is True
    assert np.isfinite(predict_regressor(model, logged)).all()


def test_gardner_requires_density_feature():
    matrix, target = _power_law_data()
    with pytest.raises(ValueError, match="density feature"):
        fit_regressor(matrix, target, "gardner", 42, feature_names=["gamma_ray"])


def test_gardner_joblib_round_trip():
    matrix, target = _power_law_data()
    model = fit_regressor(matrix, target, "gardner", 42, feature_names=["gr", "rhob"])
    buffer = io.BytesIO()
    joblib.dump(model, buffer)
    buffer.seek(0)
    restored = joblib.load(buffer)
    assert np.allclose(model.predict(matrix), restored.predict(matrix))


def _rows(wells: list[str]):
    return [SimpleNamespace(well_id=f"id-{w}", well_name=w, depth=1000.0 + i) for i, w in enumerate(wells)]


def test_well_indicators_layout_and_order():
    matrix = np.ones((3, 2))
    rows = _rows(["B-1", "A-1", "B-1"])
    augmented, order = with_well_indicators(matrix, rows)
    assert order == ["A-1", "B-1"]
    assert augmented.shape == (3, 4)
    assert augmented[:, 2].tolist() == [0.0, 1.0, 0.0]
    assert augmented[:, 3].tolist() == [1.0, 0.0, 1.0]


def test_well_indicators_pinned_order_and_unseen_well():
    matrix = np.ones((2, 1))
    rows = _rows(["B-1", "C-1"])
    augmented, order = with_well_indicators(matrix, rows, ["A-1", "B-1"])
    assert order == ["A-1", "B-1"]
    assert augmented[:, 1].tolist() == [0.0, 0.0]
    assert augmented[:, 2].tolist() == [1.0, 0.0]


def test_fit_gardner_needs_two_finite_rows():
    matrix = np.array([[50.0, 0.0]])
    with pytest.raises(ValueError, match="at least 2 rows"):
        fit_gardner(matrix, np.array([70.0]), ["gamma_ray", "bulk_density"])


def test_catboost_categorical_joblib_round_trip():
    """R-06 S1b hard gate: native-categorical fit pickles through joblib
    with identical predictions."""
    import io

    import joblib

    from petrophysics.prediction.regressor import fit_regressor, predict_regressor, with_well_categories

    rng = np.random.default_rng(7)
    matrix = np.column_stack([rng.uniform(20, 120, 120), rng.uniform(1.8, 2.8, 120)])
    target = 50.0 + 0.3 * matrix[:, 0] + 10.0 * matrix[:, 1]
    names = ["A-1"] * 60 + ["B-1"] * 60
    model = fit_regressor(matrix, target, "catboost", 42, feature_names=["gr", "rhob"], cat_values=names)
    full = with_well_categories(matrix, names)
    before = predict_regressor(model, full)
    buffer = io.BytesIO()
    joblib.dump(model, buffer)
    buffer.seek(0)
    after = predict_regressor(joblib.load(buffer), full)
    assert np.allclose(before, after)
    assert np.isfinite(after).all()


def test_catboost_numeric_without_names():
    """Without well names CatBoost fits a plain numeric booster."""
    from petrophysics.prediction.regressor import fit_regressor, predict_regressor

    rng = np.random.default_rng(9)
    matrix = rng.uniform(0, 1, (50, 3))
    target = matrix[:, 0] * 2 + rng.normal(0, 0.01, 50)
    model = fit_regressor(matrix, target, "catboost", 42)
    assert np.isfinite(predict_regressor(model, matrix)).all()


# ---------------------------------------------------------------------------
# P0: Capability Registry and Bundle Contract
# ---------------------------------------------------------------------------


def test_p0_capability_registry_keys_and_contract():
    """Every supported algorithm declares required capability flags and satisfies
    the fit -> serialize -> deserialize -> predict bundle contract."""
    required_keys = {"needs_density", "uses_indicators", "probabilistic", "quantile", "extra_dep"}
    import importlib.util

    matrix, target = _power_law_data(n=60, seed=42)
    for algo in SUPPORTED_ALGORITHMS:
        if algo == "lightgbm" and importlib.util.find_spec("lightgbm") is None:
            continue  # capability-gated dependency; covered by test_lightgbm_clear_error_when_missing
        caps = algorithm_capabilities(algo)
        assert required_keys.issubset(caps.keys()), f"{algo} missing capability keys"
        kwargs = {}
        if caps["needs_density"]:
            kwargs = {"feature_names": ["gr", "rhob"], "log_flags": [False, False]}
        model = fit_regressor(matrix, target, algo, 42, **kwargs)
        payload = serialize_estimator(model)
        restored = deserialize_estimator(payload)
        pred_orig = predict_regressor(model, matrix)
        pred_rest = predict_regressor(restored, matrix)
        assert np.allclose(pred_orig, pred_rest), f"{algo} bundle round-trip prediction mismatch"


# ---------------------------------------------------------------------------
# R-01: HistGradientBoosting (+ quantile trio)
# ---------------------------------------------------------------------------


def test_r01_hgb_point_roundtrip():
    matrix, target = _power_law_data(n=80, seed=1)
    model = fit_regressor(matrix, target, "hgb", 42)
    payload = serialize_estimator(model)
    restored = deserialize_estimator(payload)
    pred = predict_regressor(restored, matrix)
    assert np.isfinite(pred).all()
    assert np.allclose(predict_regressor(model, matrix), pred)


def test_r01_hgb_quantile_trio_monotonicity():
    """Quantile fits obey P10 <= P50 <= P90 with margin on blind test points."""
    rng = np.random.default_rng(42)
    x = rng.uniform(10.0, 100.0, 200)
    noise = rng.normal(0.0, 5.0, 200)
    y = 2.0 * x + noise
    x_matrix = x.reshape(-1, 1)

    m10 = fit_regressor(x_matrix, y, "hgb_p10", 42)
    m50 = fit_regressor(x_matrix, y, "hgb_p50", 42)
    m90 = fit_regressor(x_matrix, y, "hgb_p90", 42)

    test_x = np.linspace(20.0, 90.0, 50).reshape(-1, 1)
    p10 = predict_regressor(m10, test_x)
    p50 = predict_regressor(m50, test_x)
    p90 = predict_regressor(m90, test_x)

    # In quantile regression, median should generally be >= P10 and <= P90
    assert (p10 <= p50 + 1.0).mean() >= 0.95
    assert (p50 <= p90 + 1.0).mean() >= 0.95
    assert (p10 <= p90).all()


# ---------------------------------------------------------------------------
# R-02: HuberRegressor (robust linear)
# ---------------------------------------------------------------------------


def test_r02_huber_roundtrip():
    matrix, target = _power_law_data(n=50, seed=2)
    model = fit_regressor(matrix, target, "huber", 42)
    payload = serialize_estimator(model)
    restored = deserialize_estimator(payload)
    pred = predict_regressor(restored, matrix)
    assert np.isfinite(pred).all()
    assert np.allclose(predict_regressor(model, matrix), pred)


def test_r02_huber_robust_to_spikes_vs_ridge():
    """An extreme outlier spike heavily biases Ridge but leaves Huber nearly intact."""
    rng = np.random.default_rng(42)
    n = 60
    x = rng.uniform(1.0, 10.0, n)
    y = 3.0 * x + 2.0 + rng.normal(0, 0.1, n)
    X = x.reshape(-1, 1)

    # Clean fit slopes
    huber_clean = fit_regressor(X, y, "huber", 42)
    ridge_clean = fit_regressor(X, y, "ridge", 42)

    # Inject extreme spike at single point
    y_spiked = y.copy()
    y_spiked[0] += 500.0

    huber_spiked = fit_regressor(X, y_spiked, "huber", 42)
    ridge_spiked = fit_regressor(X, y_spiked, "ridge", 42)

    huber_slope_diff = abs(huber_spiked.coef_[0] - huber_clean.coef_[0])
    ridge_slope_diff = abs(ridge_spiked.coef_[0] - ridge_clean.coef_[0])

    # Huber's slope change must be significantly smaller than Ridge's
    assert huber_slope_diff < ridge_slope_diff
    assert huber_slope_diff < 0.5


# ---------------------------------------------------------------------------
# R-03: BayesianRidge
# ---------------------------------------------------------------------------


def test_r03_bayesian_ridge_roundtrip():
    matrix, target = _power_law_data(n=50, seed=3)
    model = fit_regressor(matrix, target, "bayesian_ridge", 42)
    payload = serialize_estimator(model)
    restored = deserialize_estimator(payload)
    pred = predict_regressor(restored, matrix)
    assert np.isfinite(pred).all()
    assert np.allclose(predict_regressor(model, matrix), pred)


def test_r03_bayesian_ridge_predictive_std_widens_out_of_range():
    """BayesianRidge predictive variance is small in-sample and widens out-of-range."""
    rng = np.random.default_rng(42)
    x = rng.uniform(10.0, 20.0, 80)
    y = 2.0 * x + rng.normal(0, 0.2, 80)
    X = x.reshape(-1, 1)

    model = fit_regressor(X, y, "bayesian_ridge", 42)

    in_sample = np.array([[15.0]])
    out_of_sample = np.array([[100.0]])

    _, std_in = model.predict(in_sample, return_std=True)
    _, std_out = model.predict(out_of_sample, return_std=True)

    assert std_out[0] > std_in[0] * 3.0


# ---------------------------------------------------------------------------
# R-04: ElasticNetCV
# ---------------------------------------------------------------------------


def test_r04_elasticnet_roundtrip():
    matrix, target = _power_law_data(n=50, seed=4)
    model = fit_regressor(matrix, target, "elasticnet", 42)
    payload = serialize_estimator(model)
    restored = deserialize_estimator(payload)
    pred = predict_regressor(restored, matrix)
    assert np.isfinite(pred).all()
    assert np.allclose(predict_regressor(model, matrix), pred)


def test_r04_elasticnet_sparsity_on_redundant_features():
    """L1 penalty drives coefficients of pure noise features toward zero."""
    rng = np.random.default_rng(42)
    n = 100
    x_true = rng.uniform(1.0, 10.0, n)
    x_noise1 = rng.normal(0, 1.0, n)
    x_noise2 = rng.normal(0, 1.0, n)
    y = 5.0 * x_true + rng.normal(0, 0.05, n)

    X = np.column_stack([x_true, x_noise1, x_noise2])
    model = fit_regressor(X, y, "elasticnet", 42)

    coefs = model.coef_
    assert abs(coefs[0]) > 4.0
    assert abs(coefs[1]) < 0.1
    assert abs(coefs[2]) < 0.1


# ---------------------------------------------------------------------------
# R-05: MLPRegressor
# ---------------------------------------------------------------------------


def test_r05_mlp_roundtrip():
    matrix, target = _power_law_data(n=50, seed=5)
    model = fit_regressor(matrix, target, "mlp", 42)
    payload = serialize_estimator(model)
    restored = deserialize_estimator(payload)
    pred = predict_regressor(restored, matrix)
    assert np.isfinite(pred).all()
    assert np.allclose(predict_regressor(model, matrix), pred)


def test_r05_mlp_determinism_with_seed():
    """Fixed random seed guarantees deterministic MLP initialization and weights."""
    matrix, target = _power_law_data(n=40, seed=6)
    m1 = fit_regressor(matrix, target, "mlp", 42)
    m2 = fit_regressor(matrix, target, "mlp", 42)
    m3 = fit_regressor(matrix, target, "mlp", 999)

    pred1 = predict_regressor(m1, matrix)
    pred2 = predict_regressor(m2, matrix)
    pred3 = predict_regressor(m3, matrix)

    assert np.allclose(pred1, pred2)
    assert not np.allclose(pred1, pred3)


# ---------------------------------------------------------------------------
# Newly added methods: OLS, SVR, KNN, XGBoost, Gaussian Process, LightGBM
# ---------------------------------------------------------------------------


@pytest.mark.parametrize("algo", ["ols", "svr", "knn", "xgboost", "gaussian_process"])
def test_new_algorithms_bundle_round_trip(algo):
    """Every newly added algorithm satisfies the bundle contract."""
    matrix, target = _power_law_data(n=60, seed=7)
    model = fit_regressor(matrix, target, algo, 42)
    payload = serialize_estimator(model)
    restored = deserialize_estimator(payload)
    pred = predict_regressor(model, matrix)
    assert np.isfinite(pred).all()
    assert np.allclose(pred, predict_regressor(restored, matrix))


def test_ols_recovers_linear_signal():
    rng = np.random.default_rng(0)
    x = rng.uniform(0, 10, (100, 1))
    y = 2.5 * x[:, 0] + rng.normal(0, 0.01, 100)
    model = fit_regressor(x, y, "ols", 42)
    assert abs(model.coef_[0] - 2.5) < 0.01


def test_knn_interpolates_training_points():
    matrix, target = _power_law_data(n=60, seed=8)
    model = fit_regressor(matrix, target, "knn", 42)
    pred = predict_regressor(model, matrix)
    assert np.abs(pred - target).mean() < 0.5  # distance-weighted 1-NN on train rows


def test_gaussian_process_reports_uncertainty():
    """GPR exposes predictive std that widens away from the data."""
    matrix, target = _power_law_data(n=60, seed=9)
    model = fit_regressor(matrix, target, "gaussian_process", 42)
    in_sample = matrix[:5]
    out_of_sample = matrix[:1] + np.array([[30.0, 5.0]])
    _, std_in = model.predict(in_sample, return_std=True)
    _, std_out = model.predict(out_of_sample, return_std=True)
    assert float(np.mean(std_out)) > float(np.mean(std_in))


def test_lightgbm_clear_error_when_missing():
    """LightGBM degrades to an actionable message when not installed."""
    try:
        import lightgbm  # noqa: F401
        pytest.skip("lightgbm installed")
    except ImportError:
        pass
    matrix, target = _power_law_data(n=40, seed=10)
    with pytest.raises(ValueError, match="LightGBM is not installed"):
        fit_regressor(matrix, target, "lightgbm", 42)


# ---------------------------------------------------------------------------
# Consolidated quantile HGB (algorithm + quantile parameter)
# ---------------------------------------------------------------------------


def test_hgb_quantile_parameter_matches_legacy_variant():
    """hgb + quantile=0.9 produces the same pinball fit as legacy hgb_p90."""
    rng = np.random.default_rng(42)
    x = rng.uniform(10.0, 100.0, 150)
    y = 2.0 * x + rng.normal(0, 5.0, 150)
    xm = x.reshape(-1, 1)
    merged = fit_regressor(xm, y, "hgb", 42, quantile=0.9)
    legacy = fit_regressor(xm, y, "hgb_p90", 42)
    test_x = np.linspace(20.0, 90.0, 30).reshape(-1, 1)
    assert np.allclose(
        predict_regressor(merged, test_x), predict_regressor(legacy, test_x)
    )


def test_hgb_quantile_parameter_rejects_out_of_range():
    matrix, target = _power_law_data(n=40, seed=11)
    with pytest.raises(ValueError, match="between 0 and 1"):
        fit_regressor(matrix, target, "hgb", 42, quantile=1.5)


def test_resolve_algorithm_maps_legacy_aliases():
    from petrophysics.prediction.regressor import resolve_algorithm

    assert resolve_algorithm("hgb_p10") == ("hgb", 0.1)
    assert resolve_algorithm("hgb_p50") == ("hgb", 0.5)
    assert resolve_algorithm("hgb_p90") == ("hgb", 0.9)
    assert resolve_algorithm("hgb") == ("hgb", None)
    assert resolve_algorithm("") == ("extratrees", None)
    with pytest.raises(ValueError, match="Unsupported algorithm"):
        resolve_algorithm("not_a_model")

