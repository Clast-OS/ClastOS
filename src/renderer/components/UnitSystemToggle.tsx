import React from 'react';

interface UnitSystemToggleProps {
    unitSystem: 'ft' | 'm';
    onChange: (unit: 'ft' | 'm') => void;
}

const UnitSystemToggle: React.FC<UnitSystemToggleProps> = ({ unitSystem, onChange }) => (
    <div className="space-y-1.5">
        <label className="text-sm text-text-secondary font-inter">Unit System</label>
        <div className="flex bg-base rounded-[6px] p-1 border border-borderColor">
            <button onClick={() => onChange('ft')} className={`flex-1 py-1 text-xs rounded-[4px] transition-all ${unitSystem === 'ft' ? 'bg-accentColor text-white shadow-sm' : 'text-text-secondary hover:text-white'}`}>Feet</button>
            <button onClick={() => onChange('m')} className={`flex-1 py-1 text-xs rounded-[4px] transition-all ${unitSystem === 'm' ? 'bg-accentColor text-white shadow-sm' : 'text-text-secondary hover:text-white'}`}>Meters</button>
        </div>
    </div>
);

export default UnitSystemToggle;
