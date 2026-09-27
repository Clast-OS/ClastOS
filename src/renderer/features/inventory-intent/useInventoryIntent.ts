import { useCallback, useEffect, useRef, useState } from 'react';
import { useProjectStore } from '../../shared/stores/projectStore';
import { activateIntent, getIntent, getIntentVocabulary, listIntents, previewIntent, saveIntent } from './api';
import type { IntentListResponse, IntentPlan, IntentSpec, IntentSummary, IntentVocabulary } from './types';

/** Message the agent receives when the user hands an intent over. */
export function intentHandoffPrompt(intent: IntentSummary, plan: IntentPlan | null): string {
  const scope = intent.target_summary
    .map((target) => `${target.kind} ${target.codes.join(', ')} (need ${target.match === 'all' ? 'all' : 'any'})`)
    .join('; ');
  const formats = intent.source_summary.extensions.length
    ? ` Formats: ${intent.source_summary.extensions.join(', ')}.`
    : '';
  const headline =
    intent.action === 'report'
      ? `Report on what this archive holds for the scope below. Do not load anything.`
      : intent.action === 'stage'
        ? `Stage the document evidence in this scope. Do not write any curves.`
        : `Prepare a load for this scope, and confirm with me before any file is committed.`;

  const lines = [
    headline,
    '',
    `I have defined an inventory intent in the Inventory tab. Work strictly inside it.`,
    `Intent: ${intent.name} (${intent.id}) — action ${intent.action}.`,
    `Looking for: ${scope}.${formats}`,
  ];
  if (intent.scope.wells.length === 1 && intent.scope.wells[0].toLowerCase() === 'all') {
    lines.push('Wells: every well in the archive.');
  } else {
    lines.push(`Wells: ${intent.scope.wells.join(', ')}.`);
  }
  if (plan) {
    lines.push(
      `The compiled plan already matches ${plan.summary.wells_matched} well(s), ` +
        `with ${plan.summary.wells_with_shortfall} shortfall(s) and ` +
        `${plan.summary.wells_in_exceptions} exception(s).`,
    );
    for (const blocker of plan.blockers) lines.push(`Blocker: ${blocker}`);
  }
  lines.push('', 'Start by calling preview_inventory_intent, then tell me what you found.');
  return lines.join('\n');
}

export function useInventoryIntent() {
  const activeProjectId = useProjectStore((s) => s.activeProject?.project_id ?? null);
  const [listing, setListing] = useState<IntentListResponse | null>(null);
  const [vocabulary, setVocabulary] = useState<IntentVocabulary | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [draft, setDraft] = useState<IntentSpec | null>(null);
  const [plan, setPlan] = useState<IntentPlan | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [dirty, setDirty] = useState(false);
  const previewToken = useRef(0);

  const reload = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [list, vocab] = await Promise.all([listIntents(), getIntentVocabulary()]);
      setListing(list);
      setVocabulary(vocab);
      setSelectedId((current) => current ?? list.active?.id ?? list.intents[0]?.id ?? null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Inventory intents could not be loaded.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void reload();
  }, [reload, activeProjectId]);

  // Load the selected intent's document whenever the selection changes.
  // A null selection means "new intent" — the editor owns that draft, so this
  // must not clear it.
  useEffect(() => {
    if (!selectedId) return;
    let cancelled = false;
    void getIntent(selectedId)
      .then((row) => {
        if (cancelled) return;
        setDraft(row.spec);
        setDirty(false);
        setError(null);
      })
      .catch((err: unknown) => {
        if (!cancelled) setError(err instanceof Error ? err.message : 'That intent could not be read.');
      });
    return () => {
      cancelled = true;
    };
  }, [selectedId, listing]);

  // Recompile the plan whenever the saved intent changes. Read-only, so this is
  // safe to run on every change: it is the same call the agent will make.
  useEffect(() => {
    if (!selectedId || dirty) {
      setPlan(null);
      return;
    }
    const token = ++previewToken.current;
    void previewIntent(selectedId)
      .then((next) => {
        if (previewToken.current === token) setPlan(next);
      })
      .catch(() => {
        if (previewToken.current === token) setPlan(null);
      });
  }, [selectedId, dirty, listing]);

  const selected = listing?.intents.find((row) => row.id === selectedId) ?? null;

  const edit = useCallback((next: IntentSpec) => {
    setDraft(next);
    setDirty(true);
    setMessage(null);
  }, []);

  const save = useCallback(async () => {
    if (!draft) return;
    setSaving(true);
    setError(null);
    setMessage(null);
    try {
      const saved = await saveIntent(draft);
      setMessage(`Saved to ${saved.path}`);
      setDirty(false);
      await reload();
      setSelectedId(saved.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'This intent could not be saved.');
    } finally {
      setSaving(false);
    }
  }, [draft, reload]);

  const activate = useCallback(
    async (intentId: string | null) => {
      setError(null);
      try {
        await activateIntent(intentId);
        await reload();
        setMessage(intentId ? 'This intent is now active for the project.' : 'No intent is active.');
      } catch (err) {
        setError(err instanceof Error ? err.message : 'The active intent could not be changed.');
      }
    },
    [reload],
  );

  const state = {
    listing,
    vocabulary,
    selected,
    selectedId,
    draft,
    plan,
    error,
    message,
    loading,
    saving,
    dirty,
    setSelectedId,
    edit,
    save,
    activate,
  };
  return state;
}
