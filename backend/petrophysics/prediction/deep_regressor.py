"""Deep-learning regressors (1D CNN, LSTM/GRU) on tabular curve features.

BUNDLE CONTRACT: the fitted TorchTabularRegressor is sklearn-shaped (predict(matrix),
joblib-picklable). Weights, normalization buffers and the architecture spec ride
inside __getstate__ as a torch.save byte payload, so the standard
serialize_estimator -> base64 -> JSON path used by saved models keeps working
unchanged.

Every helper degrades to an actionable ValueError when torch is not installed,
mirroring the LightGBM capability gate. Deterministic CPU training only.
"""
from __future__ import annotations

import base64
import io
from typing import Any, Callable

import numpy as np

DEFAULT_CNN_KERNEL = 3
DEFAULT_CNN_FILTERS = 32
DEFAULT_HIDDEN_UNITS = 64
DEFAULT_LAYERS = 1
DEFAULT_DROPOUT = 0.0
EPOCHS = 120
BATCH_SIZE = 32
LEARNING_RATE = 1e-3
VALIDATION_FRACTION = 0.2
PATIENCE = 12


def torch_installed() -> bool:
    """Whether the torch dependency is importable in this environment."""
    import importlib.util
    return importlib.util.find_spec("torch") is not None


def require_torch() -> None:
    """Raise an actionable refusal when torch is missing."""
    if not torch_installed():
        raise ValueError(
            "PyTorch is not installed in this environment. "
            "Pick a tree/linear algorithm or install torch to use the deep-learning regressors."
        )


# ---------------------------------------------------------------------------
# Module builders (spec -> nn.Module). The spec dict is what travels inside
# the serialized bundle, so restoring never trusts a repr string.
# ---------------------------------------------------------------------------

