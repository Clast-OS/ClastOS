"""Quantity-unit legal conversions seed."""

QUANTITY_UNITS_SEED = [
    ("api gamma ray", "gAPI", ["gapi", "api"], {"gapi": 1.0, "api": 1.0}),
    ("mass per volume", "g/cc", ["g/cc", "g/cm3", "kg/m3", "lb/ft3"], {"g/cc": 1.0, "g/cm3": 1.0, "kg/m3": 0.001, "lb/ft3": 0.0160185}),
    ("dimensionless", "fraction", ["fraction", "v/v", "%"], {"fraction": 1.0, "v/v": 1.0, "%": 0.01}),
    ("permeability", "mD", ["md", "millidarcy", "millidarcys"], {"md": 1.0, "millidarcy": 1.0, "millidarcys": 1.0}),
    ("time per length", "us/ft", ["us/ft", "us/m"], {"us/ft": 1.0, "us/m": 0.3048}),
    ("electric potential", "mV", ["mv"], {"mv": 1.0}),
    ("length", "m", ["m", "ft", "in", "cm", "microns"], {"m": 1.0, "ft": 0.3048, "in": 0.0254, "cm": 0.01, "microns": 1e-6}),
    ("temperature", "degC", ["degc", "c", "degf", "f"], {"degc": 1.0, "c": 1.0}),
    ("pressure", "psia", ["psia", "psi"], {"psia": 1.0, "psi": 1.0}),
    ("resistivity", "ohm.m", ["ohm.m", "ohm-m", "ohmm"], {"ohm.m": 1.0, "ohm-m": 1.0, "ohmm": 1.0}),
    ("photoelectricity", "b/e", ["b/e"], {"b/e": 1.0}),
    ("volume per volume", "v/v", ["v/v", "%", "fraction"], {"v/v": 1.0, "%": 0.01, "fraction": 1.0}),
]
