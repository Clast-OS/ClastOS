import { useEffect, useState, type FC } from 'react';
import type { TabNode } from 'flexlayout-react';
import type { PlotComponentProps } from '../plots/types';
import { useWellCanvasBootstrap } from './useWellCanvasBootstrap';
import { useWellCanvasSession } from './useWellCanvasSession';
import { useWellCanvasTabSelection } from './useWellCanvasTabSelection';
import { WellCanvasEmptyState } from './WellCanvasEmptyState';
import { WellCanvasMainLayout } from './WellCanvasMainLayout';

const WellCanvasView: FC<PlotComponentProps & { isVisible?: boolean; layoutNode?: TabNode }> = ({ documentId, config, onConfigChange, isVisible = true, layoutNode }) => {
    const boot = useWellCanvasBootstrap({ documentId, config, onConfigChange });
    const [visible, setVisible] = useState(isVisible);
    useEffect(() => setVisible(isVisible), [isVisible]);
    useEffect(() => {
        if (!layoutNode) return;
        let visibilityTimer: ReturnType<typeof setTimeout> | null = null;
        layoutNode.setEventListener('visibility', ({ visible: nextVisible }: { visible: boolean }) => {
            if (visibilityTimer) clearTimeout(visibilityTimer);
            visibilityTimer = setTimeout(() => setVisible(nextVisible), 0);
        });
        layoutNode.setEventListener('resize', () => {
            requestAnimationFrame(() => {
                if (layoutNode.isVisible()) boot.engineRef.current?.setRenderingEnabled(true);
            });
        });
        return () => {
            if (visibilityTimer) clearTimeout(visibilityTimer);
            layoutNode.removeEventListener('visibility');
            layoutNode.removeEventListener('resize');
        };
    }, [boot.engineRef, layoutNode]);
    const session = useWellCanvasSession(boot, visible);
    useWellCanvasTabSelection(documentId);
    if (!boot.canvasId) return <WellCanvasEmptyState {...session.emptyDropProps} />;
    return <WellCanvasMainLayout viewport={session.viewport} overlay={session.overlay} />;
};

export default WellCanvasView;
