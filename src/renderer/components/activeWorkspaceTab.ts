import type { IJsonModel } from 'flexlayout-react'

interface LayoutNode {
  id?: string
  type?: string
  active?: boolean
  config?: unknown
  selected?: number
  component?: string
  children?: LayoutNode[]
}

export function getActiveWorkspaceTab(layout?: IJsonModel | null) {
  const tabsets: LayoutNode[] = []
  collectTabsets(layout?.layout as LayoutNode | undefined, tabsets)
  const tabset = tabsets.find((item) => item.active) ?? tabsets[0]
  if (!tabset?.children?.length) return null
  const index = typeof tabset.selected === 'number' ? tabset.selected : 0
  const tab = tabset.children[index]
  if (!tab || typeof tab.id !== 'string' || typeof tab.component !== 'string') return null
  return {
    documentId: tab.id,
    component: tab.component,
    ...(tab.config === undefined ? {} : { config: tab.config }),
  }
}

function collectTabsets(node: LayoutNode | undefined, tabsets: LayoutNode[]) {
  if (!node) return
  if (node.type === 'tabset') tabsets.push(node)
  node.children?.forEach((child) => collectTabsets(child, tabsets))
}
