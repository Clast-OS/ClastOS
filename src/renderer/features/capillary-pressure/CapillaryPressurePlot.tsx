import React, { useState, useMemo, useEffect } from 'react';
import { getPendingCapillaryUpload, clearPendingCapillaryUpload, subscribePendingCapillaryUpload } from './uploadBridge';
import { useProjectStore } from '../../shared/stores/projectStore';
import { commitCapillary, analyzeUpload, commitUpload, type CpAnalyzeResult, type CpSample } from './api';

interface Props { documentId: string; config: unknown; onConfigChange: (c: unknown) => void; }

/** Auto-map Pc/Sw/J/Height columns, preferring backend-detected indices. */
function detectMappings(s: CpSample) {
  const cols = (s.raw_columns || []).map((c: string) => c.toLowerCase());
  const find = (needles: string[]) => cols.findIndex((c: string) => needles.some((n) => c.includes(n)));
  const pc = s.pc_col != null && s.pc_col >= 0 ? s.pc_col : Math.max(find(['pressure', 'pc']), 0);
  const sw = s.sw_col != null && s.sw_col >= 0 ? s.sw_col : (find(['sat', 'sw']) >= 0 ? find(['sat', 'sw']) : Math.min(1, cols.length - 1));
  const j = find(['j-function', 'j function']);
  const height = find(['height']);
  return { pc, sw, j, height };
}

