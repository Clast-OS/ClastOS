import { useState } from 'react'
import { ZoneCreatorWellPicker } from './ZoneCreatorWellPicker'
import { ZoneCreatorDatasetPicker } from './ZoneCreatorDatasetPicker'
import { ZoneDatasetCreateDialog } from './ZoneDatasetCreateDialog'
import { ZoneSlotList } from './ZoneSlotList'
import { useZoneCreatorDataset } from './zoneCreatorStore'

export function ZonesTabPanel() {
  const [showCreate, setShowCreate] = useState(false)
  const datasetId = useZoneCreatorDataset()

  return (
    <div className="flex flex-col h-full bg-[#0F1117] text-white select-none relative">
      <ZoneCreatorWellPicker />
      <ZoneCreatorDatasetPicker onRequestCreate={() => setShowCreate(true)} />
      {datasetId && <ZoneSlotList datasetId={datasetId} />}
      {showCreate && (
        <ZoneDatasetCreateDialog
          envelopeTop={0}
          envelopeBase={5000}
          onClose={() => setShowCreate(false)}
        />
      )}
    </div>
  )
}
