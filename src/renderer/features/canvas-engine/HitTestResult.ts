export interface HitTestResult {
    curveInstanceId: string | null;
    trackId: string | null;
    subItem?: 'curve' | 'shading';
}
