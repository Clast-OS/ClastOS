import React from 'react';
import ReactDOMServer from 'react-dom/server';
import { describe, expect, it, beforeAll } from 'vitest';

import AnalysisView from './AnalysisView';

beforeAll(() => {
    if (!globalThis.crypto) {
        // @ts-expect-error - test shim
        globalThis.crypto = { randomUUID: () => 'test-id' };
    }
});

describe('AnalysisView', () => {
    it('renders analysis workspace header', () => {
        const html = ReactDOMServer.renderToString(<AnalysisView />);
        expect(html).toContain('Analysis Workspace');
    });
});
