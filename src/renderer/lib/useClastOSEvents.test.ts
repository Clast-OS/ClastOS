import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest'
import { createEventSubscription } from './useClastOSEvents'

type SubCb = (type: string, payload: unknown) => void;
type SubscribeFn = (cb: SubCb) => () => void;

describe('createEventSubscription', () => {
    beforeEach(() => {
        vi.useFakeTimers()
    })
    afterEach(() => {
        vi.useRealTimers()
    })

    it('registers callback on subscribe and returns cleanup', () => {
        const unsub = vi.fn()
        const subscribe = vi.fn(() => unsub) as unknown as SubscribeFn
        const callback = vi.fn()

        const cleanup = createEventSubscription(subscribe, callback)
        expect(subscribe).toHaveBeenCalledOnce()

        const registeredCb = (subscribe as ReturnType<typeof vi.fn>).mock
            .calls[0][0] as SubCb
        registeredCb('project-structure-changed', { foo: 1 })
        vi.advanceTimersByTime(100)
        expect(callback).toHaveBeenCalledWith('project-structure-changed', { foo: 1 })

        cleanup()
        expect(unsub).toHaveBeenCalledOnce()
    })

    it('returns noop cleanup when subscribe is undefined', () => {
        const cleanup = createEventSubscription(undefined, vi.fn())
        expect(typeof cleanup).toBe('function')
        expect(() => cleanup()).not.toThrow()
    })

    it('debounces same-type events within 100ms', () => {
        const subscribe = vi.fn(() => vi.fn()) as unknown as SubscribeFn
        const callback = vi.fn()
        createEventSubscription(subscribe, callback)

        const registeredCb = (subscribe as ReturnType<typeof vi.fn>).mock
            .calls[0][0] as SubCb
        registeredCb('curve-data-produced', {})
        registeredCb('curve-data-produced', {})
        registeredCb('curve-data-produced', {})

        vi.advanceTimersByTime(99)
        expect(callback).not.toHaveBeenCalled()

        vi.advanceTimersByTime(1)
        expect(callback).toHaveBeenCalledTimes(1)
    })

    it('delivers distinct event types as separate calls', () => {
        const subscribe = vi.fn(() => vi.fn()) as unknown as SubscribeFn
        const callback = vi.fn()
        createEventSubscription(subscribe, callback)

        const registeredCb = (subscribe as ReturnType<typeof vi.fn>).mock
            .calls[0][0] as SubCb
        registeredCb('curve-data-produced', {})
        registeredCb('project-structure-changed', {})
        registeredCb('db-cleaned', {})

        vi.advanceTimersByTime(100)
        expect(callback).toHaveBeenCalledTimes(3)
    })
})