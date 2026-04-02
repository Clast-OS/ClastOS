import { useState, useRef, useEffect } from 'react';
import { useShallow } from 'zustand/react/shallow';
import { useProjectStore } from '../shared/stores/projectStore';
import type { Well } from '../features/project-browser/types';

export function useProjectBrowserState() {
  const { wells, refreshProjectBrowser, activeProject } = useProjectStore(
    useShallow((s) => ({ wells: s.wells, refreshProjectBrowser: s.refreshProjectBrowser, activeProject: s.activeProject }))
  );
  const projectUnit = activeProject?.unit_system ?? 'm';
  const [loading, setLoading] = useState(false);
  const [expandedNodes, setExpandedNodes] = useState<Record<string, boolean>>({});
  const [selectedNode, setSelectedNode] = useState<string | null>(null);
  const curveMetaCacheRef = useRef<Record<string, any[]>>({});

  useEffect(() => {
    if (wells.length > 0 && Object.keys(expandedNodes).length === 0) {
      const initial: Record<string, boolean> = {};
      wells.forEach((well: Well) => {
        initial[`well-${well.well_id}`] = true;
        well.datasets.forEach((ds) => { initial[`dataset-${ds.id}`] = true; });
        initial[`canvas-folder-${well.well_id}`] = true;
      });
      setExpandedNodes(initial);
    }
  }, [wells]);

  useEffect(() => {
    if (activeProject && wells.length === 0) {
      setLoading(true);
      refreshProjectBrowser().finally(() => setLoading(false));
    }
  }, [activeProject]);

  return { wells, activeProject, projectUnit, loading, expandedNodes, selectedNode, curveMetaCacheRef, setExpandedNodes, setSelectedNode, refreshProjectBrowser };
}