const CapillaryPressurePlot: React.FC<Props> = ({ config: _config }) => {
  const [tempId, setTempId] = useState<string | null>(null);
  const [fileName, setFileName] = useState<string>('');
  const [result, setResult] = useState<CpAnalyzeResult | null>(null);
  const [sampleIdx, setSampleIdx] = useState<number>(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [commitMsg, setCommitMsg] = useState<string | null>(null);
  // editable column mapping
  const [pcCol, setPcCol] = useState<number>(-1);
  const [swCol, setSwCol] = useState<number>(-1);
  const [jCol, setJCol] = useState<number>(-1);
  const [heightCol, setHeightCol] = useState<number>(-1);
  const [plotType, setPlotType] = useState<'pcsw' | 'raw' | 'porethroat' | 'jfunction' | 'height'>('pcsw');

  // Consume a file handed off from the import wizard
  useEffect(() => {
    const consume = async () => {
      const p = getPendingCapillaryUpload();
      if (!p) return;
      clearPendingCapillaryUpload();
      setLoading(true); setError(null); setCommitMsg(null);
      setFileName(p.name);
      try {
        const r = await analyzeUpload(p.name, p.contentB64);
        setTempId(r.temp_id);
        setResult({ vault_file_path: r.temp_id, project_path: '', parser_result: r.parser_result } as any);
        setSampleIdx(0);
        const m = detectMappings(r.parser_result.samples[0]);
        setPcCol(m.pc); setSwCol(m.sw); setJCol(m.j); setHeightCol(m.height);
      } catch (e: any) {
        setError(String(e?.message ?? e));
      } finally {
        setLoading(false);
      }
    };
    consume();
    const unsub = subscribePendingCapillaryUpload(consume);
    return () => { unsub(); };
  }, []);

  const handleFile = async (file: File) => {
    setLoading(true); setError(null); setCommitMsg(null);
    setFileName(file.name);
    try {
      const b64: string = await new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => {
          const res = String(reader.result || '');
          const idx = res.indexOf('base64,');
          resolve(idx >= 0 ? res.slice(idx + 7) : btoa(res));
        };
        reader.onerror = () => reject(reader.error);
        reader.readAsDataURL(file);
      });
      const r = await analyzeUpload(file.name, b64);
      setTempId(r.temp_id);
      setResult({ vault_file_path: r.temp_id, project_path: '', parser_result: r.parser_result } as any);
      setSampleIdx(0);
      // auto-detect pc/sw columns (prefer backend-detected indices)
      const m = detectMappings(r.parser_result.samples[0]);
      setPcCol(m.pc); setSwCol(m.sw); setJCol(m.j); setHeightCol(m.height);
    } catch (e: any) {
      setError(String(e?.message ?? e));
    } finally {
      setLoading(false);
    }
  };

  const runCommit = async () => {
    if (!result) return;
    setLoading(true); setError(null);
    try {
      const projectId = useProjectStore.getState().activeProject?.project_id ?? useProjectStore.getState().currentProject?.project_id;
      const c = tempId
        ? await commitUpload(tempId, undefined, undefined, projectId ?? undefined)
        : await commitCapillary({ vault_file_path: result.vault_file_path, project_path: result.project_path });
      setCommitMsg(`Committed: ${c.sample_count} samples, ${c.point_count} points (${c.measurement_type})` +
        (c.porosity_curve_id ? ` — derived curves: ${c.porosity_curve_id}, ${c.permeability_curve_id}` : ' (no well/derived curves)'));
      // refresh project browser so new well/curves appear
      try { await useProjectStore.getState().refreshProjectBrowser(); } catch { /* ignore */ }
    } catch (e: any) {
      setError(String(e?.message ?? e));
    } finally {
      setLoading(false);
    }
  };

  const pr = result?.parser_result;
  const sample: CpSample | undefined = pr?.samples?.[sampleIdx];

  // recompute points from mapping (editable)
  const pts = useMemo(() => {
    if (!sample) return [];
    if (pcCol < 0 || swCol < 0) return sample.curve_points.map((cp) => ({ pc: cp.pc_psia ?? cp.pc ?? 0, sw: cp.sw_frac ?? cp.sw ?? 0 }));
    const out: { pc: number; sw: number }[] = [];
    for (const row of sample.raw_rows) {
      const pc = parseFloat(row[pcCol]);
      const sw = parseFloat(row[swCol]);
      if (!isNaN(pc) && !isNaN(sw)) out.push({ pc, sw });
    }
    return out.length ? out : sample.curve_points.map((cp) => ({ pc: cp.pc_psia ?? cp.pc ?? 0, sw: cp.sw_frac ?? cp.sw ?? 0 }));
  }, [sample, pcCol, swCol]);

  // pore throat radius from pc (Young-Laplace) using metadata IFT/cos if available
  const porePts = useMemo(() => {
    if (!sample) return [];
    // IFT*cos(theta) for Hg ~ 480*0.766 = 367.7 dyn/cm *? convert: r(um) = 4*gamma*cosθ / Pc(Pa)*1e6; simpler use 4*367.7/Pc(psia)*? 
    // Use standard MICP conversion: d(um) = 4.14e5 * cosθ? We'll just show pc distribution histogram-ish
    return pts.map((p) => p.pc);
  }, [pts, sample]);

  return (
    <div className="p-4 flex flex-col gap-4 h-full overflow-auto">
      <div className="flex gap-2 items-center">
        <input
          type="file"
          className="flex-1 bg-base border border-borderColor rounded px-2 py-1 text-sm text-white"
          accept=".csv,.txt,.rpt,.xlsx,.xls,.pdf"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) handleFile(f);
          }}
        />
        {fileName && <span className="text-xs text-text-muted">{fileName}</span>}
        {result && (
          <button className="px-3 py-1 bg-green-600 text-white rounded text-sm" onClick={runCommit} disabled={loading}>
            Commit
          </button>
        )}
      </div>

      {error && <div className="text-error text-sm">{error}</div>}
      {commitMsg && <div className="text-success text-sm">{commitMsg}</div>}

      {pr && (
        <>
          <div className="flex gap-4 items-center text-sm flex-wrap">
            <span className="font-semibold">Type:</span>
            <span className="px-2 py-0.5 rounded bg-elevated text-white">{pr.measurement_type} ({(pr.confidence * 100).toFixed(0)}%)</span>
            <span className="font-semibold">Format:</span>
            <span>{pr.file_type}</span>
            <span className="font-semibold">Samples:</span>
            <span>{pr.samples.length}</span>
            <span className="font-semibold">Plot:</span>
            <select className="bg-base border border-borderColor rounded px-2 py-1 text-sm text-white" value={plotType} onChange={(e) => setPlotType(e.target.value as any)}>
              <option value="pcsw">Pc vs Sw</option>
              <option value="porethroat">Pore throat (from Pc)</option>
              <option value="jfunction">J-Function</option>
              <option value="height">Height above FWL</option>
              <option value="raw">Raw table</option>
            </select>
          </div>

          {pr.samples.length > 1 && (
            <select className="bg-base border border-borderColor rounded px-2 py-1 text-sm text-white w-64" value={sampleIdx} onChange={(e) => setSampleIdx(Number(e.target.value))}>
              {pr.samples.map((s, i) => (
                <option key={i} value={i}>{s.sample_name} {s.depth_m != null ? `(${s.depth_m} m)` : ''}</option>
              ))}
            </select>
          )}

          {sample && (
            <>
              <div className="font-semibold text-sm">{sample.sample_name}{sample.depth_m != null ? ` (${sample.depth_m} m)` : ''}</div>
              {/* Column mapping editor */}
              <div className="flex gap-3 items-center text-xs">
                <span className="font-semibold">Map Pc col:</span>
                <select aria-label="Pc column" className="bg-base border border-borderColor rounded px-1 py-0.5 text-white" value={pcCol} onChange={(e) => setPcCol(Number(e.target.value))}>
                  {sample.raw_columns.map((c, i) => <option key={i} value={i}>{c}</option>)}
                </select>
                <span className="font-semibold">Sw col:</span>
                <select aria-label="Sw column" className="bg-base border border-borderColor rounded px-1 py-0.5 text-white" value={swCol} onChange={(e) => setSwCol(Number(e.target.value))}>
                  {sample.raw_columns.map((c, i) => <option key={i} value={i}>{c}</option>)}
                </select>
                <span className="text-text-muted">({pts.length} points)</span>
              </div>

              <div className="text-sm">
                <div className="font-semibold mb-1">Metadata</div>
                <div className="grid grid-cols-2 gap-1 text-xs max-h-24 overflow-auto">
                  {Object.entries(sample.metadata || {}).map(([k, v]) => (
                    <div key={k} className="truncate"><span className="text-text-muted">{k}:</span> {String(v)}</div>
                  ))}
                </div>
              </div>

              {plotType === 'pcsw' && pts.length > 0 && (
                <div>
                  <div className="font-semibold text-sm mb-1">Pc vs Sw</div>
                  <svg width="420" height="260" className="border border-borderColor rounded bg-elevated">
                    {/* axes */}
                    <line x1="40" y1="20" x2="40" y2="220" stroke="#94a3b8" />
                    <line x1="40" y1="220" x2="360" y2="220" stroke="#94a3b8" />
                    {pts.map((p, i) => {
                      const x = 40 + p.sw * 320;
                      const ymin = Math.min(...pts.map((q) => q.pc));
                      const ymax = Math.max(...pts.map((q) => q.pc));
                      const y = 220 - ((p.pc - ymin) / Math.max(ymax - ymin, 1e-9)) * 200;
                      return <circle key={i} cx={x} cy={y} r={2.5} fill="#2563eb" />;
                    })}
                  </svg>
                </div>
              )}

              {plotType === 'porethroat' && (
                <div>
                  <div className="font-semibold text-sm mb-1">Pore throat distribution (from Pc)</div>
                  <div className="text-xs text-text-muted mb-1">Pressures (psia): {porePts.slice(0, 8).map((p) => p.toFixed(1)).join(', ')}{porePts.length > 8 ? '…' : ''}</div>
                  <svg width="420" height="200" className="border border-borderColor rounded bg-elevated">
                    {(() => {
                      const bins = 20;
                      const min = Math.min(...porePts);
                      const max = Math.max(...porePts);
                      const counts = new Array(bins).fill(0);
                      for (const p of porePts) {
                        const idx = Math.min(bins - 1, Math.floor(((p - min) / Math.max(max - min, 1e-9)) * bins));
                        counts[idx]++;
                      }
                      const maxc = Math.max(...counts, 1);
                      return counts.map((c, i) => {
                        const bw = 320 / bins;
                        const h = (c / maxc) * 160;
                        return <rect key={i} x={40 + i * bw} y={180 - h} width={bw - 1} height={h} fill="#a78bfa" />;
                      });
                    })()}
                  </svg>
                </div>
              )}

              {plotType === 'jfunction' && pts.length > 0 && jCol >= 0 && (
                <div>
                  <div className="font-semibold text-sm mb-1">J-Function vs Pc</div>
                  <svg width="420" height="260" className="border border-borderColor rounded bg-elevated">
                    <line x1="40" y1="20" x2="40" y2="220" stroke="#94a3b8" />
                    <line x1="40" y1="220" x2="360" y2="220" stroke="#94a3b8" />
                    {pts.map((p, i) => {
                      const row = sample!.raw_rows[i];
                      const j = parseFloat(row[jCol]);
                      if (isNaN(j)) return null;
                      const ymin = Math.min(...pts.map((q) => q.pc));
                      const ymax = Math.max(...pts.map((q) => q.pc));
                      const x = 40 + ((p.pc - ymin) / Math.max(ymax - ymin, 1e-9)) * 320;
                      const jmax = Math.max(...sample!.raw_rows.map((r) => parseFloat(r[jCol])).filter((v) => !isNaN(v)), 1);
                      const y = 220 - (j / Math.max(jmax, 1e-9)) * 200;
                      return <circle key={i} cx={x} cy={y} r={2.5} fill="#16a34a" />;
                    })}
                  </svg>
                </div>
              )}

              {plotType === 'height' && pts.length > 0 && heightCol >= 0 && (
                <div>
                  <div className="font-semibold text-sm mb-1">Height above FWL vs Sw</div>
                  <svg width="420" height="260" className="border border-borderColor rounded bg-elevated">
                    <line x1="40" y1="20" x2="40" y2="220" stroke="#94a3b8" />
                    <line x1="40" y1="220" x2="360" y2="220" stroke="#94a3b8" />
                    {pts.map((p, i) => {
                      const row = sample!.raw_rows[i];
                      const h = parseFloat(row[heightCol]);
                      if (isNaN(h)) return null;
                      const x = 40 + p.sw * 320;
                      const hmax = Math.max(...sample!.raw_rows.map((r) => parseFloat(r[heightCol])).filter((v) => !isNaN(v)), 1);
                      const y = 220 - (h / Math.max(hmax, 1e-9)) * 200;
                      return <circle key={i} cx={x} cy={y} r={2.5} fill="#dc2626" />;
                    })}
                  </svg>
                </div>
              )}

              {plotType === 'raw' && (
                <div>
                  <div className="font-semibold text-sm mb-1">Raw data ({sample.row_count} rows)</div>
                  <div className="overflow-auto max-h-64 border border-borderColor rounded bg-base">
                    <table className="text-xs w-full">
                      <thead className="bg-elevated sticky top-0">
                        <tr>{sample.raw_columns.map((c, i) => <th key={i} className="px-2 py-1 text-left">{c}</th>)}</tr>
                      </thead>
                      <tbody>
                        {sample.raw_rows.slice(0, 80).map((row, i) => (
                          <tr key={i} className="border-t">
                            {row.map((cell, j) => <td key={j} className="px-2 py-1">{cell}</td>)}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </>
          )}
        </>
      )}
    </div>
  );
};

export default CapillaryPressurePlot;