export const CATEGORY_COLORS: Record<string, string> = {
    'Gamma Ray': '#10B981', 'Resistivity': '#3B82F6', 'Density': '#F59E0B',
    'Neutron': '#8B5CF6', 'Sonic': '#EF4444', 'Caliper': '#94A3B8',
    'Depth': '#2D3748', 'Other': '#4B5563',
};

export function getCategoryLabel(mnemonic: string): string {
    const m = (mnemonic || '').toUpperCase();
    if (m === 'DEPTH' || m === 'DEPT') return 'Depth';
    if (m.includes('GR') || m.includes('GAMMA')) return 'Gamma Ray';
    const resistivityMnemonics = ['RDEP', 'RMED', 'RSHA', 'RT', 'RXO', 'ILD', 'ILM', 'LLD', 'LLS'];
    if (resistivityMnemonics.some((prefix) => m.startsWith(prefix)) || m.includes('RES')) return 'Resistivity';
    if (m.includes('DEN') || m.includes('RHOB')) return 'Density';
    if (m.includes('NPHI') || m.includes('NEU')) return 'Neutron';
    const sonicMnemonics = ['AC', 'DT', 'DTC', 'DTS', 'DTCO'];
    if (sonicMnemonics.some((prefix) => m.startsWith(prefix)) || m.includes('SON')) return 'Sonic';
    if (m.includes('CAL')) return 'Caliper';
    return 'Other';
}
