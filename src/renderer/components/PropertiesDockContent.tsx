import ActivePlotProperties from './ActivePlotProperties'
import { usePropertiesStore } from '../stores/propertiesStore'
import { PropertiesRouter } from '../properties/PropertiesRouter'

export default function PropertiesDockContent() {
  const context = usePropertiesStore(s => s.context)
  return context ? <PropertiesRouter context={context} /> : <ActivePlotProperties />
}
