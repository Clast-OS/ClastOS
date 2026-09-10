export interface HistogramCanvasLayout {
  width: number;
  height: number;
  top: number;
  bottom: number;
  left: number;
  right: number;
  frameInsetX: number;
  frameTop: number;
  frameBottomInset: number;
}

export function getHistogramCanvasLayout(): HistogramCanvasLayout {
  return {
    width: 1100,
    height: 620,
    top: 64,
    bottom: 90,
    left: 72,
    right: 72,
    frameInsetX: 18,
    frameTop: 46,
    frameBottomInset: 72,
  };
}
