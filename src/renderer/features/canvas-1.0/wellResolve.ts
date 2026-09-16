import { useProjectStore } from '../../shared/stores/projectStore';
import { useCanvasStore } from '../../stores/canvasStore';

export interface ResolvedWell {
  wellId: string;
  wellName: string;
}

/**
 * The obvious well with zero questions asked: the well the user is already
 * working on (classic canvas active well), else the only well in the
 * project. Null means "ask" — the last resort, not the default.
 */
export function resolveDefaultWell(): ResolvedWell | null {
  const classic = useCanvasStore.getState();
  if (classic.activeWellId) {
    return { wellId: classic.activeWellId, wellName: classic.activeWellName ?? classic.activeWellId };
  }
  const wells = useProjectStore.getState().wells;
  if (wells.length === 1 && wells[0]) {
    return { wellId: wells[0].well_id, wellName: wells[0].well_name };
  }
  return null;
}
