// @vitest-environment jsdom
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, expect, it } from 'vitest';

import { WellPicker } from './WellPicker';

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

afterEach(() => { document.body.innerHTML = ''; });

it('renders a safe empty state when well arrays are missing', async () => {
  const host = document.createElement('div');
  const root = createRoot(host);

  await act(async () => root.render(
    <WellPicker activeDatasets={0} addWell={() => {}} availableWells={undefined} wells={undefined} />,
  ));

  expect(host.textContent).toContain('No project open. Open a project first.');
  await act(async () => root.unmount());
});
