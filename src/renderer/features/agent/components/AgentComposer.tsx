import { useRef, useState } from 'react'
import { AgentDataDirectory } from './AgentDataDirectory'
import { SlashCommandMenu } from './SlashCommandMenu'
import { useSlashCommandMenu } from './useSlashCommandMenu'

interface Props {
  disabled: boolean
  busy: boolean
  onSend: (message: string) => Promise<void>
  onCancel: () => void
}

export function AgentComposer({ disabled, busy, onSend, onCancel }: Props) {
  const [value, setValue] = useState('')
  const textareaRef = useRef<HTMLTextAreaElement>(null)
  const slash = useSlashCommandMenu(value, setValue, disabled || busy)

  const submit = async () => {
    const next = value.trim()
    if (!next || disabled) return
    setValue('')
    await onSend(next)
  }

  const onKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (slash.onKeyDown(e)) return
    if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) {
      e.preventDefault()
      void submit()
    }
  }

  return (
    <div className="border-t border-borderColor p-4">
      <AgentDataDirectory />
      {slash.open && (
        <SlashCommandMenu
          commands={slash.commands}
          activeIndex={slash.activeIndex}
          onHover={slash.setActiveIndex}
          onPick={slash.choose}
        />
      )}
      <textarea
        ref={textareaRef}
        value={value}
        onChange={(e) => setValue(e.target.value)}
        onKeyDown={onKeyDown}
        disabled={busy}
        rows={3}
        className="w-full resize-none rounded-[6px] border border-borderColor bg-base p-3 text-sm text-white outline-none disabled:opacity-50"
        placeholder="Ask ClastOS Agent… (⌘↵ to send)"
      />
      <div className="mt-3 flex items-center justify-end gap-2">
        {busy && (
          <button
            onClick={onCancel}
            className="rounded-[6px] border border-borderColor px-3 py-2 text-sm text-text-secondary hover:bg-elevated"
          >
            Cancel
          </button>
        )}
        <button
          disabled={disabled || !value.trim()}
          onClick={() => void submit()}
          className="rounded-[6px] bg-agent px-3 py-2 text-sm text-white disabled:opacity-50"
        >
          Send
        </button>
      </div>
    </div>
  )
}
