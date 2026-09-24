import { useCallback, useRef, useState } from 'react'
import { AgentDataDirectory } from './AgentDataDirectory'
import { LoaderCircle, Mic, Square } from 'lucide-react'
import { SlashCommandMenu } from './SlashCommandMenu'
import { useWhisperDictation } from '../audio/useWhisperDictation'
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
  const appendTranscript = useCallback((text: string) => setValue((current) => current.trim() ? `${current.trim()} ${text}` : text), [])
  const dictation = useWhisperDictation(appendTranscript)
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
        <button
          type="button"
          disabled={(disabled || dictation.transcribing) && !dictation.recording}
          onClick={() => void (dictation.recording ? dictation.stop() : dictation.start())}
          title={dictation.recording ? 'Stop dictation' : 'Dictate with local whisper.cpp'}
          className="flex items-center gap-1.5 rounded-[6px] border border-borderColor px-3 py-2 text-sm text-text-secondary hover:bg-elevated disabled:opacity-50"
        >
          {dictation.recording ? <Square size={14} /> : dictation.transcribing ? <LoaderCircle size={14} className="animate-spin" /> : <Mic size={14} />}
          {dictation.recording ? 'Stop' : dictation.transcribing ? 'Transcribing…' : 'Dictate'}
        </button>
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
      {dictation.error && <p className="mt-2 text-[10px] text-[#FCA5A5]">{dictation.error}</p>}
    </div>
  )
}
