export const getSelectedDepthRange = (
  selectedDepths: string[],
  linked: { depthFrom: number | null; depthTo: number | null } | null,
) => {
  const depths = selectedDepths
    .map((item) => {
      const parts = item.split('|')
      return Number(parts[parts.length - 1])
    })
    .filter((item) => Number.isFinite(item))
  if (depths.length > 0) return {
    top: Math.min(...depths),
    base: Math.max(...depths),
    source: 'linked_depths',
  }
  if (linked && linked.depthFrom !== null && linked.depthTo !== null) return {
    top: linked.depthFrom,
    base: linked.depthTo,
    source: 'canvas_selection',
  }
  return { top: null, base: null, source: null }
}
