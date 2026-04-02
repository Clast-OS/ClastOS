export const isInvalidSample = (value: number | null | undefined) =>
    value === null
    || value === undefined
    || Number.isNaN(value)
    || value === -9999
    || value === -999.25;
