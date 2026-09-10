import numpy as np

from petrophysics.equations import get_equation


def test_depth_shift_equation_registry_and_compute():
    module = get_equation("depth_shift_constant")
    assert module is not None
    result = module.compute(np.array([1000.0, 1001.5]), 2.5)
    assert result["shift"] == 2.5
    assert result["shifted_depth"].tolist() == [1002.5, 1004.0]
