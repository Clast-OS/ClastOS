import type { PropertiesContext } from '../types'

export default function PlaceholderProperties({ context }: { context: PropertiesContext }) {
  return (
    <div className="p-4 space-y-3">
      <div className="text-xs text-slate-500 uppercase tracking-widest">
        {context?.type?.replace(/_/g, ' ')}
      </div>
      <div className="text-xs text-slate-600 border border-dashed border-slate-700 rounded p-3 text-center">
        Properties panel coming soon
      </div>
      <pre className="text-xs text-slate-700 overflow-auto max-h-40">
        {JSON.stringify(context, null, 2)}
      </pre>
    </div>
  )
}
