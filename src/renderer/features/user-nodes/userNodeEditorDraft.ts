import type { UserNodeContractPayload } from './types'

export interface UserNodeSourcePayload {
  python_source?: string
  wiki_source?: string
}

export type UserNodeEditorDraft = UserNodeContractPayload & UserNodeSourcePayload

export const defaultPythonSource = () => (
  "def run(context, inputs, params):\n"
  + "    return {'summary': {'ok': True}}\n"
)

export const defaultWikiSource = (name = 'User Node') => `# ${name || 'User Node'}\n`
