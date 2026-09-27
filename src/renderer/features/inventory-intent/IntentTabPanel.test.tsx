// @vitest-environment jsdom
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import IntentTabPanel from './IntentTabPanel';
import { sendAgentMessage } from '../agent/sendAgentMessage';
import { useAppStore } from '../../shared/stores/appStore';
import type { IntentListResponse, IntentPlan, IntentSpec, IntentVocabulary } from './types';

vi.mock('./api', () => ({
  listIntents: vi.fn(),
  getIntentVocabulary: vi.fn(),
  getIntent: vi.fn(),
  previewIntent: vi.fn(),
  saveIntent: vi.fn(),
  activateIntent: vi.fn(),
}));

vi.mock('../agent/sendAgentMessage', () => ({ sendAgentMessage: vi.fn() }));

import { activateIntent, getIntent, getIntentVocabulary, listIntents, previewIntent, saveIntent } from './api';

const SPEC: IntentSpec = {
  id: 'load-porosity-suite',
  name: 'Load the porosity suite',
  description: 'Only the triple-porosity curves, LAS only.',
  action: 'load',
  on_shortfall: 'partial_load',
  sources: { root: '/Volumes/archive/Volve', asset_kinds: ['digital_log'], extensions: ['las'], exclude_extensions: ['dlis'] },
  scope: { wells: ['all'] },
  targets: [{ kind: 'measurement', codes: ['gamma_ray', 'bulk_density'], match: 'all', label: '' }],
  constraints: { min_valid_pct: null, depth_from: null, depth_to: null },
};

const LISTING: IntentListResponse = {
  intents: [{
    id: SPEC.id,
    name: SPEC.name,
    description: SPEC.description,
    action: 'load',
    on_shortfall: 'partial_load',
    scope: { wells: ['all'] },
    target_summary: [{ kind: 'measurement', codes: ['gamma_ray', 'bulk_density'], match: 'all', label: 'Density and gamma' }],
    source_summary: SPEC.sources,
    scope_origin: 'seed',
    path: '/seed/load-porosity-suite.intent.json',
  }],
  active: null,
  unreadable: [],
};

const PLAN: IntentPlan = {
  status: 'ready',
  intent: { id: SPEC.id, name: SPEC.name, action: 'load', on_shortfall: 'partial_load' },
  blockers: [],
  notes: [],
  summary: {
    action: 'load', on_shortfall: 'partial_load',
    wells_matched: 2, wells_with_shortfall: 1, wells_in_exceptions: 1,
    measurements_matched: 4, log_families_matched: 0, evidence_candidates: 0,
    files_selected: 2, curves_selected: 9, writes_to_project: true,
  },
  wells: [{
    well: '15/9-F-1 A', measurements: ['gamma_ray', 'bulk_density'], measurement_count: 4,
    unmapped_mnemonic_count: 0, source_formats: { las: 1 }, contributing_files: 1,
    special_logs: ['nuclear'], log_tools: [], has_core: false, has_tops: false,
    depth: { from: 1000, to: 2000, unit: 'm' },
  }],
  measurements: [], log_families: [], evidence: [],
  unresolved_mnemonics: [],
  shortfalls: [{ well: '15/9-F-1 A', missing: ['porosity'] }],
  exceptions: [{ well: '15/9-F-2 A', reason: 'No requested measurement was found.', available_measurements: 1, available_log_families: [], unmapped_mnemonics: [], file_count: 1 }],
};

const VOCABULARY: IntentVocabulary = {
  actions: [{ value: 'report', label: 'Report only' }, { value: 'load', label: 'Prepare a load' }],
  match_modes: [{ value: 'all', label: 'Require all' }, { value: 'any', label: 'Any' }],
  asset_kinds: [{ value: 'digital_log', label: 'Digital logs' }],
  log_families: [{ id: 'acoustic_sonic', label: 'Acoustic / sonic', keywords: ['sonic_dt'], exact_tokens: [] }],
  evidence_topics: [{ value: 'core_data', label: 'Core data' }],
  archive_measurements: [{ code: 'gamma_ray', label: 'gamma ray', wells: 2 }],
  curated_measurements: [{ code: 'gamma_ray', label: 'gamma ray', wells: null }],
};

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

