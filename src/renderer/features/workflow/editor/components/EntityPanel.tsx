import type { ReactNode } from 'react'
import { useState } from 'react'
import { Check, X, ChevronDown, ChevronRight } from 'lucide-react'

interface Row {
  id: string;
  name: string;
  satisfies: boolean;
  meta?: string;
}

interface Props {
  label: string;
  rows: Row[];
  selected: string[];
  onToggle: (id: string) => void;
  onSelectAll: (ids: string[]) => void;
  onClearAll: () => void;
  matchingIds: string[];
  renderAccessory?: (row: Row) => ReactNode;
  defaultShowAll?: boolean;
}

export function EntityPanel({
  label,
  rows,
  selected,
  onToggle,
  onSelectAll,
  onClearAll,
  matchingIds,
  renderAccessory,
  defaultShowAll = false,
}: Props) {
  const [showNonMatching, setShowNonMatching] = useState(defaultShowAll);
  const [isOpen, setIsOpen] = useState(true);

  const visibleRows = showNonMatching ? rows : rows.filter((r) => r.satisfies);
  const matchingCount = matchingIds.length;
  // How many of the visible matching items are currently selected
  const selectedMatchingCount = matchingIds.filter(id => selected.includes(id)).length;

  return (
    <div className="flex flex-col border border-slate-800 rounded overflow-hidden">
      <div
        className="flex items-center justify-between bg-slate-800/50 p-2 cursor-pointer select-none"
        onClick={() => setIsOpen(!isOpen)}
      >
        <div className="flex items-center gap-1.5 min-w-0">
          {isOpen ? <ChevronDown size={12} /> : <ChevronRight size={12} />}
          <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 truncate">
            {label}
          </span>
          <span className="text-[10px] text-slate-500 bg-slate-900 px-1 rounded flex-shrink-0">
            {selectedMatchingCount} / {matchingCount}
          </span>
        </div>
        <div className="flex items-center gap-1">
           <button
            onClick={(e) => {
              e.stopPropagation();
              setShowNonMatching(!showNonMatching);
            }}
            className={`text-[8px] px-1 py-0.5 rounded border transition-colors ${
              showNonMatching
                ? 'bg-slate-700 border-slate-600 text-slate-300'
                : 'border-slate-700 text-slate-500 hover:text-slate-400'
            }`}
          >
            All
          </button>
          {isOpen && (
            <>
              <button
                onClick={(e) => { e.stopPropagation(); onSelectAll(matchingIds); }}
                className="text-[8px] px-1 py-0.5 rounded border border-slate-700 text-slate-500 hover:text-slate-400"
              >
                Match
              </button>
              <button
                onClick={(e) => { e.stopPropagation(); onClearAll(); }}
                className="text-[8px] px-1 py-0.5 rounded border border-slate-700 text-slate-500 hover:text-slate-400"
              >
                None
              </button>
            </>
          )}
        </div>
      </div>

      {isOpen && (
        <div className="max-h-48 overflow-y-auto bg-slate-900/30">
          {visibleRows.length === 0 ? (
            <div className="p-4 text-center">
              <p className="text-[10px] text-slate-600 italic">No {showNonMatching ? 'items' : 'matching items'}.</p>
            </div>
          ) : (
            <div className="divide-y divide-slate-800/50">
              {visibleRows.map((row) => (
                <div
                  key={row.id}
                  onClick={() => onToggle(row.id)}
                  className={`flex items-center gap-2 p-1.5 hover:bg-slate-800/30 cursor-pointer group ${
                    !row.satisfies ? 'opacity-50' : ''
                  }`}
                >
                  <div
                    className={`flex h-3 w-3 items-center justify-center rounded border transition-colors ${
                      selected.includes(row.id)
                        ? 'bg-blue-500 border-blue-500 text-white'
                        : 'border-slate-700 group-hover:border-slate-500'
                    }`}
                  >
                    {selected.includes(row.id) && <Check size={10} strokeWidth={4} />}
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span className="text-[10px] text-slate-300 truncate font-medium">
                        {row.name}
                      </span>
                      {row.satisfies ? (
                        <div className="flex h-3 w-3 items-center justify-center rounded-full bg-green-500/10 text-green-500 border border-green-500/20 flex-shrink-0">
                          <Check size={8} strokeWidth={4} />
                        </div>
                      ) : (
                        <div className="flex h-3 w-3 items-center justify-center rounded-full bg-slate-800 text-slate-600 flex-shrink-0">
                          <X size={8} strokeWidth={4} />
                        </div>
                      )}
                    </div>
                    {row.meta && <p className="text-[9px] text-slate-500 truncate">{row.meta}</p>}
                  </div>
                  {renderAccessory?.(row)}
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
