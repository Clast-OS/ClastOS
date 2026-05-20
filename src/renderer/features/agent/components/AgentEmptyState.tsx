const CAPABILITY_HINTS = [
  'List wells and datasets in the active project',
  'Preview or commit a petrophysics workflow',
  'Analyze a LAS file and commit an import',
  'Rename wells, datasets, or curves',
  'Create or edit zone interpretation datasets',
  'Generate a crossplot and explain outliers',
  'Switch to the Well Canvas view for a specific well',
]

export function AgentEmptyState() {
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