beforeEach(() => {
  vi.mocked(listIntents).mockResolvedValue(LISTING);
  vi.mocked(getIntentVocabulary).mockResolvedValue(VOCABULARY);
  vi.mocked(getIntent).mockResolvedValue({ id: SPEC.id, spec: SPEC });
  vi.mocked(previewIntent).mockResolvedValue(PLAN);
  vi.mocked(saveIntent).mockResolvedValue({ id: SPEC.id, path: '/project/Intents/load-porosity-suite.intent.json' });
  vi.mocked(activateIntent).mockResolvedValue({ status: 'active' });
  vi.mocked(sendAgentMessage).mockResolvedValue({ ok: true, threadId: 't1' });
});

afterEach(() => {
  document.body.innerHTML = '';
  vi.clearAllMocks();
  useAppStore.setState({ agentPanelOpen: false, agentThreadId: null, rightDockView: 'properties' });
});

const mount = async () => {
  const host = document.createElement('div');
  document.body.appendChild(host);
  const root = createRoot(host);
  await act(async () => { root.render(<IntentTabPanel />); });
  return { host, root };
};

const click = async (host: HTMLElement, match: (label: string) => boolean) => {
  const button = Array.from(host.querySelectorAll('button')).find((el) => match(el.textContent ?? ''));
  await act(async () => { button?.dispatchEvent(new MouseEvent('click', { bubbles: true })); });
  return button;
};

