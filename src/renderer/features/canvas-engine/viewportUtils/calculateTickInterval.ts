export const calculateTickInterval = (pixelsPerUnit: number): number => {
    if (pixelsPerUnit > 10) {
        return 1;
    }
    if (pixelsPerUnit > 1) {
        return 10;
    }
    if (pixelsPerUnit > 0.1) {
        return 100;
    }
    return 1000;
};
