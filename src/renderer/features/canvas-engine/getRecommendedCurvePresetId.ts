import type { CurvePresetId } from './curvePresetId';

export const getRecommendedCurvePresetId = (curveName: string): CurvePresetId | null => {
    const normalized = curveName.trim().toUpperCase();
    if (['GR', 'GRC', 'GRD', 'CGR', 'SGR', 'HSGR'].includes(normalized)) {
        return 'gamma_ray';
    }
    if (['RHOB', 'RHOZ', 'DEN', 'ZDEN', 'BDCF'].includes(normalized)) {
        return 'density';
    }
    if (['NPHI', 'TNPH', 'NEU', 'PHIN', 'CNCF'].includes(normalized)) {
        return 'neutron_reversed';
    }
    if (['RDEP', 'RT', 'LLD', 'ILD', 'AT90', 'RMED', 'RSHA', 'ILM', 'LLS', 'SFL', 'AT60', 'AT30'].includes(normalized)) {
        return 'resistivity_log';
    }
    if (['AC', 'DT', 'DTC', 'DTCO', 'DTS', 'DTSM'].includes(normalized)) {
        return 'sonic_reversed';
    }
    if (normalized === 'SP') {
        return 'sp';
    }
    if (['CALI', 'CAL', 'C1', 'C2'].includes(normalized)) {
        return 'caliper';
    }
    return null;
};
