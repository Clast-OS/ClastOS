import { fetchBackendJson } from '../../lib/backendJson'
import type { ChatStartResponse } from './types'

export interface SlashCommand {
  trigger: string
  type: string
  desc: string
}

export const listSlashCommands = async () => {
  const data = await fetchBackendJson<{ commands: SlashCommand[] }>('/agent/commands')
  return data.commands
}

export const dispatchSlashCommand = async (
  profileId: string,
  message: string,
  threadId?: string,
) => fetchBackendJson<ChatStartResponse>('/agent/commands/dispatch', {
  method: 'POST',
  body: JSON.stringify({ profile_id: profileId, message, thread_id: threadId ?? null }),
})

export const filterSlashCommands = (commands: SlashCommand[], query: string) => {
  const needle = query.trim().toLowerCase()
  if (!needle.startsWith('/')) return []
  return commands.filter((command) => {
    const text = `${command.trigger} ${command.type} ${command.desc}`.toLowerCase()
    return text.includes(needle.slice(1)) || command.trigger.toLowerCase().startsWith(needle)
  }).slice(0, 8)
}
