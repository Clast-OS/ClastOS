import * as monaco from 'monaco-editor/esm/vs/editor/editor.api.js'
import 'monaco-editor/esm/vs/basic-languages/markdown/markdown.contribution.js'
import 'monaco-editor/esm/vs/basic-languages/python/python.contribution.js'
import EditorWorker from 'monaco-editor/esm/vs/editor/editor.worker.js?worker'

let themeReady = false
const globalScope = self as typeof self & { MonacoEnvironment?: { getWorker: () => Worker } }

if (!globalScope.MonacoEnvironment) {
  globalScope.MonacoEnvironment = { getWorker: () => new EditorWorker() }
}

export const setupSourceEditorTheme = () => {
  if (themeReady) return
  monaco.editor.defineTheme('clastos-dark', {
    base: 'vs-dark',
    inherit: true,
    rules: [
      { token: 'comment', foreground: '64748B' },
      { token: 'keyword', foreground: '93C5FD' },
      { token: 'string', foreground: 'A7F3D0' },
      { token: 'number', foreground: 'FCD34D' },
    ],
    colors: {
      'editor.background': '#0D1117',
      'editor.foreground': '#E2E8F0',
      'editor.lineHighlightBackground': '#111827',
      'editorLineNumber.foreground': '#475569',
      'editor.selectionBackground': '#334155',
    },
  })
  themeReady = true
}

export { monaco }
