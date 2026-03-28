import type { RenderTrack } from './types';

function logTickRatios(scaleMin: number, scaleMax: number, minorTicks: boolean): number[] {
    const logMin = Math.log10(Math.max(scaleMin, 1e-6));
    const logMax = Math.log10(Math.max(scaleMax, 1e-6));
    const minExp = Math.floor(logMin);
    const maxExp = Math.ceil(logMax);
    const ticks: number[] = [];
    for (let exp = minExp; exp <= maxExp; exp += 1) {
        if (minorTicks) {
            for (let mult = 1; mult < 10; mult += 1) {
                const ratio = (Math.log10(mult * Math.pow(10, exp)) - logMin) / (logMax - logMin);
                if (ratio > 0 && ratio < 1) ticks.push(ratio);
            }
        } else {
            const ratio = (exp - logMin) / (logMax - logMin);
            if (ratio > 0 && ratio < 1) ticks.push(ratio);
        }
    }
    return ticks;
}

export function resolveVerticalPositions(track: RenderTrack, gridVertical: string | undefined): number[] {
    const scaleCurve = track.curves.find((c) => Number.isFinite(c.scaleMin) && Number.isFinite(c.scaleMax)) ?? track.curves[0];
    const isLogScale = track.curves.some((c) => c.scaleType === 'log');
    const gridConfig = track.grid ?? { vertical: 'major', horizontal: true };

    if (gridVertical === 'minor') {
        if (isLogScale && scaleCurve) return logTickRatios(scaleCurve.scaleMin, scaleCurve.scaleMax, true);
        return [0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9];
    }

    if (gridVertical === 'custom') {
        const divisions = Math.max(2, Math.min(12, gridConfig.verticalDivisions ?? 4));
        return Array.from({ length: divisions - 1 }, (_, idx) => (idx + 1) / divisions);
    }

    if (isLogScale && scaleCurve) {
        const ticks = logTickRatios(scaleCurve.scaleMin, scaleCurve.scaleMax, false);
        return ticks.length > 0 ? ticks : [0.25, 0.5, 0.75];
    }
    return [0.25, 0.5, 0.75];
}
