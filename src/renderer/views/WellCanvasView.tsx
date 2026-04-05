import type { FC } from 'react';
import type { PlotComponentProps } from '../plots/types';
import { useWellCanvasBootstrap } from './useWellCanvasBootstrap';
import { useWellCanvasSession } from './useWellCanvasSession';
import { WellCanvasEmptyState } from './WellCanvasEmptyState';
import { WellCanvasMainLayout } from './WellCanvasMainLayout';

const WellCanvasView: FC<PlotComponentProps & { isVisible?: boolean }> = ({ documentId, config, onConfigChange, isVisible = true }) => {
    const boot = useWellCanvasBootstrap({ documentId, config, onConfigChange });
    const session = useWellCanvasSession(boot, isVisible);
    if (!boot.canvasId) return <WellCanvasEmptyState {...session.emptyDropProps} />;
    return <WellCanvasMainLayout viewport={session.viewport} overlay={session.overlay} />;
};

export default WellCanvasView;
