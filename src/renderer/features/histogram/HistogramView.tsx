import { useEffect, useRef } from 'react';

import { usePlotInstance } from '../../hooks/usePlotInstance';
import type { PlotComponentProps } from '../../plots/types';
import { cloneHistogramConfig } from './histogramConfig';
import { usePropertiesStore } from '../../stores/propertiesStore';
import { useHistogramStore } from './histogramStore';
import { HistogramArea } from './components/HistogramArea';
import type { HistogramConfig } from './types';

type HistogramViewProps = PlotComponentProps & { isVisible?: boolean };

export default function HistogramView(props: HistogramViewProps) {
  const { documentId } = props;
  const { instance, updateInstance } = usePlotInstance(props, 'histogram');
  const bootstrappedRef = useRef(false);
  const skipSyncRef = useRef(false);
  const wasVisibleRef = useRef(false);
  const initDocument = useHistogramStore((state) => state.initDocument);
  const replaceConfig = useHistogramStore((state) => state.replaceConfig);
  const fetchData = useHistogramStore((state) => state.fetchData);
  const setPropertiesContext = usePropertiesStore((state) => state.setContext);
  const document = useHistogramStore((state) => state.documents[documentId]);
  const config = document?.config ?? null;
  const configJson = JSON.stringify(config);

  useEffect(() => {
    const isVisible = props.isVisible ?? true;
    if (isVisible && !wasVisibleRef.current) {
      setPropertiesContext({ type: 'histogram_document', documentId });
    }
    wasVisibleRef.current = isVisible;
  }, [documentId, props.isVisible, setPropertiesContext]);

  useEffect(() => {
    initDocument(documentId, props.config as Partial<HistogramConfig>);
  }, [documentId, initDocument, props.config]);

  useEffect(() => {
    if (!instance || bootstrappedRef.current) return;
    if (instance.config) {
      skipSyncRef.current = true;
      replaceConfig(documentId, instance.config as Partial<HistogramConfig>);
    }
    bootstrappedRef.current = true;
  }, [documentId, instance, replaceConfig]);

  useEffect(() => {
    if (!instance || !bootstrappedRef.current || !config) return;
    if (skipSyncRef.current) {
      skipSyncRef.current = false;
      return;
    }
    if (JSON.stringify(instance.config ?? {}) === configJson) return;
    updateInstance({ config: cloneHistogramConfig(config) });
  }, [config, configJson, instance, updateInstance]);

  useEffect(() => {
    if (!config || !config.curve || config.datasets.length === 0 || document?.data || document?.loading) return;
    void fetchData(documentId, { silent: true });
  }, [config, document?.data, document?.loading, documentId, fetchData]);

  return <div
    className="flex h-full w-full overflow-hidden"
    onFocusCapture={() => setPropertiesContext({ type: 'histogram_document', documentId })}
    onPointerDownCapture={() => setPropertiesContext({ type: 'histogram_document', documentId })}
  >
    <HistogramArea documentId={documentId} />
  </div>;
}
