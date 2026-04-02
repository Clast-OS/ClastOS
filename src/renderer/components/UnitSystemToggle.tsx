import React from 'react';

interface UnitSystemToggleProps {
    unitSystem: 'ft' | 'm';
    onChange: (unit: 'ft' | 'm') => void;
}

const UnitSystemToggle: React.FC<UnitSystemToggleProps> = ({ unitSystem, onChange }) => (
    <div className="space-y-1.5">
        <label className="text-sm text-[#94A3B8] font-inter">Unit System</label>
        <div className="flex bg-[#0D1117] rounded-[6px] p-1 border border-[#30363D]">
            <button onClick={() => onChange('ft')} className={`flex-1 py-1 text-xs rounded-[4px] transition-all ${unitSystem === 'ft' ? 'bg-[#3B82F6] text-white shadow-sm' : 'text-[#94A3B8] hover:text-white'}`}>Feet</button>
            <button onClick={() => onChange('m')} className={`flex-1 py-1 text-xs rounded-[4px] transition-all ${unitSystem === 'm' ? 'bg-[#3B82F6] text-white shadow-sm' : 'text-[#94A3B8] hover:text-white'}`}>Meters</button>
        </div>
    </div>
);

export default UnitSystemToggle;
