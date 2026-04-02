interface PolySeg { pts: Array<{ xA: number; xB: number; y: number }>; positive: boolean }

export function buildPolySegments(samples: Array<{ xP: number; xT: number; y: number }>): PolySeg[] {
    const segments: PolySeg[] = [];
    let current: PolySeg | null = null;
    for (let i = 0; i < samples.length; i++) {
        const s = samples[i];
        const diff = s.xP - s.xT;
        const isPositive = diff >= 0;
        if (current === null) { current = { pts: [{ xA: s.xP, xB: s.xT, y: s.y }], positive: isPositive }; continue; }
        const prev = samples[i - 1];
        const prevDiff = prev.xP - prev.xT;
        const crossed = (prevDiff >= 0) !== (diff >= 0);
        if (crossed && Math.abs(prevDiff - diff) > 0.001) {
            const t = prevDiff / (prevDiff - diff);
            const crossY = prev.y + t * (s.y - prev.y);
            const crossX = prev.xP + t * (s.xP - prev.xP);
            current.pts.push({ xA: crossX, xB: crossX, y: crossY });
            segments.push(current);
            current = { pts: [{ xA: crossX, xB: crossX, y: crossY }, { xA: s.xP, xB: s.xT, y: s.y }], positive: isPositive };
        } else current.pts.push({ xA: s.xP, xB: s.xT, y: s.y });
    }
    if (current && current.pts.length >= 2) segments.push(current);
    return segments;
}
