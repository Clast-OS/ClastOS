import { FolderOpen, X } from 'lucide-react'
import { useAppStore } from '../../../shared/stores/appStore'

export function AgentDataDirectory() {
  const dataDirectory = useAppStore((s) => s.dataDirectory)
  const setDataDirectory = useAppStore((s) => s.setDataDirectory)

  const browse = async () => {
    const path = await window.electronAPI.openFolder()
    if (path) setDataDirectory(path)
  }

  return (
    <div className="mb-3 flex items-center gap-2 rounded-[6px] border border-borderColor px-2 py-1.5">
      <FolderOpen size={13} className="shrink-0 text-text-muted" />
      <span className="min-w-0 flex-1 truncate font-mono text-[11px] text-text-secondary" title={dataDirectory ?? 'No data folder set'}>
        {dataDirectory ?? 'Data folder: not set'}
      </span>
      {dataDirectory && (
        <button
          title="Clear data folder"
          onClick={() => setDataDirectory(null)}
          className="shrink-0 text-text-muted hover:text-text-primary"
        >
          <X size={13} />
        </button>
      )}
      <button
        onClick={() => void browse()}
        className="shrink-0 rounded-[6px] border border-borderColor px-2 py-1 text-[11px] text-text-secondary hover:bg-elevated"
      >
        Browse
      </button>
    </div>
  )
}
