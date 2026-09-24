import { useEffect, useState } from 'react'
import { Mic2 } from 'lucide-react'

type WhisperLanguage = 'auto' | 'en' | 'es'

interface WhisperConfig {
  executable: string
  modelPath: string
  language: WhisperLanguage
}

export function WhisperSettingsSection() {
  const [whisper, setWhisper] = useState<WhisperConfig>({ executable: 'whisper-cli', modelPath: '', language: 'auto' })

  useEffect(() => {
    const request = window.electronAPI?.whisperGetConfig?.()
    if (request) void request.then((config) => setWhisper(config)).catch(() => undefined)
  }, [])

  const browseModel = async () => {
    const path = await window.electronAPI?.openFile?.({ title: 'Choose whisper.cpp model', extensions: ['bin', 'gguf'] })
    if (!path) return
    const next = { ...whisper, modelPath: path }
    setWhisper(next)
    const saved = await window.electronAPI?.whisperSetConfig?.(next)
    if (saved) setWhisper(saved)
  }

  const saveWhisper = async () => {
    const saved = await window.electronAPI?.whisperSetConfig?.(whisper)
    if (saved) setWhisper(saved)
  }

  return (
    <section className="space-y-6">
      <div className="flex items-center gap-3 border-b border-borderColor pb-3">
        <Mic2 className="w-5 h-5 text-accentColor" />
        <h2 className="text-lg font-semibold text-white font-inter">Voice Dictation</h2>
      </div>
      <div className="space-y-3 text-text-secondary">
        <label className="block text-[11px]">
          CLI executable
          <input
            value={whisper.executable}
            onChange={(event) => setWhisper((value) => ({ ...value, executable: event.target.value }))}
            onBlur={() => void saveWhisper()}
            placeholder="whisper-cli"
            className="mt-1 w-full rounded-[4px] border border-borderColor bg-base px-2 py-1 font-mono text-[11px] outline-none"
          />
        </label>
        <label className="block text-[11px]">
          Model file
          <div className="mt-1 flex gap-1">
            <input
              value={whisper.modelPath}
              onChange={(event) => setWhisper((value) => ({ ...value, modelPath: event.target.value }))}
              onBlur={() => void saveWhisper()}
              placeholder=".../models/ggml-small-q5_1.bin"
              className="min-w-0 flex-1 rounded-[4px] border border-borderColor bg-base px-2 py-1 font-mono text-[11px] outline-none"
            />
            <button type="button" onClick={() => void browseModel()} className="rounded-[4px] border border-borderColor px-2 py-1 text-[11px] hover:bg-elevated">Browse</button>
          </div>
        </label>
        <label className="block text-[11px]">
          Language
          <select
            aria-label="Dictation language"
            value={whisper.language}
            onChange={(event) => setWhisper((value) => ({ ...value, language: event.target.value as WhisperLanguage }))}
            onBlur={() => void saveWhisper()}
            className="mt-1 w-full rounded-[4px] border border-borderColor bg-base px-2 py-1 text-[11px] outline-none"
          >
            <option value="auto">Auto detect</option>
            <option value="en">English</option>
            <option value="es">Spanish</option>
          </select>
        </label>
        <p className="text-[10px] leading-4 text-text-muted">Dictation runs locally through whisper.cpp. After speech, ClastOS stops recording after 1.2 seconds of silence and transcribes the utterance.</p>
      </div>
    </section>
  )
}
