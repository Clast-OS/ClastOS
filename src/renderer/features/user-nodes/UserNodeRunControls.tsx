import { Play, RefreshCw, Save } from 'lucide-react'

interface Props {
  disabled: boolean
  loading: boolean
  projectId?: string
  requirementCount: number
  running: boolean
  saving: boolean
  summary?: string
  onRefresh: () => void
  onRun: () => void
  onSave: () => void
}

export function UserNodeRunControls(props: Props) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      <h3 className="font-inter text-sm font-semibold text-white">Test Run</h3>
      <span className="font-jetbrains text-xs text-text-secondary">
        {props.summary ?? statusText(props.projectId, props.requirementCount, props.loading)}
      </span>
      <button type="button" onClick={props.onRefresh} title="Refresh test scope" className="ml-auto rounded-[6px] border border-borderColor p-2 text-text-secondary hover:bg-elevated">
        <RefreshCw className="h-4 w-4" />
      </button>
      <button type="button" disabled={props.disabled} onClick={props.onRun} className="flex items-center gap-2 rounded-[6px] border border-borderColor px-3 py-2 text-sm text-text-primary hover:bg-elevated disabled:opacity-50">
        <Play className="h-4 w-4" />{props.running ? 'Running' : 'Preview'}
      </button>
      <button type="button" disabled={props.disabled} onClick={props.onSave} className="flex items-center gap-2 rounded-[6px] bg-agent px-3 py-2 text-sm text-white disabled:opacity-50">
        <Save className="h-4 w-4" />{props.saving ? 'Saving' : 'Run & Save'}
      </button>
    </div>
  )
}

function statusText(projectId: string | undefined, count: number, loading: boolean) {
  if (loading) return 'Finding matching scope...'
  if (!projectId) return 'Open a project to test.'
  return count ? 'No matching scope.' : 'Add a curve requirement to test.'
}
