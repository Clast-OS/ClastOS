import React from 'react';
import { Save } from 'lucide-react';

interface CanvasTabContextMenuProps {
    menuRef: React.RefObject<HTMLDivElement | null>;
    x: number;
    y: number;
    onSave: () => void;
    onClose: () => void;
}

const CanvasTabContextMenu: React.FC<CanvasTabContextMenuProps> = ({ menuRef, x, y, onSave, onClose }) => (
    <div ref={menuRef} className="fixed z-[140] bg-[#1C2128] border border-[#30363D] rounded-[6px] shadow-2xl p-1 flex flex-col gap-1" style={{ left: x, top: y }} onClick={(event) => event.stopPropagation()}>
        <button type="button" title="Save canvas" onClick={() => { onSave(); onClose(); }} className="w-8 h-8 flex items-center justify-center rounded-[6px] text-[#C9D1D9] hover:bg-[#21262D]"><Save size={16} /></button>
    </div>
);

export default CanvasTabContextMenu;
