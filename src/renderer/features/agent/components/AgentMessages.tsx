import { useEffect, useRef, useState } from 'react'
import type { AgentApproval, AgentEvent, UiMessage } from '../types'

interface Props {
  messages: UiMessage[]
  toolEvents: AgentEvent[]
  pendingApproval: AgentApproval | null
  busy: boolean
  onApprove: () => void
  onReject: () => void
}

// ── Tool row ──────────────────────────────────────────────────────────────────

const TOOL_ICONS: Record<string, string> = {
  list_wells: '⛏',
  list_datasets: '📂',
  list_curves: '📈',
  list_measurements: '📐',
  read_curve_data: '📊',
  get_well_depth_range: '↕',
  get_crossplot_data: '⬡',
  get_project_inventory: '🗃',
  scope_oracle: '🔭',
  preview_workflow: '▶',
  commit_workflow: '✔',
  get_workflow_manifest: '📋',
  get_workflow_run: '🔄',
  list_canvases: '🖼',
  get_canvas: '🖼',
  create_canvas: '🖼',
  update_canvas: '🖼',
  delete_canvas: '🗑',
  list_zone_datasets: '▦',
  edit_zones: '✏',
  undo_zone_edit: '↩',
  list_vault_files: '🔒',
  analyze_las: '📄',
  commit_import: '📥',
  rename_well: '✎',
  rename_dataset: '✎',
  rename_curve: '✎',
  update_curve_measurement: '🏷',
  delete_well: '🗑',
  delete_dataset: '🗑',
  delete_curve: '🗑',
  switch_view: '🖥',
  navigate_to_well: '📍',
  open_settings: '⚙',
  open_import_wizard: '📥',
  sync_pwls: '🔄',
}

function toolIcon(name: string) {
  return TOOL_ICONS[name] ?? '⚙'
}

function statusColor(status: string | undefined) {
  if (status === 'error') return 'text-red-400'
  if (status === 'rejected') return 'text-amber-400'
  return 'text-emerald-400'
}

function statusDot(status: string | undefined) {
  if (status === 'error') return 'bg-red-500'
  if (status === 'rejected') return 'bg-amber-400'
  return 'bg-emerald-400'
}

function tryParseContent(raw: unknown): Record<string, unknown> {
  if (!raw) return {}
  try {
    const parsed = typeof raw === 'string' ? JSON.parse(raw) : raw
    return typeof parsed === 'object' && parsed !== null ? (parsed as Record<string, unknown>) : {}
  } catch {
    return {}
  }
}

function ToolEventRow({ event }: { event: AgentEvent }) {
  const [expanded, setExpanded] = useState(false)
  const name = String(event.payload.name ?? '')
  const status = event.payload.status as string | undefined
  const content = tryParseContent(event.payload.content)
  const hasDetail = Object.keys(content).length > 0

  // Surface a quick summary line from the result
  let summary = ''
  if (content.error) summary = `Error: ${String(content.error)}`
  else if (content.status === 'rejected') summary = 'Rejected by user'
  else if (content.status === 'dispatched') summary = `UI: ${String(content.action ?? '')}`
  else if (typeof content.wells === 'object' && Array.isArray(content.wells))
    summary = `${content.wells.length} well(s)`
  else if (typeof content.curves === 'object' && Array.isArray(content.curves))
    summary = `${content.curves.length} curve(s)`
  else if (typeof content.datasets === 'object' && Array.isArray(content.datasets))
    summary = `${content.datasets.length} dataset(s)`
  else if (content.status === 'success') summary = 'Success'
  else if (content.status === 'done') summary = 'Done'
  else if (content.found === false) summary = 'Not found'

  return (
    <div>
      <button
        onClick={() => hasDetail && setExpanded((p) => !p)}
        className={`flex w-full items-center gap-2 text-left text-xs ${hasDetail ? 'cursor-pointer hover:opacity-80' : 'cursor-default'}`}
      >
        <span className={`h-1.5 w-1.5 shrink-0 rounded-full ${statusDot(status)}`} />
        <span className="text-[#94A3B8]">{toolIcon(name)}</span>
        <span className={`font-mono ${statusColor(status)}`}>{name}</span>
        {summary && <span className="ml-auto truncate text-[#4B5563]">{summary}</span>}
        {hasDetail && (
          <span className="ml-1 shrink-0 text-[#4B5563]">{expanded ? '▴' : '▾'}</span>
        )}
      </button>
      {expanded && hasDetail && (
        <pre className="mt-1 max-h-40 overflow-auto rounded bg-[#0A0E17] p-2 text-[10px] text-[#94A3B8]">
          {JSON.stringify(content, null, 2)}
        </pre>
      )}
    </div>
  )
}

// ── Approval card ─────────────────────────────────────────────────────────────

