export const CATEGORY_COLORS: Record<string, string> = {
    'Gamma Ray': 'var(--color-success)', 'Resistivity': 'var(--color-accentColor)', 'Density': 'var(--color-warning)',
    'Neutron': 'var(--color-agent)', 'Sonic': 'var(--color-error)', 'Caliper': 'var(--color-text-secondary)',
    'Depth': 'var(--color-borderColor)', 'Other': 'var(--color-text-disabled)',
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
