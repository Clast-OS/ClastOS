import type { PlotComponentProps } from '../types'
import WellCanvasView from '../../views/WellCanvasView'

export default function WellCanvasPlotComponent(props: PlotComponentProps) {
  return <WellCanvasView {...props} />
}
