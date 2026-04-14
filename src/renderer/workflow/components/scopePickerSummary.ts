export function scopePickerSummary(
  items: string[],
  emptyLabel: string,
  formatter = (count: number) => `${count} selected`,
) {
  if (items.length === 0) return emptyLabel
  if (items.length === 1) return items[0]
  return formatter(items.length)
}
