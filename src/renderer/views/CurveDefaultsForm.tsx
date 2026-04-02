import React from 'react';

interface CurveDefaultsFormProps {
    mnemonicInput: string;
    onMnemonicChange: (value: string) => void;
    onCheck: () => void;
    isLoading: boolean;
}

export const CurveDefaultsForm: React.FC<CurveDefaultsFormProps> = ({
    mnemonicInput,
    onMnemonicChange,
    onCheck,
    isLoading,
}) => (
    <div className="space-y-3">
        <label className="block text-xs text-[#94A3B8] font-inter">Curve mnemonic</label>
        <div className="flex items-center gap-2">
            <input
                type="text"
                value={mnemonicInput}
                onChange={(event) => onMnemonicChange(event.target.value.toUpperCase())}
                placeholder="e.g. GR, RHOB, RDEP, NPHI"
                className="flex-1 bg-[#0D1117] border border-[#2D3748] rounded-[6px] px-3 py-2 text-sm text-[#F0F4F8] outline-none font-jetbrains"
            />
            <button
                type="button"
                onClick={onCheck}
                disabled={isLoading}
                className="px-4 py-2 bg-[#3B82F6] hover:bg-[#2563EB] disabled:bg-[#21262D] disabled:text-[#64748B] rounded-[6px] text-sm font-medium text-white transition-colors"
            >
                {isLoading ? 'Checking...' : 'Check'}
            </button>
        </div>
    </div>
);
