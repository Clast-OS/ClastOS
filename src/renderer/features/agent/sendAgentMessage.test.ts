// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { sendAgentMessage } from './sendAgentMessage';
import { useAppStore } from '../../shared/stores/appStore';

vi.mock('./api', () => ({ listProfiles: vi.fn(), startChat: vi.fn() }));
vi.mock('./context/buildAtomicUiStateSnapshot', () => ({ buildAtomicUiStateSnapshot: () => ({}) }));

import { listProfiles, startChat } from './api';

const PROFILE = {
  id: 'p1', name: 'Local', provider_kind: 'ollama', auth_mode: 'api_key' as const,
  base_url: '', model: 'qwen', stability: 'GA' as const, is_default: true, has_secret: false,
};

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

beforeEach(() => {
  vi.mocked(listProfiles).mockResolvedValue([PROFILE]);
  vi.mocked(startChat).mockResolvedValue({ thread_id: 'thread-9', status: 'started' });
  useAppStore.setState({ agentPanelOpen: false, agentThreadId: null, rightDockView: 'properties' });
});

afterEach(() => { vi.clearAllMocks(); });

it('starts a turn, records the thread, then opens the agent panel', async () => {
  const result = await sendAgentMessage('look at this archive');
  expect(result).toEqual({ ok: true, threadId: 'thread-9' });
  expect(vi.mocked(startChat).mock.calls[0][1]).toBe('look at this archive');
  const state = useAppStore.getState();
  expect(state.agentThreadId).toBe('thread-9');
  expect(state.agentPanelOpen).toBe(true);
  expect(state.rightDockView).toBe('agent');
});

it('continues the current thread when one is already open', async () => {
  useAppStore.setState({ agentThreadId: 'existing' });
  await sendAgentMessage('next question');
  expect(vi.mocked(startChat).mock.calls[0][2]).toBe('existing');
});

it('explains that no provider is configured instead of failing silently', async () => {
  vi.mocked(listProfiles).mockResolvedValue([]);
  const result = await sendAgentMessage('hello');
  expect(result.ok).toBe(false);
  expect(result.error).toContain('Model Providers');
  expect(startChat).not.toHaveBeenCalled();
  expect(useAppStore.getState().agentPanelOpen).toBe(false);
});

it('explains a missing API key for hosted providers', async () => {
  vi.mocked(listProfiles).mockResolvedValue([{ ...PROFILE, provider_kind: 'openai', has_secret: false }]);
  const result = await sendAgentMessage('hello');
  expect(result.ok).toBe(false);
  expect(result.error).toContain('API key');
});

it('refuses to send an empty message', async () => {
  const result = await sendAgentMessage('   ');
  expect(result.ok).toBe(false);
  expect(startChat).not.toHaveBeenCalled();
});
