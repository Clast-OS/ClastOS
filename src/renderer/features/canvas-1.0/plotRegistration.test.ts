import { describe, expect, it } from 'vitest';

import { Canvas1Plot } from './plotRegistration';
import { DEFAULT_CANVAS1_CONFIG, parseCanvas1Config } from './types';

describe('Canvas1Plot registration', () => {
  it('registers beside the classic canvas without colliding', () => {
    expect(Canvas1Plot.type).toBe('canvas_1_0');
    expect(Canvas1Plot.type).not.toBe('well_canvas');
    expect(Canvas1Plot.menuGroup).toBe('Logs');
  });

  it('round-trips config through serialize', () => {
    const config = { canvasId: 'abc-123' };
    expect(Canvas1Plot.deserialize(Canvas1Plot.serialize(config))).toEqual(config);
  });

  it('agent describeState never throws on empty config', () => {
    expect(() => Canvas1Plot.agent.describeState({})).not.toThrow();
  });
});

describe('parseCanvas1Config', () => {
  it('accepts the default and string ids, rejects the rest', () => {
    expect(parseCanvas1Config(undefined)).toEqual(DEFAULT_CANVAS1_CONFIG);
    expect(parseCanvas1Config({ canvasId: 'x' })).toEqual({ canvasId: 'x' });
    expect(parseCanvas1Config({ canvasId: 42 })).toEqual(DEFAULT_CANVAS1_CONFIG);
  });
});
