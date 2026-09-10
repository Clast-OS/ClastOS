"""Curve health threshold seed."""

CURVE_HEALTH_SEED = [
    ("gamma_ray", 70.0, 25, 0.0, 500.0), ("bulk_density", 70.0, 25, 1.0, 3.2),
    ("neutron_porosity", 70.0, 25, -0.15, 0.60), ("sonic_dt", 70.0, 25, 20.0, 300.0),
    ("resistivity_deep", 60.0, 20, 0.01, 50000.0), ("resistivity_medium", 60.0, 20, 0.01, 50000.0),
    ("resistivity_shallow", 60.0, 20, 0.01, 50000.0), ("caliper", 70.0, 20, 2.0, 30.0),
    ("temperature", 50.0, 10, -10.0, 250.0), ("porosity", 50.0, 5, 0.0, 0.40),
    ("effective_porosity", 50.0, 5, 0.0, 0.40), ("water_saturation", 50.0, 5, 0.0, 1.0),
    ("klinkenberg_permeability", 50.0, 5, 0.0, 100000.0), ("air_permeability", 50.0, 5, 0.0, 100000.0),
]