function ApprovalCard({
  approval,
  onApprove,
  onReject,
}: {
  approval: AgentApproval
  onApprove: () => void
  onReject: () => void
}) {
  const isDestructive = approval.kind === 'destructive'
  return (
    <div
      className={`rounded-[6px] border p-3 ${
        isDestructive ? 'border-red-800/60 bg-[#1A0A0A]' : 'border-[#7C3AED]/60 bg-[#1A1130]'
      }`}
    >
      <div
        className={`mb-1 text-[11px] uppercase tracking-wide ${
          isDestructive ? 'text-red-400' : 'text-[#A78BFA]'
        }`}
      >
        {isDestructive ? '⚠ Destructive — Approval Required' : '✎ Write — Approval Required'}
      </div>
      <div className="mb-0.5 font-mono text-sm font-medium text-white">{approval.name}</div>

      {/* Human-readable preview if backend provided one */}
      {approval.preview && (
        <div className="mb-2 text-xs text-[#94A3B8]">{approval.preview}</div>
      )}

      <pre className="mb-3 max-h-36 overflow-auto rounded bg-[#0D1117] p-2 text-xs text-[#CBD5E1]">
        {JSON.stringify(approval.arguments, null, 2)}
      </pre>
      <div className="flex gap-2">
        <button
          onClick={onApprove}
          className={`flex-1 rounded-[6px] px-3 py-1.5 text-sm font-medium text-white ${
            isDestructive
              ? 'bg-red-700 hover:bg-red-600'
              : 'bg-[#7C3AED] hover:bg-[#6D28D9]'
          }`}
        >
          Approve
        </button>
        <button
          onClick={onReject}
          className="flex-1 rounded-[6px] border border-[#30363D] px-3 py-1.5 text-sm text-[#94A3B8] hover:bg-[#1E2530]"
        >
          Reject
        </button>
      </div>
    </div>
  )
}

// ── Message bubble ────────────────────────────────────────────────────────────

function MessageBubble({ message }: { message: UiMessage }) {
  const isUser = message.role === 'user'
  const isError = message.role === 'error'

  return (
    <div
      className={`rounded-[6px] border p-3 ${
        isUser
          ? 'border-[#30363D] bg-[#0F1520]'
          : isError
          ? 'border-red-900/50 bg-red-950/30'
          : 'border-[#30363D] bg-[#11161F]'
      }`}
    >
      <div
        className={`mb-1 text-[11px] uppercase tracking-wide ${
          isError ? 'text-red-400' : isUser ? 'text-[#4B5563]' : 'text-[#7C3AED]'
        }`}
      >
        {isUser ? 'you' : isError ? 'error' : 'agent'}
      </div>
      <div className="whitespace-pre-wrap text-sm leading-relaxed text-[#F0F4F8]">
        {message.content || '\u00a0'}
      </div>
    </div>
  )
}

// ── Empty state ───────────────────────────────────────────────────────────────

const CAPABILITY_HINTS = [
  'List wells and datasets in the active project',
  'Preview or commit a petrophysics workflow',
  'Analyze a LAS file and commit an import',
  'Rename wells, datasets, or curves',
  'Create or edit zone interpretation datasets',
  'Generate a crossplot and explain outliers',
  'Switch to the Well Canvas view for a specific well',
]

function EmptyState() {
  return (
    <div className="flex flex-1 flex-col gap-4 overflow-y-auto px-4 py-6">
      <div className="text-xs font-medium uppercase tracking-wide text-[#4B5563]">
        What the agent can do
      </div>
      <div className="space-y-2">
        {CAPABILITY_HINTS.map((hint) => (
          <div
            key={hint}
            className="rounded-[6px] border border-[#1E2530] bg-[#0F1520] px-3 py-2 text-xs text-[#94A3B8]"
          >
            {hint}
          </div>
        ))}
      </div>
    </div>
  )
}

// ── Main export ───────────────────────────────────────────────────────────────

export function AgentMessages({
  messages,
  toolEvents,
  pendingApproval,
  busy,
  onApprove,
  onReject,
}: Props) {
  const bottomRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [messages, toolEvents, pendingApproval])

  if (messages.length === 0 && toolEvents.length === 0 && !busy && !pendingApproval) {
    return <EmptyState />
  }

  return (
    <div className="flex-1 space-y-3 overflow-y-auto px-4 py-4">
      {messages.map((message) => (
        <MessageBubble key={message.id} message={message} />
      ))}

      {toolEvents.length > 0 && (
        <div className="rounded-[6px] border border-[#1E2530] bg-[#0B0F17] p-3">
          <div className="mb-2 text-[11px] uppercase tracking-wide text-[#4B5563]">
            Tool Activity
          </div>
          <div className="space-y-1.5">
            {toolEvents.map((event, i) => (
              <ToolEventRow key={i} event={event} />
            ))}
          </div>
        </div>
      )}

      {pendingApproval && (
        <ApprovalCard
          approval={pendingApproval}
          onApprove={onApprove}
          onReject={onReject}
        />
      )}

      {busy && !pendingApproval && (
        <div className="flex items-center gap-2 px-1 text-sm text-[#64748B]">
          <span className="inline-block h-2 w-2 animate-pulse rounded-full bg-[#7C3AED]" />
          Thinking…
        </div>
      )}

      <div ref={bottomRef} />
    </div>
  )
}
