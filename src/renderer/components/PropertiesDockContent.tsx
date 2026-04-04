import { usePropertiesStore } from '../stores/propertiesStore'
import { PropertiesRouter } from '../properties/PropertiesRouter'

export default function PropertiesDockContent() {
  const context = usePropertiesStore(s => s.context)
  return <PropertiesRouter context={context} />
}
