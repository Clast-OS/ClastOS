import { useState } from 'react'

interface Props {
  disabled: boolean
  onSend: (message: string) => Promise<void>
}

export function AgentComposer({ disabled, onSend }: Props) {
  const [value, setValue] = useState('')
  const submit = async () => {
    const next = value.trim()
    if (!next || disabled) return
    setValue('')
    await onSend(next)
  }
  return (
    <div className="border-t border-[#30363D] p-4">
      <textarea value={value} onChange={(event) => setValue(event.target.value)} className="min-h-[96px] w-full rounded-[6px] border border-[#30363D] bg-[#0F1117] p-3 text-sm text-white outline-none" placeholder="Ask ClastOS Agent…" />
      <div className="mt-3 flex justify-end">
        <button disabled={disabled} onClick={() => void submit()} className="rounded-[6px] bg-[#8B5CF6] px-3 py-2 text-sm text-white disabled:opacity-50">Send</button>
      </div>
    </div>
  )
}
