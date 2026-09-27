/**
 * Start an agent turn on the user's behalf, from outside the agent panel.
 *
 * The panel owns its own SSE subscription, so this does not stream anything
 * itself. It starts the thread, records it in the app store, and opens the
 * panel; on mount the panel rehydrates from `agentThreadId`
 * (`useAgentPanelEvents`) and subscribes from that point. That is why this
 * helper must set the thread id *before* the panel opens.
 *
 * Used by the Inventory tab to hand a declared intent to the agent.
 */
import { buildAtomicUiStateSnapshot } from './context/buildAtomicUiStateSnapshot'
import { listProfiles, startChat } from './api'
import { useAppStore } from '../../shared/stores/appStore'

export interface SendAgentMessageResult {
  ok: boolean
  threadId?: string
  error?: string
}

/** Resolve the profile the agent panel would use: the default, else the first. */
async function defaultProfile() {
  const profiles = await listProfiles()
  return profiles.find((profile) => profile.is_default) ?? profiles[0] ?? null
}

export async function sendAgentMessage(
  message: string,
  options: { threadId?: string | null } = {},
): Promise<SendAgentMessageResult> {
  const trimmed = message.trim()
  if (!trimmed) return { ok: false, error: 'There is nothing to send.' }

  const profile = await defaultProfile()
  if (!profile) {
    return {
      ok: false,
      error: 'No model provider is configured. Open Settings → Model Providers first.',
    }
  }
  if (profile.provider_kind !== 'ollama' && !profile.has_secret) {
    return {
      ok: false,
      error: `No API key is saved for ${profile.name}. Open Settings → Model Providers to add one.`,
    }
  }

  const store = useAppStore.getState()
  const threadId = options.threadId ?? store.agentThreadId ?? undefined
  const { thread_id } = await startChat(
    profile.id,
    trimmed,
    threadId ?? undefined,
    buildAtomicUiStateSnapshot(),
  )

  // Order matters: record the thread first, then open the panel, so the panel
  // mounts already knowing which thread to hydrate.
  store.setAgentThread(thread_id, '')
  store.setAgentPanelOpen(true)
  return { ok: true, threadId: thread_id }
}
