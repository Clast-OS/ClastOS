export function nextZonationName(items: Array<{ name: string }>): string {
  const maxIndex = items.reduce((max, item) => {
    const match = /^zonation(?:_(\d+))?$/i.exec(item.name.trim())
    if (!match) return max
    const index = match[1] ? Number(match[1]) : 1
    return Number.isFinite(index) ? Math.max(max, index) : max
  }, 0)
  return `zonation_${maxIndex + 1}`
}
