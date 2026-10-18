// Simple module-level bridge to pass a dropped file from the import wizard
// to the Capillary Pressure visualizer without re-picking the file.
let pending: { name: string; contentB64: string } | null = null;
const listeners = new Set<() => void>();

export const setPendingCapillaryUpload = (p: { name: string; contentB64: string } | null) => {
  pending = p;
  listeners.forEach((l) => l());
};

export const getPendingCapillaryUpload = () => pending;
export const clearPendingCapillaryUpload = () => { pending = null; };

export const subscribePendingCapillaryUpload = (cb: () => void) => {
  listeners.add(cb);
  return () => { listeners.delete(cb); };
};