def build_module(spec: dict[str, Any]) -> Callable[[Any], Any]:
    """Rebuild the nn.Module shell from a serialization spec. Pure factory."""
    import torch
    from torch import nn

    kind = str(spec.get("arch") or "")

    if kind == "cnn1d":
        n_features = int(spec["n_features"])
        kernel = max(1, min(int(spec["kernel"]), n_features))
        filters = int(spec["filters"])

        class _Cnn(nn.Module):
            def __init__(self) -> None:
                super().__init__()
                self.conv = nn.Sequential(
                    nn.Conv1d(1, filters, kernel_size=kernel, padding=kernel // 2),
                    nn.ReLU(),
                    nn.Conv1d(filters, filters, kernel_size=kernel, padding=kernel // 2),
                    nn.ReLU(),
                    nn.AdaptiveAvgPool1d(1),
                    nn.Flatten(),
                )
                self.head = nn.Linear(filters, 1)

            def forward(self, x: Any) -> Any:
                # (batch, features) -> (batch, channel=1, features)
                return self.head(self.conv(x.unsqueeze(1)))

        return _Cnn()

    if kind in ("sequence_lstm", "sequence_gru"):
        n_features = int(spec["n_features"])
        units = int(spec["units"])
        layers = max(1, int(spec["layers"]))
        dropout = float(spec.get("dropout", 0.0))
        rnn_cls = nn.LSTM if kind == "sequence_lstm" else nn.GRU
        rnn = rnn_cls(n_features, units, num_layers=layers, batch_first=True, dropout=dropout if layers > 1 else 0.0)

        class _Encoder(nn.Module):
            def __init__(self) -> None:
                super().__init__()
                self.rnn = rnn
                self.head = nn.Linear(units, 1)

            def forward(self, x: Any) -> Any:
                output, _ = self.rnn(x.unsqueeze(1))
                return self.head(output[:, -1, :])

        return _Encoder()

    raise ValueError(
        "This deep-learning model bundle cannot be restored with the current "
        "architecture registry. Retrain it with the Train node."
    )


def _spec_for(kind: str, n_features: int, **params: Any) -> dict[str, Any]:
    return {"arch": kind, "n_features": int(n_features), **params}


class TorchTabularRegressor:
    """Sklearn-shaped deep regressor wrapper: predict(matrix), joblib-picklable.

    Owns its feature standardization (mean/std fitted at build time) so deep
    models train correctly without an external scaler; the buffers travel with
    the weights through serialization.
    """

    def __init__(self, module: Any, *, mean: np.ndarray, scale: np.ndarray, model_type: str, target_scale: float, target_shift: float):
        import torch

        self.module = module
        self.module.eval()
        self._torch = torch
        self._mean = np.asarray(mean, dtype=float)
        self._scale = np.where(np.asarray(scale, dtype=float) > 0, scale, 1.0)
        self.model_type = model_type
        self._target_scale = float(target_scale)
        self._target_shift = float(target_shift)

    def _normalized(self, matrix: np.ndarray) -> Any:
        base = (np.asarray(matrix, dtype=float) - self._mean) / self._scale
        return self._torch.as_tensor(base, dtype=self._torch.float32)

    def predict(self, matrix: np.ndarray) -> np.ndarray:
        with self._torch.no_grad():
            scores = self.module(self._normalized(matrix)).squeeze(-1).cpu().numpy()
        scores = np.asarray(scores, dtype=float).ravel()
        return scores * self._target_scale + self._target_shift

    # -- serialization ------------------------------------------------------
    def __getstate__(self) -> dict[str, Any]:
        import torch

        buffer = io.BytesIO()
        torch.save({
            "state_dict": self.module.state_dict(),
            "spec": self._bundle_spec(),
        }, buffer)
        return {"payload": base64.b64encode(buffer.getvalue()).decode("ascii")}

    def __setstate__(self, state: dict[str, Any]) -> None:
        import torch

        self._torch = torch
        raw = base64.b64decode(str(state["payload"]).encode("ascii"))
        blob = torch.load(io.BytesIO(raw), map_location="cpu", weights_only=False)
        spec = dict(blob["spec"])
        mean = np.asarray(spec.pop("mean"), dtype=float)
        scale_raw = np.asarray(spec.pop("scale"), dtype=float)
        scale = np.where(scale_raw > 0, scale_raw, 1.0)
        self.model_type = str(spec.pop("model_type"))
        self._target_scale = float(spec.pop("target_scale"))
        self._target_shift = float(spec.pop("target_shift"))
        self._mean = mean
        self._scale = scale
        self._arch_spec = dict(spec)  # kernel/padding rides with the weights
        self.module = build_module(spec)
        self.module.load_state_dict(blob["state_dict"])
        self.module.eval()

    def _bundle_spec(self) -> dict[str, Any]:
        """Serialization spec; fresh builds record it in self._arch_spec."""
        return {**self._arch_spec, "mean": self._mean.tolist(), "scale": self._scale.tolist(), "model_type": self.model_type, "target_scale": self._target_scale, "target_shift": self._target_shift}


def _seed_everything(seed: int) -> None:
    import random

    import torch

    random.seed(int(seed))
    np.random.seed(int(seed))
    torch.manual_seed(int(seed))
    # Keep booster->torch in-process sequences deadlock-free: torch brings
    # its own OpenMP runtime alongside the booster-bundled ones (see
    # backend/thread_guard.py). Single-thread CPU training is plenty at
    # log-data sizes and matches the server/test entrypoints.
    try:
        torch.set_num_threads(1)
    except RuntimeError:
        pass
    try:
        torch.set_num_interop_threads(1)
    except RuntimeError:
        pass
    torch.use_deterministic_algorithms(True, warn_only=True)


def _train_loop(module: Any, x_norm: Any, y_norm: Any, torch: Any) -> None:
    """Deterministic CPU training with an internal validation split and
    early stopping on validation loss."""
    n = x_norm.shape[0]
    n_train = max(1, int(round(n * (1.0 - VALIDATION_FRACTION)))) if n >= 10 else n
    generator = torch.Generator().manual_seed(0)
    permutation = torch.randperm(n, generator=generator)
    train_idx, valid_idx = permutation[:n_train], permutation[n_train:]
    optimizer = torch.optim.Adam(module.parameters(), lr=LEARNING_RATE)
    loss_fn = torch.nn.functional.mse_loss
    best_valid = float("inf")
    best_state: dict[str, Any] = {key: value.detach().clone() for key, value in module.state_dict().items()}
    stale = 0
    for _epoch in range(EPOCHS):
        module.train()
        shuffled = train_idx[torch.randperm(len(train_idx), generator=generator)]
        for start in range(0, len(shuffled), BATCH_SIZE):
            batch = shuffled[start:start + BATCH_SIZE]
            optimizer.zero_grad()
            batch_loss = loss_fn(module(x_norm[batch]).squeeze(-1), y_norm[batch])
            batch_loss.backward()
            optimizer.step()
        if len(valid_idx):
            module.eval()
            with torch.no_grad():
                valid_loss = float(loss_fn(module(x_norm[valid_idx]).squeeze(-1), y_norm[valid_idx]))
            if valid_loss < best_valid - 1e-6:
                best_valid = valid_loss
                best_state = {key: value.detach().clone() for key, value in module.state_dict().items()}
                stale = 0
            else:
                stale += 1
                if stale >= PATIENCE:
                    break
    module.load_state_dict(best_state)
    module.eval()


def _finish(spec: dict[str, Any], matrix: np.ndarray, target: np.ndarray, model_type: str) -> TorchTabularRegressor:
    """Build the module, fit normalization + target scaling, train, wrap."""
    import torch

    matrix = np.nan_to_num(np.asarray(matrix, dtype=float), nan=0.0)
    mean = matrix.mean(axis=0) if matrix.size else np.zeros(matrix.shape[1])
    scale = matrix.std(axis=0) if matrix.size else np.zeros(matrix.shape[1])
    safe_scale = np.where(scale > 0, scale, 1.0)
    x_norm = torch.as_tensor((matrix - mean) / safe_scale, dtype=torch.float32)
    y = np.nan_to_num(np.asarray(target, dtype=float).ravel(), nan=0.0)
    target_shift = float(y.mean())
    target_scale = float(y.std()) or 1.0
    y_norm = torch.as_tensor((y - target_shift) / target_scale, dtype=torch.float32)
    module = build_module(spec)
    _train_loop(module, x_norm, y_norm, torch)

    wrapper = TorchTabularRegressor(
        module,
        mean=mean,
        scale=scale,
        model_type=model_type,
        target_scale=target_scale,
        target_shift=target_shift,
    )
    wrapper._arch_spec = dict(spec)
    return wrapper


def fit_cnn1d(
    matrix: np.ndarray,
    target: np.ndarray,
    random_state: int,
    kernel_size: int = DEFAULT_CNN_KERNEL,
    filters: int = DEFAULT_CNN_FILTERS,
) -> TorchTabularRegressor:
    """1D convolutional regressor: features → single channel → stacked Conv1d
    → global average pool → linear head. Pure function wrapper."""
    require_torch()
    _seed_everything(random_state)
    matrix = np.asarray(matrix, dtype=float)
    spec = _spec_for("cnn1d", matrix.shape[1], kernel=int(kernel_size), filters=int(filters))
    return _finish(spec, matrix, target, model_type="cnn1d")


def fit_sequence(
    matrix: np.ndarray,
    target: np.ndarray,
    random_state: int,
    cell_type: str = "lstm",
    hidden_units: int = DEFAULT_HIDDEN_UNITS,
    layers: int = DEFAULT_LAYERS,
    dropout: float = DEFAULT_DROPOUT,
) -> TorchTabularRegressor:
    """LSTM/GRU regressor: each feature row encoded as a length-1 sequence
    through a stacked recurrent cell + linear head. Pure function wrapper."""
    require_torch()
    _seed_everything(random_state)
    matrix = np.asarray(matrix, dtype=float)
    chosen = str(cell_type or "lstm").strip().lower()
    if chosen not in ("lstm", "gru"):
        raise ValueError("cell_type must be 'lstm' or 'gru'.")
    if int(layers) < 1 or int(hidden_units) < 1:
        raise ValueError("Sequence units and layers must be positive whole numbers.")
    if not 0.0 <= float(dropout) < 1.0:
        raise ValueError("Dropout must be between 0 (inclusive) and 1 (exclusive).")
    spec = _spec_for(
        f"sequence_{chosen}", matrix.shape[1],
        units=int(hidden_units), layers=int(layers), dropout=float(dropout),
    )
    return _finish(spec, matrix, target, model_type=f"sequence_{chosen}")


# torch is referenced only inside functions so the module imports cleanly
# without torch present (capability-gated at fit time).
