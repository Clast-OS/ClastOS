import { useRef } from 'react';

import { DATASET_PALETTE } from '../../datasetPalette';
import type { CrossplotDataset } from '../../types';

const PALETTE_WIDTH = 144;
const PALETTE_HEIGHT = 104;

export function SelectionColorButton(props: { dataset: CrossplotDataset; isOpen: boolean; onOpenChange: (value: string | null) => void; onRecolor: (dataset: CrossplotDataset, color: string) => void; value: string; }) {
  const { dataset, isOpen, onOpenChange, onRecolor, value } = props;
  const buttonRef = useRef<HTMLButtonElement>(null);
  const rect = buttonRef.current?.getBoundingClientRect();
  const left = rect ? Math.max(16, Math.min(window.innerWidth - PALETTE_WIDTH - 16, rect.right - PALETTE_WIDTH)) : 16;
  const aboveTop = rect ? rect.top - PALETTE_HEIGHT - 8 : 16;
  const belowTop = rect ? Math.min(window.innerHeight - PALETTE_HEIGHT - 16, rect.bottom + 8) : 16;
  return <><button ref={buttonRef} className="h-3 w-3 shrink-0 rounded-full border border-black/20 transition-all hover:ring-2 hover:ring-white/50" style={{ backgroundColor: dataset.color }} onClick={(event) => { event.stopPropagation(); onOpenChange(isOpen ? null : value); }} title={`Change color for ${dataset.wellName}`} />{isOpen && <><div className="fixed inset-0 z-40" onClick={() => onOpenChange(null)} /><div className="fixed z-50 w-36 rounded-md border border-slate-700 bg-surface p-2 shadow-xl" style={{ left, top: aboveTop >= 16 ? aboveTop : belowTop }} onClick={(event) => event.stopPropagation()}><div className="grid grid-cols-4 gap-1.5">{DATASET_PALETTE.map((color, index) => <button key={`${dataset.selectionId}-${index}-${color}`} className={`h-5 w-5 rounded-sm transition-transform hover:scale-110 ${dataset.color === color ? 'ring-2 ring-white ring-offset-1 ring-offset-[#1A1D27]' : ''}`} style={{ backgroundColor: color }} onClick={() => onRecolor(dataset, color)} />)}</div></div></>}</>;
}
