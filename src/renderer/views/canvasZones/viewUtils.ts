import type { ZoneTrackView } from './types';

const getTrackView = (trackId: string | null, views: ZoneTrackView[]) => trackId ? views.find((view) => view.track.trackId === trackId) ?? null : null;
const toBodyY = (view: ZoneTrackView, md: number) => (md - view.depthFrom) * view.pixelsPerUnit;
const toDepth = (view: ZoneTrackView, localY: number) => view.depthFrom + localY / Math.max(view.pixelsPerUnit, Number.MIN_VALUE);
const clampDepth = (view: ZoneTrackView, md: number) => Math.min(Math.max(md, view.depthFrom), view.depthTo);
const formatDepth = (md: number) => `MD ${md.toFixed(2)}`;

export const zoneViewMath = { getTrackView, toBodyY, toDepth, clampDepth, formatDepth };
