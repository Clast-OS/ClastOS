import { describe, expect, it, vi } from 'vitest';
import { handleWheel, type InteractionHandlers } from './canvasHandleWheel';
import type { CanvasDocument } from './models';

function canvasDoc(): CanvasDocument {
  return {
    panels: [{ panelId: 'panel-1', viewport: { depthFrom: 1000, depthTo: 2000 } }],
  } as unknown as CanvasDocument;
}

function wheelEvent(overrides: Partial<WheelEvent> = {}): WheelEvent {
  const event = {
    deltaX: 0,
    deltaY: 100,
    ctrlKey: false,
    metaKey: false,
    clientX: 200,
    clientY: 300,
    preventDefault: vi.fn(),
    target: { getBoundingClientRect: () => ({ top: 0, left: 0 }) },
    ...overrides,
  } as unknown as WheelEvent;
  return event;
}

function handlers() {
  const onViewportChange = vi.fn((_panelId: string, _viewport: { depthFrom: number; depthTo: number }) => undefined);
  return { hooks: { onViewportChange } satisfies InteractionHandlers, onViewportChange };
}

describe('canvasHandleWheel', () => {
  it('pans depth on a vertical wheel gesture', () => {
    const event = wheelEvent();
    const { hooks, onViewportChange } = handlers();

    handleWheel(event, canvasDoc(), 800, hooks);

    expect(event.preventDefault).toHaveBeenCalledOnce();
    expect(hooks.onViewportChange).toHaveBeenCalledOnce();
    const viewport = onViewportChange.mock.calls[0]?.[1] as { depthFrom: number; depthTo: number };
    expect(viewport.depthFrom).toBeGreaterThan(1000);
    expect(viewport.depthTo).toBeGreaterThan(2000);
  });

  it('lets horizontal-dominant gestures through to the native track scroller', () => {
    const event = wheelEvent({ deltaX: 120, deltaY: 20 });
    const { hooks } = handlers();

    handleWheel(event, canvasDoc(), 800, hooks);

    expect(event.preventDefault).not.toHaveBeenCalled();
    expect(hooks.onViewportChange).not.toHaveBeenCalled();
  });

  it('lets shift+wheel (browser horizontal scroll) through', () => {
    const event = wheelEvent({ deltaX: -100, deltaY: 0, shiftKey: true });
    const { hooks } = handlers();

    handleWheel(event, canvasDoc(), 800, hooks);

    expect(event.preventDefault).not.toHaveBeenCalled();
    expect(hooks.onViewportChange).not.toHaveBeenCalled();
  });

  it('still zooms on ctrl+wheel', () => {
    const event = wheelEvent({ deltaY: -100, ctrlKey: true });
    const { hooks, onViewportChange } = handlers();

    handleWheel(event, canvasDoc(), 800, hooks);

    expect(event.preventDefault).toHaveBeenCalledOnce();
    const viewport = onViewportChange.mock.calls[0]?.[1] as { depthFrom: number; depthTo: number };
    expect(viewport.depthTo - viewport.depthFrom).toBeLessThan(1000);
  });

  it('does nothing without a viewport', () => {
    const event = wheelEvent();
    const { hooks } = handlers();

    handleWheel(event, null, 800, hooks);

    expect(event.preventDefault).not.toHaveBeenCalled();
    expect(hooks.onViewportChange).not.toHaveBeenCalled();
  });
});
