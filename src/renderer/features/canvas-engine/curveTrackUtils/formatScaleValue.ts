export const formatScaleValue = (value: number): string => {
    if (!Number.isFinite(value)) {
        return '-';
    }

    if (Math.abs(value) >= 100) {
        return value.toFixed(0);
    }

    if (Math.abs(value) >= 10) {
        return value.toFixed(1);
    }

    return value.toFixed(2).replace(/0+$/, '').replace(/\.$/, '');
};
