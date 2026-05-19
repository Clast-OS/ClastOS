import { render } from '@testing-library/react'
import { act } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import WellCanvasView from './WellCanvasView'

const boot = { canvasId: 'canvas-1', engineRef: { current: { setRenderingEnabled: vi.fn() } } }
const sessionCalls: Array<[unknown, boolean]> = []
vi.mock('./useWellCanvasBootstrap', () => ({ useWellCanvasBootstrap: () => boot }))
vi.mock('./useWellCanvasSession', () => ({
    useWellCanvasSession: (bootArg: unknown, visible: boolean) => {
        sessionCalls.push([bootArg, visible])
        return { emptyDropProps: {}, viewport: {} as never, overlay: {} as never }
    },
}))
vi.mock('./WellCanvasMainLayout', () => ({ WellCanvasMainLayout: () => <div>canvas</div> }))
vi.mock('./WellCanvasEmptyState', () => ({ WellCanvasEmptyState: () => <div>empty</div> }))

describe('WellCanvasView', () => {
    afterEach(() => {
        vi.useRealTimers()
    })

    it('tracks dock visibility changes', () => {
        vi.useFakeTimers()
        sessionCalls.length = 0
        const listeners = new Map<string, (payload: { visible: boolean }) => void>()
        const node = {
            isVisible: () => true,
            setEventListener: (name: string, cb: (payload: { visible: boolean }) => void) => listeners.set(name, cb),
            removeEventListener: (name: string) => listeners.delete(name),
        }

        render(<WellCanvasView documentId="doc-1" config={{}} onConfigChange={() => {}} layoutNode={node as never} isVisible />)
        expect(sessionCalls[sessionCalls.length - 1]).toEqual([boot, true])
        act(() => listeners.get('visibility')?.({ visible: false }))
        expect(sessionCalls[sessionCalls.length - 1]).toEqual([boot, true])
        act(() => vi.advanceTimersByTime(0))
        expect(sessionCalls[sessionCalls.length - 1]).toEqual([boot, false])
    })
})
