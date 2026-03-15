TEMPLATE = {
    "id": "neutron_density_generic",
    "name": "Generic Neutron-Density",
    "vendor": "Generic",
    "x_quantity_type": "neutron_porosity",
    "y_quantity_type": "bulk_density",
    "x_axis": "Neutron Porosity (v/v)",
    "y_axis": "Bulk Density (g/cm3)",
    "reference_lines": [
        {
            "name": "Sandstone",
            "color": "#F59E0B",
            "points": [{"x": -0.02, "y": 2.65}, {"x": 0.38, "y": 1.99}],
        },
        {
            "name": "Limestone",
            "color": "#94A3B8",
            "points": [{"x": -0.08, "y": 2.71}, {"x": 0.42, "y": 1.96}],
        },
        {
            "name": "Dolomite",
            "color": "#06B6D4",
            "points": [{"x": 0.02, "y": 2.87}, {"x": 0.42, "y": 2.32}],
        },
    ],
    "description": "Generic sandstone, limestone, and dolomite mineral lines for neutron-density crossplot."
}
