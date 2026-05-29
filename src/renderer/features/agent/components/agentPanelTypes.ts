export type PanelView = 'chat' | 'threads'

export function msgId() {
  return Math.random().toString(36).slice(2)
}
