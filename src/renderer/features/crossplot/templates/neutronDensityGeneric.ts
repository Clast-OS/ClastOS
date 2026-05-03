export const template = {
  id: 'neutron_density_generic',
  name: 'Generic Neutron-Density',
  xQuantityType: 'neutron_porosity',
  yQuantityType: 'bulk_density',
  referenceLines: [
    { name: 'Sandstone', color: 'var(--color-warning)', points: [{ x: -0.02, y: 2.65 }, { x: 0.38, y: 1.99 }] },
    { name: 'Limestone', color: 'var(--color-text-secondary)', points: [{ x: -0.08, y: 2.71 }, { x: 0.42, y: 1.96 }] },
    { name: 'Dolomite', color: 'var(--color-info)', points: [{ x: 0.02, y: 2.87 }, { x: 0.42, y: 2.32 }] },
  ],
} as const;
