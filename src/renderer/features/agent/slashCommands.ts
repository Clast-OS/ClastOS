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

export const hasSlashCommand = (text: string) => slashQuery(text) !== null

export const insertSlashCommand = (text: string, trigger: string) => {
  const match = /(^|\s)(\/[A-Za-z0-9_.:-]*)$/.exec(text)
  if (!match) return `${text}${text.endsWith(' ') || text.length === 0 ? '' : ' '}${trigger} `
  return `${text.slice(0, match.index)}${match[1]}${trigger} `
}

export const filterSlashCommands = (commands: SlashCommand[], query: string) => {
  const needle = slashQuery(query)?.toLowerCase()
  if (!needle) return []
  return commands.filter((command) => {
    const text = `${command.trigger} ${command.type} ${command.desc}`.toLowerCase()
    return text.includes(needle.slice(1)) || command.trigger.toLowerCase().startsWith(needle)
  }).slice(0, 8)
}

const slashQuery = (text: string) => {
  const match = /(?:^|\s)(\/[A-Za-z0-9_.:-]*)$/.exec(text)
  return match?.[1] ?? null
}
