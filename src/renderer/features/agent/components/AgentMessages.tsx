import { useEffect, useRef, useState } from 'react'
import { approvalDetails, approvalSummary } from '../approvalDisplay'
import type { AgentApproval, AgentEvent, UiMessage } from '../types'
import { buildToolEventRows, type ToolEventRow } from './toolEventSummary'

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

function ToolEventRowItem({ row }: { row: ToolEventRow }) {
  const [expanded, setExpanded] = useState(false)

  return (
    <div>
      <button
        onClick={() => row.hasDetail && setExpanded((p) => !p)}
        className={`flex w-full items-center gap-2 text-left text-xs ${row.hasDetail ? 'cursor-pointer hover:opacity-80' : 'cursor-default'}`}
      >
        <span className={`h-1.5 w-1.5 shrink-0 rounded-full ${statusDot(row.status)}`} />
        <span className="text-text-secondary">{toolIcon(row.name)}</span>
        <span className={`font-mono ${statusColor(row.status)}`}>{row.name}</span>
        {row.count > 1 && (
          <span className="rounded bg-[#11161F] px-1.5 py-0.5 text-[10px] text-text-secondary">
            x{row.count}
          </span>
        )}
        {row.summary && <span className="ml-auto truncate text-text-disabled">{row.summary}</span>}
        {row.hasDetail && (
          <span className="ml-1 shrink-0 text-text-disabled">{expanded ? '▴' : '▾'}</span>
        )}
      </button>
      {expanded && row.hasDetail && (
        <pre className="mt-1 max-h-40 overflow-auto rounded bg-base p-2 text-[10px] text-text-secondary">
          {JSON.stringify(row.content, null, 2)}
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
  const details = approvalDetails(approval)
  return (
    <div
      className={`rounded-[6px] border p-3 ${
        isDestructive ? 'border-red-800/60 bg-elevated' : 'border-agent/60 bg-elevated'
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

      <div className="mb-2 text-xs text-text-secondary">{approvalSummary(approval)}</div>

      {Object.keys(details).length > 0 && (
        <details className="mb-3 rounded bg-base p-2 text-xs text-text-primary">
          <summary className="cursor-pointer text-text-secondary">Request details</summary>
          <pre className="mt-2 max-h-28 overflow-auto">{JSON.stringify(details, null, 2)}</pre>
        </details>
      )}
      <div className="flex gap-2">
        <button
          onClick={onApprove}
          className={`flex-1 rounded-[6px] px-3 py-1.5 text-sm font-medium text-white ${
            isDestructive
              ? 'bg-red-700 hover:bg-red-600'
              : 'bg-agent hover:bg-[#6D28D9]'
          }`}
        >
          Approve
        </button>
        <button
          onClick={onReject}
          className="flex-1 rounded-[6px] border border-borderColor px-3 py-1.5 text-sm text-text-secondary hover:bg-elevated"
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
          ? 'border-borderColor bg-[#0F1520]'
          : isError
          ? 'border-red-900/50 bg-red-950/30'
          : 'border-borderColor bg-[#11161F]'
      }`}
    >
      <div
        className={`mb-1 text-[11px] uppercase tracking-wide ${
          isError ? 'text-red-400' : isUser ? 'text-text-disabled' : 'text-agent'
        }`}
      >
        {isUser ? 'you' : isError ? 'error' : 'agent'}
      </div>
      <div className="whitespace-pre-wrap text-sm leading-relaxed text-text-primary">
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
      <div className="text-xs font-medium uppercase tracking-wide text-text-disabled">
        What the agent can do
      </div>
      <div className="space-y-2">
        {CAPABILITY_HINTS.map((hint) => (
          <div
            key={hint}
            className="rounded-[6px] border border-elevated bg-[#0F1520] px-3 py-2 text-xs text-text-secondary"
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
  const [showBackgroundTools, setShowBackgroundTools] = useState(false)
  const { rows, hiddenCount } = buildToolEventRows(toolEvents)
  const visibleRows = showBackgroundTools ? rows : rows.filter((row) => !row.hidden)

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [messages, toolEvents, pendingApproval])

  if (messages.length === 0 && toolEvents.length === 0 && !busy && !pendingApproval) {
    return <EmptyState />
  }

  return (
    <div className="flex-1 space-y-3 overflow-y-auto px-4 py-4">
      {messages.filter((message) => {
        if (message.role !== 'assistant') return true
        return (message.toolCalls?.length ?? 0) === 0
      }).map((message) => (
        message.role === 'checkpoint'
          ? <div key={message.id} className="flex items-center gap-2 px-2 py-1 text-[11px] text-amber-400/70"><span>✓</span><span>{message.content}</span></div>
          : <MessageBubble key={message.id} message={message} />
      ))}

      {(visibleRows.length > 0 || hiddenCount > 0) && (
        <div className="rounded-[6px] border border-elevated bg-[#0B0F17] p-3">
          <div className="mb-2 flex items-center justify-between gap-3">
            <div className="text-[11px] uppercase tracking-wide text-text-disabled">
              Tool Activity
            </div>
            {hiddenCount > 0 && (
              <button
                className="text-[11px] text-text-muted hover:text-text-secondary"
                onClick={() => setShowBackgroundTools((prev) => !prev)}
              >
                {showBackgroundTools ? 'Hide background steps' : `Show ${hiddenCount} background step${hiddenCount === 1 ? '' : 's'}`}
              </button>
            )}
          </div>
          <div className="space-y-1.5">
            {visibleRows.map((row, i) => (
              <ToolEventRowItem key={`${row.name}-${row.summary}-${i}`} row={row} />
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
        <div className="flex items-center gap-2 px-1 text-sm text-text-muted">
          <span className="inline-block h-2 w-2 animate-pulse rounded-full bg-agent" />
          Thinking…
        </div>
      )}

      <div ref={bottomRef} />
    </div>
  )
}
