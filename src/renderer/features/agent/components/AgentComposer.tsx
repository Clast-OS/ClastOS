import { useRef, useState } from 'react'

interface Props {
  disabled: boolean
  busy: boolean
  onSend: (message: string) => Promise<void>
  onCancel: () => void
}

export function AgentComposer({ disabled, busy, onSend, onCancel }: Props) {
  const [value, setValue] = useState('')
  const textareaRef = useRef<HTMLTextAreaElement>(null)

  const submit = async () => {
    const next = value.trim()
    if (!next || disabled) return
    setValue('')
    await onSend(next)
  }

  const onKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) {
      e.preventDefault()
      void submit()
    }
  }

  return (
    <div className="border-t border-[#30363D] p-4">
      <textarea
        ref={textareaRef}
        value={value}
        onChange={(e) => setValue(e.target.value)}
        onKeyDown={onKeyDown}
        disabled={busy}
        rows={3}
        className="w-full resize-none rounded-[6px] border border-[#30363D] bg-[#0F1117] p-3 text-sm text-white outline-none disabled:opacity-50"
        placeholder="Ask ClastOS Agent… (⌘↵ to send)"
      />
      <div className="mt-3 flex items-center justify-end gap-2">
        {busy && (
          <button
            onClick={onCancel}
            className="rounded-[6px] border border-[#30363D] px-3 py-2 text-sm text-[#94A3B8] hover:bg-[#1E2530]"
          >
            Cancel
          </button>
        )}
        <button
          disabled={disabled || !value.trim()}
          onClick={() => void submit()}
          className="rounded-[6px] bg-[#8B5CF6] px-3 py-2 text-sm text-white disabled:opacity-50"
        >
          Send
        </button>
      </div>
    </div>
  )
}
