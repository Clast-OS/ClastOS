import React from 'react';
import { useShallow } from 'zustand/react/shallow';
import { useLoadingStore } from '../store/loadingStore';
import { ReceivedState } from './ReceivedState';
import { AnalyzedState } from './AnalyzedState';
import { ConfirmedState } from './ConfirmedState';
import { CommittedState } from './CommittedState';
import { IndexedState } from './IndexedState';
import { X } from 'lucide-react';

export const LoadingPanel: React.FC = () => {
    const { state, reset, files } = useLoadingStore(useShallow((s) => ({ state: s.state, reset: s.reset, files: s.files })));

    if (state === 'IDLE') return null;

    return (
        <div className="fixed inset-0 bg-base z-[100] flex flex-col animate-in slide-in-from-bottom duration-250 ease-out">
            {/* Top Bar */}
            <div className="h-[52px] flex items-center justify-between px-6 border-b border-borderColor bg-base flex-shrink-0">
                <div className="flex items-center gap-3">
                    <span className="text-[11px] font-inter font-normal text-text-secondary uppercase tracking-[0.08em]">
                        Import
                    </span>
                    {files.length > 0 && (
                        <h3 className="text-[15px] font-semibold text-text-primary font-inter">
                            {files[0].name}
                        </h3>
                    )}
                </div>
                <button
                    onClick={reset}
                    className="flex items-center gap-1.5 text-text-secondary hover:text-text-primary transition-colors text-[13px] font-inter font-normal"
                >
                    <X size={16} strokeWidth={1.5} />
                    Cancel
                </button>
            </div>

            {/* Content Area */}
            <div className="flex-1 overflow-hidden">
    {state === 'RECEIVED' && <div className="p-8"><ReceivedState /></div>}
    {state === 'ANALYZED' && <AnalyzedState />}
    {state === 'CONFIRMED' && <ConfirmedState />}
    {state === 'COMMITTED' && <div className="p-8"><CommittedState /></div>}
    {state === 'INDEXED' && <div className="p-8"><IndexedState /></div>}
            </div>
        </div>
    );
};