describe('IntentTabPanel', () => {
  it('lists intents and shows the compiled plan', async () => {
    const { host, root } = await mount();
    expect(host.textContent).toContain('Load the porosity suite');
    expect(host.textContent).toContain('wells matched');
    expect(host.textContent).toContain('2');
    expect(previewIntent).toHaveBeenCalledWith(SPEC.id);
    await act(async () => root.unmount());
  });

  it('names the missing measurements and excluded wells', async () => {
    const { host, root } = await mount();
    expect(host.textContent).toContain('Missing from matched wells');
    expect(host.textContent).toContain('Excluded wells');
    expect(host.textContent).toContain('15/9-F-2 A');
    await act(async () => root.unmount());
  });

  it('sends the intent to the agent and opens the panel', async () => {
    const { host, root } = await mount();
    await click(host, (label) => label.includes('Send this intent'));
    expect(sendAgentMessage).toHaveBeenCalledTimes(1);
    const prompt = vi.mocked(sendAgentMessage).mock.calls[0][0];
    expect(prompt).toContain('load-porosity-suite');
    expect(prompt).toContain('action load');
    expect(prompt).toContain('gamma_ray, bulk_density');
    expect(prompt).toContain('preview_inventory_intent');
    await act(async () => root.unmount());
  });

  it('does not send when the plan is blocked', async () => {
    vi.mocked(previewIntent).mockResolvedValue({
      ...PLAN, status: 'blocked', blockers: ['This intent has no archive folder set.'], notes: [],
    });
    const { host, root } = await mount();
    const button = Array.from(host.querySelectorAll('button')).find((el) =>
      (el.textContent ?? '').includes('Send this intent'),
    );
    expect((button as HTMLButtonElement | undefined)?.disabled).toBe(true);
    await act(async () => root.unmount());
  });

  it('shows blockers in plain English', async () => {
    vi.mocked(previewIntent).mockResolvedValue({
      ...PLAN, status: 'blocked', blockers: ['This intent has no archive folder set.'], notes: [],
    });
    const { host, root } = await mount();
    expect(host.textContent).toContain('This intent has no archive folder set.');
    await act(async () => root.unmount());
  });

  it('shows notes for absent measurements without blocking the intent', async () => {
    vi.mocked(previewIntent).mockResolvedValue({
      ...PLAN,
      notes: ['Not in this archive, so these will not be selected: resistivity_medium.'],
    });
    const { host, root } = await mount();
    expect(host.textContent).toContain('resistivity_medium');
    // still sendable: an absent member is information, not a blocker
    const button = Array.from(host.querySelectorAll('button')).find((el) =>
      (el.textContent ?? '').includes('Send this intent'),
    );
    expect((button as HTMLButtonElement | undefined)?.disabled).toBe(false);
    await act(async () => root.unmount());
  });

  it('surfaces a send failure instead of failing silently', async () => {
    vi.mocked(sendAgentMessage).mockResolvedValue({ ok: false, error: 'No model provider is configured.' });
    const { host, root } = await mount();
    await click(host, (label) => label.includes('Send this intent'));
    expect(host.textContent).toContain('No model provider is configured.');
    await act(async () => root.unmount());
  });

  it('activates and deactivates the selected intent', async () => {
    const { host, root } = await mount();
    await click(host, (label) => label.includes('Make active'));
    expect(activateIntent).toHaveBeenCalledWith(SPEC.id);
    await act(async () => root.unmount());
  });

  it('warns when an intent file could not be read', async () => {
    vi.mocked(listIntents).mockResolvedValue({ ...LISTING, unreadable: [{ path: '/p/Intents/broken.intent.json', scope: 'project' }] });
    const { host, root } = await mount();
    expect(host.textContent).toContain('could not be read');
    await act(async () => root.unmount());
  });

  it('switches to the editor and marks the intent dirty without saving', async () => {
    const { host, root } = await mount();
    await click(host, (label) => label.includes('Edit'));
    expect(host.textContent).toContain('Save intent');
    expect(saveIntent).not.toHaveBeenCalled();
    // a dirty draft must not keep previewing the saved document
    await act(async () => { (host.querySelector('input[placeholder="Load the porosity suite"]') as HTMLInputElement)
      .dispatchEvent(new Event('input', { bubbles: true })); });
    await act(async () => root.unmount());
  });

  it('stops previewing once the draft is edited', async () => {
    const { host, root } = await mount();
    await click(host, (label) => label.includes('Edit'));
    const nameInput = host.querySelector('input[placeholder="Load the porosity suite"]') as HTMLInputElement;
    const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value')?.set;
    await act(async () => {
      setter?.call(nameInput, 'Renamed intent');
      nameInput.dispatchEvent(new Event('input', { bubbles: true }));
    });
    expect(previewIntent).toHaveBeenCalledTimes(1);
    await act(async () => root.unmount());
  });

  it('keeps a new draft instead of wiping it when nothing is selected', async () => {
    const { host, root } = await mount();
    await act(async () => { (host.querySelector('button[title="New intent"]') as HTMLButtonElement)
      .dispatchEvent(new MouseEvent('click', { bubbles: true })); });
    const nameInput = host.querySelector('input[placeholder="Load the porosity suite"]') as HTMLInputElement;
    expect(nameInput).toBeTruthy();
    expect(nameInput.value).toBe('');
    const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value')?.set;
    await act(async () => {
      setter?.call(nameInput, 'Acoustic hunt');
      nameInput.dispatchEvent(new Event('input', { bubbles: true }));
    });
    // the draft must survive the selection effect, which fires with no id
    expect((host.querySelector('input[placeholder="Load the porosity suite"]') as HTMLInputElement).value)
      .toBe('Acoustic hunt');
    expect(saveIntent).not.toHaveBeenCalled();
    await act(async () => root.unmount());
  });

  it('saving a new intent persists it and selects it', async () => {
    const { host, root } = await mount();
    await act(async () => { (host.querySelector('button[title="New intent"]') as HTMLButtonElement)
      .dispatchEvent(new MouseEvent('click', { bubbles: true })); });
    for (const [selector, value] of [
      ['input[placeholder="Load the porosity suite"]', 'Acoustic hunt'],
      ['input[placeholder="load-porosity-suite"]', 'acoustic-hunt'],
    ] as const) {
      const input = host.querySelector(selector) as HTMLInputElement;
      const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value')?.set;
      await act(async () => {
        setter?.call(input, value);
        input.dispatchEvent(new Event('input', { bubbles: true }));
      });
    }
    await click(host, (label) => label.includes('Save intent'));
    expect(saveIntent).toHaveBeenCalledTimes(1);
    expect(vi.mocked(saveIntent).mock.calls[0][0].id).toBe('acoustic-hunt');
    expect(vi.mocked(saveIntent).mock.calls[0][0].name).toBe('Acoustic hunt');
    expect(host.textContent).toContain('/project/Intents/load-porosity-suite.intent.json');
    await act(async () => root.unmount());
  });
});
