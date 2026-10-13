import type { VshaleRowOverride } from './vshaleConfig'
import { useRowOverrideHistory } from './useRowOverrideHistory'

export function useVshaleOverrideHistory(
  current: Record<string, VshaleRowOverride> | undefined,
  onApply: (next: Record<string, VshaleRowOverride>) => void,
  historyKey: string,
) {
  return useRowOverrideHistory(current, onApply, historyKey)
}
