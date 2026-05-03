import React from 'react';
import EpsgDropdownPanel from './EpsgDropdownPanel';
import { useEpsgDropdownState, useEpsgDropdownActions, type EPSGDropdownProps, type EPSGEntry } from './epsgDropdownLogic';

const EPSGDropdown: React.FC<EPSGDropdownProps> = ({ value, onChange, label }) => {
    const { inputValue, search, isOpen, epsgData, isLoading, pinnedItems, setInputValue, setIsOpen, setSearch, handleInputChange } = useEpsgDropdownState();
    const { handleSelect, handleClose } = useEpsgDropdownActions(onChange);

    return (
        <div className="space-y-1.5 relative">
            {label && <label className="text-sm text-text-secondary font-inter">{label}</label>}
            <div className="relative">
                <input className="w-full bg-base border border-borderColor rounded-[6px] px-3 py-2 text-sm focus:outline-none focus:border-accentColor transition-colors" value={isOpen ? inputValue : useEpsgDropdownDisplayValue(value, epsgData)} onChange={handleInputChange} onFocus={() => setIsOpen(true)} placeholder={isLoading ? "Loading coordinate systems..." : "Search EPSG, Name, or Area..."} disabled={isLoading} />
                {isOpen && (
                    <>
                        <div className="fixed inset-0 z-10" onClick={() => handleClose(setIsOpen, setInputValue, setSearch)} />
                        <div className="absolute top-full left-0 right-0 bg-elevated border border-borderColor rounded-md mt-1 overflow-hidden z-20 shadow-2xl animate-in fade-in slide-in-from-top-1 duration-200">
                            <EpsgDropdownPanel isLoading={isLoading} search={search} pinnedItems={pinnedItems} epsgData={epsgData} value={value} onSelect={handleSelect} onClose={() => handleClose(setIsOpen, setInputValue, setSearch)} />
                        </div>
                    </>
                )}
            </div>
            <p className="text-[10px] text-[#636E7B] font-inter">Can be changed in Project Settings</p>
        </div>
    );
};

function useEpsgDropdownDisplayValue(value: string, epsgData: EPSGEntry[]) {
    const code = value.replace('EPSG:', '');
    const entry = epsgData.find(e => e.code === code);
    return entry ? `EPSG:${entry.code} — ${entry.name}` : value;
}

export default EPSGDropdown;
