export const formatLiveValue = (value: number): string => {
    if (!Number.isFinite(value)) {
        return '-';
    }

    if (Math.abs(value) >= 100) {
        return value.toFixed(1);
    }

    return value.toFixed(2);
};
