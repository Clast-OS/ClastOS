import React, { useCallback, useState } from 'react';
import { Bot, Check, FolderOpen, Pencil, Save } from 'lucide-react';
import { sendAgentMessage } from '../agent/sendAgentMessage';
import { useAppStore } from '../../shared/stores/appStore';
import IntentEditor from './IntentEditor';
import IntentPlanView from './IntentPlanView';
import { intentHandoffPrompt, useInventoryIntent } from './useInventoryIntent';
import { newIntentDraft } from './types';

type Mode = 'view' | 'edit';

const IntentTabPanel: React.FC = () => {
  const {
    listing, vocabulary, selected, selectedId, draft, plan, error, message,
    loading, saving, dirty, setSelectedId, edit, save, activate,
  } = useInventoryIntent();
  const [mode, setMode] = useState<Mode>('view');
  const [sending, setSending] = useState(false);
  const [sendError, setSendError] = useState<string | null>(null);
  const setDataDirectory = useAppStore((s) => s.setDataDirectory);

  const startNew = useCallback(() => {
    setSelectedId(null);
    edit(newIntentDraft());
    setMode('edit');
    setSendError(null);
  }, [edit, setSelectedId]);

  const sendToAgent = useCallback(async () => {
    if (!selected) return;
    setSending(true);
    setSendError(null);
    try {
      const result = await sendAgentMessage(intentHandoffPrompt(selected, plan));
      if (!result.ok) setSendError(result.error ?? 'The agent could not be started.');
    } catch (err) {
      setSendError(err instanceof Error ? err.message : 'The agent could not be started.');
    } finally {
      setSending(false);
    }
  }, [plan, selected]);

  const isActive = listing?.active?.id === selected?.id;
  const canSend = Boolean(selected && plan && plan.status === 'ready' && !sending);

  if (loading && !listing) {
    return <div className="p-2 text-[11px] text-text-disabled">Loading inventory intents…</div>;
  }

  return (
    <div className="flex h-full flex-col bg-base text-text-primary">
      <div className="flex items-center gap-1 border-b border-elevated px-2 py-1.5">
        <select
          aria-label="Inventory intent"
          className="min-w-0 flex-1 rounded-[6px] border border-elevated bg-surface px-1.5 py-1 text-[11px] text-text-primary outline-none focus:border-accentColor"
          value={selectedId ?? ''}
          onChange={(e) => {
            setSendError(null);
            if (!e.target.value) {
              startNew();
              return;
            }
            setSelectedId(e.target.value);
            setMode('view');
          }}
        >
          <option value="">New intent…</option>
          {(listing?.intents ?? []).map((intent) => (
            <option key={intent.id} value={intent.id}>{intent.name}</option>
          ))}
        </select>
        <button
          type="button"
          title="New intent"
          onClick={startNew}
          className="rounded-[6px] p-1 text-text-muted hover:bg-surface hover:text-text-primary"
        >
          <Pencil size={12} />
        </button>
      </div>

      {listing && listing.unreadable.length > 0 && (
        <div className="border-b border-elevated px-2 py-1 text-[10px] text-amber-400">
          {listing.unreadable.length} intent file(s) could not be read. Check the Intents folder in the project.
        </div>
      )}

      {mode === 'edit' || dirty ? (
        <div className="flex min-h-0 flex-1 flex-col">
          <div className="min-h-0 flex-1 overflow-y-auto custom-scrollbar">
            <IntentEditor draft={draft ?? newIntentDraft()} vocabulary={vocabulary} onChange={edit} />
          </div>
          <div className="flex shrink-0 items-center gap-1 border-t border-elevated px-2 py-1.5">
            <button
              type="button"
              disabled={saving}
              onClick={() => void save()}
              className="flex h-[24px] items-center gap-1 rounded-[6px] border border-elevated px-2 text-[10px] text-text-primary hover:bg-surface disabled:opacity-50"
            >
              <Save size={11} /> {saving ? 'Saving…' : 'Save intent'}
            </button>
            {selectedId && (
              <button
                type="button"
                disabled={dirty}
                onClick={() => setMode('view')}
                className="h-[24px] rounded-[6px] border border-elevated px-2 text-[10px] text-text-secondary hover:bg-surface disabled:opacity-50"
              >
                Cancel
              </button>
            )}
          </div>
        </div>
      ) : (
        <div className="flex min-h-0 flex-1 flex-col">
          {selected && draft && (
            <div className="shrink-0 border-b border-elevated px-2 py-1.5">
              {selected.description && (
                <div className="mb-1 text-[11px] leading-tight text-text-secondary">{selected.description}</div>
              )}
              <div className="flex flex-wrap gap-1">
                <button
                  type="button"
                  onClick={() => setMode('edit')}
                  className="flex h-[22px] items-center gap-1 rounded-[6px] border border-elevated px-1.5 text-[10px] text-text-secondary hover:bg-surface"
                >
                  <Pencil size={10} /> Edit
                </button>
                {draft.sources.root && (
                  <button
                    type="button"
                    title="Use this folder for agent folder loads"
                    onClick={() => setDataDirectory(draft.sources.root)}
                    className="flex h-[22px] items-center gap-1 rounded-[6px] border border-elevated px-1.5 font-jetbrains text-[10px] text-text-secondary hover:bg-surface"
                  >
                    <FolderOpen size={10} /> Set as data folder
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => void activate(isActive ? null : (selected.id ?? null))}
                  className={`flex h-[22px] items-center gap-1 rounded-[6px] border px-1.5 text-[10px] ${
                    isActive
                      ? 'border-accentColor text-accentColor'
                      : 'border-elevated text-text-secondary hover:bg-surface'
                  }`}
                >
                  <Check size={10} />
                  {isActive ? 'Active' : 'Make active'}
                </button>
              </div>
            </div>
          )}

          <div className="min-h-0 flex-1 overflow-y-auto custom-scrollbar">
            {plan ? (
              <IntentPlanView plan={plan} />
            ) : (
              <div className="p-2 text-[10px] italic text-text-disabled">
                Save the intent to see what it would match.
              </div>
            )}
          </div>

          <div className="shrink-0 border-t border-elevated px-2 py-1.5">
            <button
              type="button"
              disabled={!canSend}
              onClick={() => void sendToAgent()}
              className="flex h-[26px] w-full items-center justify-center gap-1 rounded-[6px] border border-elevated text-[10px] text-text-primary hover:bg-surface disabled:opacity-40"
            >
              <Bot size={12} className="text-agent" />
              {sending ? 'Opening the agent…' : 'Send this intent to the agent'}
            </button>
            <p className="mt-1 text-[9px] leading-tight text-text-muted">
              The agent works inside this scope only. Loading still needs your approval.
            </p>
          </div>
        </div>
      )}

      {sendError && (
        <div className="shrink-0 border-t border-elevated px-2 py-1 text-[10px] text-amber-400">{sendError}</div>
      )}
      {error && (
        <div className="shrink-0 border-t border-elevated px-2 py-1 text-[10px] text-amber-400">{error}</div>
      )}
      {message && !error && !sendError && (
        <div className="shrink-0 border-t border-elevated px-2 py-1 text-[10px] text-text-muted">{message}</div>
      )}
    </div>
  );
};

export default IntentTabPanel;
