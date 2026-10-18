import React from 'react';
interface Props { documentId: string; config: unknown; onConfigChange: (c: unknown) => void; }
const CapillaryPressureProperties: React.FC<Props> = () => (
  <div className="p-3 text-sm text-text-muted">Capillary pressure visualizer. Drop a file onto the window or use the file picker to load data.</div>
);
export default CapillaryPressureProperties;