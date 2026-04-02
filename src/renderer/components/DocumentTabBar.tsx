// src/renderer/components/DocumentTabBar.tsx
import { X } from 'lucide-react'
import type { OpenDocument } from '../stores/workspaceStore.types'

interface Props {
  paneId: string
  documents: OpenDocument[]
  activeDocumentId: string | null
  onActivate: (id: string) => void
  onClose: (id: string) => void
}

export default function DocumentTabBar({ documents, activeDocumentId, onActivate, onClose }: Props) {
  return (
    <div className="h-9 bg-[#1A1D27] flex items-center border-b border-slate-800 select-none shrink-0 overflow-x-auto">
      {documents.map((doc) => (
        <div
          key={doc.id}
          onClick={() => onActivate(doc.id)}
          className={`group flex items-center h-full px-4 border-r border-slate-800 text-xs font-medium
            min-w-[120px] max-w-[200px] cursor-pointer transition-colors shrink-0
            ${doc.id === activeDocumentId
              ? 'bg-[#0F1117] text-slate-200'
              : 'text-slate-500 hover:text-slate-300 hover:bg-[#1A1D27]/80'
            }`}
        >
          <span className="truncate flex-1">{doc.title}</span>
          <button
            onClick={(e) => { e.stopPropagation(); onClose(doc.id) }}
            className="ml-2 opacity-0 group-hover:opacity-60 hover:!opacity-100 transition-opacity shrink-0"
            aria-label={`Close ${doc.title}`}
          >
            <X className="w-3 h-3" />
          </button>
        </div>
      ))}
    </div>
  )
}
