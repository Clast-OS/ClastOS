import { useEffect, useState } from 'react'
import { useZoneCreatorWell, useZoneCreatorActions } from './zoneCreatorStore'
import { useWellZoneDatasets, useZonesTrackStore } from '../zonesTrackStore'
import { createZoneDataset } from '../zonesApi'
import { nextZonationName } from './nextZonationName'

interface Props {
  envelopeTop: number
  envelopeBase: number
  onClose: () => void
}

export function ZoneDatasetCreateDialog({ envelopeTop, envelopeBase, onClose }: Props) {
  const wellId = useZoneCreatorWell()
  const { setDataset } = useZoneCreatorActions()
  const datasets = useWellZoneDatasets(wellId ?? '')
  const loadDatasetsForWell = useZonesTrackStore((s) => s.loadDatasetsForWell)
  const loadDataset = useZonesTrackStore((s) => s.loadDataset)

  const [name, setName] = useState('zonation_1')
  const [description, setDescription] = useState('')
  const [top, setTop] = useState(envelopeTop)
  const [base, setBase] = useState(envelopeBase)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!wellId) return
    void loadDatasetsForWell(wellId)
  }, [loadDatasetsForWell, wellId])

  useEffect(() => {
    setName(nextZonationName(datasets))
  }, [datasets])

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (!wellId || !name.trim()) { setError('Name required'); return }
    try {
      const ds = await createZoneDataset({
        well_id: wellId, name: name.trim(), kind: 'zonation',
        envelope_top_md: top, envelope_base_md: base,
        description: description.trim() || undefined,
      })
      await loadDatasetsForWell(wellId)
      await loadDataset(ds.id)
      setDataset(ds.id)
      onClose()
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to create dataset')
    }
  }

  return (
    <div className="absolute inset-0 bg-black/50 z-50 flex items-center justify-center" onClick={onClose}>
      <form
        className="bg-gray-900 border border-gray-700 rounded-lg shadow-xl p-4 w-72"
        onClick={(e) => e.stopPropagation()}
        onSubmit={handleSubmit}
      >
        <h3 className="text-sm font-semibold text-white mb-3">New Zone Dataset</h3>
        <input autoFocus placeholder="Name" value={name} onChange={(e) => setName(e.target.value)}
          className="w-full mb-2 px-2 py-1 bg-gray-800 border border-gray-600 rounded text-sm text-white outline-none focus:border-blue-500" />
        <input placeholder="Description (optional)" value={description} onChange={(e) => setDescription(e.target.value)}
          className="w-full mb-2 px-2 py-1 bg-gray-800 border border-gray-600 rounded text-sm text-white outline-none focus:border-blue-500" />
        <div className="flex gap-2 mb-3">
          <input type="number" placeholder="Top MD" value={top} onChange={(e) => setTop(Number(e.target.value))}
            className="w-full px-2 py-1 bg-gray-800 border border-gray-600 rounded text-sm text-white outline-none focus:border-blue-500" />
          <input type="number" placeholder="Base MD" value={base} onChange={(e) => setBase(Number(e.target.value))}
            className="w-full px-2 py-1 bg-gray-800 border border-gray-600 rounded text-sm text-white outline-none focus:border-blue-500" />
        </div>
        {error && <p className="text-xs text-red-400 mb-2">{error}</p>}
        <div className="flex gap-2 justify-end">
          <button type="button" onClick={onClose} className="px-3 py-1 text-xs text-slate-400 hover:text-white transition-colors">Cancel</button>
          <button type="submit" className="px-3 py-1 text-xs bg-blue-600 hover:bg-blue-500 text-white rounded transition-colors">Create</button>
        </div>
      </form>
    </div>
  )
}
