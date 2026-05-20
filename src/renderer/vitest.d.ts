declare module 'vitest' {
    export function afterEach(fn: () => void | Promise<void>): void;
    export function beforeEach(fn: () => void | Promise<void>): void;
    export function describe(name: string, fn: () => void): void;
    export function it(name: string, fn: () => void | Promise<void>): void;
    export function it(name: string, fn: () => void | Promise<void>, timeout: number): void;
    export const vi: {
        fn<T extends (...args: any[]) => any>(impl?: T): T & { mock: { calls: unknown[][] } };
        mock(path: string, factory: () => unknown): void;
        restoreAllMocks(): void;
        useFakeTimers(): void;
        useRealTimers(): void;
        advanceTimersByTime(ms: number): void;
    };
    export function expect<T>(value: T): {
        toBe(expected: unknown): void;
        toBeCloseTo(expected: number, precision?: number): void;
        toHaveProperty(key: string, value?: unknown): void;
        toContain(expected: unknown): void;
        toBeTruthy(): void;
        toBeFalsy(): void;
        toEqual(expected: unknown): void;
        toHaveBeenCalledOnce(): void;
        toHaveBeenCalledWith(...args: unknown[]): void;
        toHaveBeenCalledTimes(count: number): void;
        not: ReturnType<typeof expect>;
    };
}
