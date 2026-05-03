import React from 'react';
import EpsgRow from './EpsgRow';
import EpsgSearchList from './EpsgSearchList';

interface EPSGEntry {
    code: string;
    name: string;
    area: string;
}

interface EpsgDropdownPanelProps {
    isLoading: boolean;
    search: string;
    pinnedItems: EPSGEntry[];
    epsgData: EPSGEntry[];
    value: string;
    onSelect: (code: string) => void;
    onClose: () => void;
}

const EpsgDropdownPanel: React.FC<EpsgDropdownPanelProps> = ({ isLoading, search, pinnedItems, epsgData, value, onSelect, onClose }) => {
    if (isLoading) return <div className="px-3 py-4 text-center text-text-secondary text-sm animate-pulse">Loading database...</div>;
    if (!search) return (
        <div>
            <div className="px-3 py-1.5 text-[10px] font-bold text-accentColor uppercase tracking-wider bg-base/50 sticky top-0 z-10">Common in Oil & Gas</div>
            <div className="max-h-64 overflow-y-auto">
                {pinnedItems.map(item => <EpsgRow key={item.code} item={item} isSelected={value === `EPSG:${item.code}`} onSelect={onSelect} />)}
            </div>
        </div>
    );
    return <EpsgSearchList search={search} epsgData={epsgData} value={value} onChange={onSelect} onClose={onClose} />;
};

export default EpsgDropdownPanel;
