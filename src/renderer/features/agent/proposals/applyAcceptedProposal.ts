import { useProjectStore } from '../../../shared/stores/projectStore'
import { useZonesTrackStore } from '../../wellCanvas/zonesTrackStore'
import { syncZoneDatasetToCanvas } from '../syncZoneDatasetToCanvas'
import type { AgentProposal } from './types'

/** After an accept: show the new zone dataset on the canvas like a
 * hand-drawn zonation, so the user sees exactly what the terminal caused. */
export async function applyAcceptedProposal(proposal: AgentProposal, datasetId: string): Promise<void> {
  const wellName = useProjectStore.getState().wells.find((well) => well.well_id === proposal.well_id)?.well_name
    ?? proposal.well_id
  await syncZoneDatasetToCanvas({
    dataset_id: datasetId,
    well_id: proposal.well_id,
    well_name: wellName,
    dataset_name: proposal.payload.dataset_name ?? undefined,
  })
  useZonesTrackStore.getState().invalidate(proposal.well_id)
  await useProjectStore.getState().refreshProjectBrowser({ invalidateCanvas: false })
}
