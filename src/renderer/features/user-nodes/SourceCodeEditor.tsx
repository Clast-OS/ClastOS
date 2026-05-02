import { useEffect, useRef } from 'react'
import type * as Monaco from 'monaco-editor'

export interface SourceCodeEditorProps {
  label: string
  language: 'python' | 'markdown'
  value: string
  onChange: (value: string) => void
  tabSize: number
  className?: string
}

export function SourceCodeEditor({ label, language, value, onChange, tabSize, className }: SourceCodeEditorProps) {
  const hostRef = useRef<HTMLDivElement | null>(null)
  const editorRef = useRef<Monaco.editor.IStandaloneCodeEditor | null>(null)
  const valueRef = useRef(value)
  const onChangeRef = useRef(onChange)
  useEffect(() => { onChangeRef.current = onChange }, [onChange])
  useEffect(() => {
    let dispose: (() => void) | null = null
    let cancelled = false
    const mountEditor = async () => {
      const host = hostRef.current
      if (!host) return
      const { monaco, setupSourceEditorTheme } = await import('./sourceEditorSetup')
      if (cancelled) return
      setupSourceEditorTheme()
      const editor = monaco.editor.create(host, {
        value: valueRef.current,
        language,
        theme: 'clastos-dark',
        fontFamily: "'JetBrains Mono', monospace",
        fontSize: 12,
        lineHeight: 20,
        tabSize,
        insertSpaces: true,
        automaticLayout: true,
        bracketPairColorization: { enabled: true },
        lineNumbers: 'on',
        minimap: { enabled: false },
        renderLineHighlight: 'line',
        scrollBeyondLastLine: false,
        wordWrap: language === 'markdown' ? 'on' : 'off',
      })
      const subscription = editor.onDidChangeModelContent(() => {
        const next = editor.getValue()
        valueRef.current = next
        onChangeRef.current(next)
      })
      editorRef.current = editor
      dispose = () => { subscription.dispose(); editor.dispose(); editorRef.current = null }
    }
    void mountEditor()
    return () => { cancelled = true; dispose?.() }
  }, [language, tabSize])
  useEffect(() => {
    const editor = editorRef.current
    if (value === valueRef.current) return
    valueRef.current = value
    editor?.setValue(value)
  }, [value])
  return (
    <div
      aria-label={label}
      ref={hostRef}
      className={`${className ?? 'h-64'} overflow-hidden rounded-[6px] border border-[#30363D] focus-within:border-[#8B5CF6]`}
    />
  )
}
