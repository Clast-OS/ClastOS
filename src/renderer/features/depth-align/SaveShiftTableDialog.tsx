import React, { useEffect, useState } from 'react';

interface Props {
  open: boolean;
  defaultName: string;
  onClose: () => void;
  onSave: (name: string) => void;
}

export const SaveShiftTableDialog: React.FC<Props> = ({ open, defaultName, onClose, onSave }) => {
  const [name, setName] = useState(defaultName);
  useEffect(() => { if (open) setName(defaultName); }, [open, defaultName]);
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-[300] flex items-center justify-center bg-black/50" onClick={onClose}>
      <div className="flex w-[360px] flex-col gap-2 rounded-[6px] border border-elevated bg-surface p-3" onClick={(e) => e.stopPropagation()}>
        <div className="text-sm font-semibold text-white">Save shift table</div>
        <label className="text-xs text-slate-300">Name</label>
        <input className="rounded-[6px] border border-elevated bg-base px-2 py-1 text-sm text-white" value={name} onChange={(e) => setName(e.target.value)} />
        <div className="flex justify-end gap-2">
          <button type="button" className="px-2 py-1 text-xs text-slate-400" onClick={onClose}>Cancel</button>
          <button type="button" className="rounded-[6px] bg-accentColor px-3 py-1 text-xs text-white" disabled={!name.trim()} onClick={() => onSave(name.trim())}>Save</button>
        </div>
      </div>
    </div>
  );
};

export default SaveShiftTableDialog;
