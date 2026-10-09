from __future__ import annotations

import numpy as np
import pytest

from petrophysics.prediction.deep_regressor import (
    torch_installed,
    fit_cnn1d,
    fit_sequence,
)
from petrophysics.prediction.regressor import (
    fit_regressor,
    predict_regressor,
    serialize_estimator,
    deserialize_estimator,
)

pytestmark = pytest.mark.skipif(not torch_installed(), reason="torch not installed")


def _linear_data(n: int = 150, seed: int = 0):
    rng = np.random.default_rng(seed)
    matrix = rng.uniform(0.0, 10.0, (n, 3))
    target = 2.0 * matrix[:, 0] + rng.normal(0.0, 0.1, n)
    return matrix, target


@pytest.mark.parametrize("algo", ["cnn1d", "lstm", "gru"])
def test_deep_algorithms_recover_signal_and_round_trip(algo):
    """Every deep algorithm predicts the linear signal and satisfies the
    serialize -> deserialize -> exact-prediction bundle contract."""
    matrix, target = _linear_data()
    model = fit_regressor(matrix, target, algo, 42)
    pred = predict_regressor(model, matrix)
    assert np.isfinite(pred).all()
    # sanity: beats predicting the mean by a wide margin
    assert float(np.mean(np.abs(pred - target))) < float(np.mean(np.abs(np.full_like(target, target.mean()) - target)))
    restored = deserialize_estimator(serialize_estimator(model))
    assert np.allclose(pred, predict_regressor(restored, matrix))


def test_sequence_gru_stacked_with_dropout_round_trip():
    matrix, target = _linear_data(n=120, seed=1)
    model = fit_sequence(matrix, target, 42, cell_type="gru", hidden_units=32, layers=2, dropout=0.1)
    pred = model.predict(matrix)
    assert np.isfinite(pred).all()
    restored = deserialize_estimator(serialize_estimator(model))
    assert np.allclose(pred, restored.predict(matrix))


def test_deep_training_is_seeded_deterministic():
    matrix, target = _linear_data(n=80, seed=2)
    m1 = fit_regressor(matrix, target, "lstm", 42)
    m2 = fit_regressor(matrix, target, "lstm", 42)
    assert np.allclose(predict_regressor(m1, matrix), predict_regressor(m2, matrix))


def test_sequence_rejects_bad_cell_and_params():
    matrix, target = _linear_data(n=60, seed=3)
    with pytest.raises(ValueError, match="cell_type"):
        fit_sequence(matrix, target, 42, cell_type="rnn")
    with pytest.raises(ValueError, match="positive"):
        fit_sequence(matrix, target, 42, hidden_units=0)
    with pytest.raises(ValueError, match="Dropout"):
        fit_sequence(matrix, target, 42, dropout=1.5)


def test_cnn_fits_small_n_features():
    """Kernel larger than the feature width is clamped, not fatal."""
    rng = np.random.default_rng(4)
    matrix = rng.uniform(0, 10, (80, 1))
    target = 3.0 * matrix[:, 0]
    model = fit_cnn1d(matrix, target, 42, kernel_size=7)
    assert np.isfinite(model.predict(matrix)).all()
