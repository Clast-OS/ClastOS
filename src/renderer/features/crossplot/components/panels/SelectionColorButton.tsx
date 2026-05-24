import { DATASET_PALETTE } from '../../datasetPalette';
import type { CrossplotDataset } from '../../types';

export function SelectionColorButton(props: { dataset: CrossplotDataset; isOpen: boolean; onOpenChange: (value: string | null) => void; onRecolor: (dataset: CrossplotDataset, color: string) => void; value: string; }) {
  const { dataset, isOpen, onOpenChange, onRecolor, value } = props;
  return <div className="relative"><button className="h-3 w-3 rounded-full border border-black/20 transition-all hover:ring-2 hover:ring-white/50" style={{ backgroundColor: dataset.color }} onClick={(event) => { event.stopPropagation(); onOpenChange(isOpen ? null : value); }} title={`Change color for ${dataset.wellName}`} />{isOpen && <><div className="fixed inset-0 z-40" onClick={() => onOpenChange(null)} /><div className="absolute right-0 top-full z-50 mt-1 w-32 rounded-md border border-slate-700 bg-surface p-2 shadow-xl"><div className="grid grid-cols-4 gap-1.5">{DATASET_PALETTE.map((color, index) => <button key={`${dataset.selectionId}-${index}-${color}`} className={`h-5 w-5 rounded-sm transition-transform hover:scale-110 ${dataset.color === color ? 'ring-2 ring-white ring-offset-1 ring-offset-[#1A1D27]' : ''}`} style={{ backgroundColor: color }} onClick={(event) => { event.stopPropagation(); onRecolor(dataset, color); }} />)}</div></div></>}</div>;
}
