export function mixHex(left: string, right: string, weight = 0.5) {
    const normalize = (value: string) => value.replace('#', '').padStart(6, '0').slice(0, 6);
    const leftHex = normalize(left);
    const rightHex = normalize(right);
    const l = {
        r: Number.parseInt(leftHex.slice(0, 2), 16),
        g: Number.parseInt(leftHex.slice(2, 4), 16),
        b: Number.parseInt(leftHex.slice(4, 6), 16),
    };
    const r = {
        r: Number.parseInt(rightHex.slice(0, 2), 16),
        g: Number.parseInt(rightHex.slice(2, 4), 16),
        b: Number.parseInt(rightHex.slice(4, 6), 16),
    };
    const blend = (a: number, b: number) => Math.round(a * (1 - weight) + b * weight);
    const toHex = (value: number) => value.toString(16).padStart(2, '0');
    return `#${toHex(blend(l.r, r.r))}${toHex(blend(l.g, r.g))}${toHex(blend(l.b, r.b))}`;
}
