import { useEffect, useMemo, useRef, useState } from 'react';

import { fetchBackendJson } from '../../../lib/backendClient';
import { useProjectStore } from '../../../shared/stores/projectStore';

import type { ResolveCurveMatch } from './CurveSearchSelect.types';

export function useCurveSearch(open: boolean, wellIds: string[], datasetIds: string[], close: () => void) {
  const [loading, setLoading] = useState(false), [query, setQuery] = useState(''), [results, setResults] = useState<ResolveCurveMatch[]>([]);
  const containerRef = useRef<HTMLDivElement>(null);
  const wells = useProjectStore((s) => s.wells);
  const projectWellIds = useMemo(() => wells.map((well) => well.well_id), [wells]);
  const scopedWellIds = useMemo(() => wellIds.length > 0 ? wellIds : projectWellIds, [projectWellIds, wellIds]);
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => containerRef.current && !containerRef.current.contains(event.target as Node) && close();
    if (open) document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [close, open]);
  useEffect(() => {
    if (!open || scopedWellIds.length === 0) {
      setResults((current) => current.length === 0 ? current : []);
      setLoading(false);
      return;
    }
    let active = true; setLoading(true);
    const timeout = window.setTimeout(async () => {
      try {
        const response = await fetchBackendJson<{ matches: ResolveCurveMatch[] }>('/crossplot/resolve-curve', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ well_ids: scopedWellIds, dataset_ids: datasetIds, term: query }) });
        if (active) setResults(response.matches || []);
      } catch {
        if (active) setResults([]);
      } finally {
        if (active) setLoading(false);
      }
    }, query.trim().length === 0 ? 50 : 200);
    return () => { active = false; window.clearTimeout(timeout); };
  }, [datasetIds, open, query, scopedWellIds]);
  const grouped = useMemo(() => results.reduce<Record<string, ResolveCurveMatch[]>>((acc, match) => ({ ...acc, [match.well_name]: [...(acc[match.well_name] || []), match] }), {}), [results]);
  return { containerRef, grouped, loading, query, results, setQuery };
}
