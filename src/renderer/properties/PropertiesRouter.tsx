import type { PropertiesContext } from './types'
import CanvasPropertiesPanel from './panels/CanvasPropertiesPanel'
import PlaceholderProperties from './panels/PlaceholderProperties'

export function PropertiesRouter({ context }: { context: PropertiesContext }) {
  if (!context) {
    return (
      <div className="flex items-center justify-center h-full text-slate-600 text-xs px-4 text-center">
        Select any item to see its properties.
      </div>
    )
  }

  switch (context.type) {
    case 'curve':
    case 'shading':
    case 'track':
      return <CanvasPropertiesPanel context={context} />
    default:
      return <PlaceholderProperties context={context} />
  }
}
