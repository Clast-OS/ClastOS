export const axisDefaults = (axis: 'x' | 'y', quantityType?: string | null) => {
  const lower = quantityType || '', isResistivity = lower.includes('resistivity');
  const isSonic = lower.includes('dt') || lower.includes('sonic'), isDensity = lower === 'bulk_density';
  return { log: isResistivity, reversed: axis === 'x' ? isSonic : isDensity || isSonic };
};
