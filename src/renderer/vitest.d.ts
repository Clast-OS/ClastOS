declare module 'vitest' {
    export function describe(name: string, fn: () => void): void;
    export function it(name: string, fn: () => void | Promise<void>): void;
    export function expect<T>(value: T): {
        toBe(expected: unknown): void;
        toBeCloseTo(expected: number, precision?: number): void;
        toHaveProperty(key: string, value?: unknown): void;
        toContain(expected: unknown): void;
        toBeTruthy(): void;
        toBeFalsy(): void;
        toEqual(expected: unknown): void;
    };
}
