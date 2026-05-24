export const axisDefaults = (axis: 'x' | 'y', quantityType?: string | null) => {
  const lower = quantityType || '';
  const isResistivity = lower.includes('resistivity');
  const isSonic = lower.includes('dt') || lower.includes('sonic');
  const isDensity = lower === 'bulk_density';
  const isNeutron = lower === 'neutron_porosity';
  const range = isNeutron ? { min: 0.45, max: -0.15 } : isSonic ? { min: 140, max: 40 } : { min: null, max: null };
  return { log: isResistivity, max: range.max, min: range.min, reversed: axis === 'x' ? isNeutron || isSonic : isDensity || isSonic };
};
