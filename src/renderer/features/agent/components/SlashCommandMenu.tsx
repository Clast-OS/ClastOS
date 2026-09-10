import { Terminal } from 'lucide-react'
import type { SlashCommand } from '../slashCommands'

interface Props {
  commands: SlashCommand[]
  activeIndex: number
  onHover: (index: number) => void
  onPick: (command: SlashCommand) => void
}

export function SlashCommandMenu({ commands, activeIndex, onHover, onPick }: Props) {
  if (commands.length === 0) return null
  return (
    <div className="mb-2 max-h-64 overflow-auto rounded-[6px] border border-borderColor bg-elevated p-1 shadow-xl">
      {commands.map((command, index) => {
        const active = index === activeIndex
        return (
          <button
            key={`${command.type}:${command.trigger}`}
            type="button"
            onMouseEnter={() => onHover(index)}
            onMouseDown={(event) => {
              event.preventDefault()
              onPick(command)
            }}
            className={[
              'flex w-full items-center gap-2 rounded-[6px] px-2 py-2 text-left',
              active ? 'bg-agent/20 text-white' : 'text-text-secondary hover:bg-panel',
            ].join(' ')}
          >
            <Terminal size={16} className="shrink-0 text-agent" />
            <span className="min-w-0 flex-1">
              <span className="block truncate font-mono text-sm">{command.trigger}</span>
              <span className="block truncate text-xs text-text-muted">{command.desc}</span>
            </span>
            <span className="rounded-[6px] border border-borderColor px-2 py-1 text-[11px] uppercase">
              {command.type}
            </span>
          </button>
        )
      })}
    </div>
  )
}
