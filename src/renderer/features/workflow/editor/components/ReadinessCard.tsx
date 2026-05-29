import { CheckCircle2, AlertTriangle, XCircle, ArrowRight } from 'lucide-react'
import type { ScopeReadiness } from '../contracts/scopeV1'
import { READINESS_CATALOG } from '../contracts/readinessCodes'

interface Props {
  readiness: ScopeReadiness;
  onPass: () => void;
  isPassing: boolean;
  targetLabel?: string | null;
}

export function ReadinessCard({ readiness, onPass, isPassing, targetLabel }: Props) {
  const { status, blockers, warnings } = readiness;
  const target = targetLabel?.trim() || 'connected node';

  return (
    <div className={`rounded-lg border p-3 flex flex-col gap-3 transition-colors ${
      status === 'ready' ? 'bg-green-500/5 border-green-500/20' :
      status === 'warning' ? 'bg-amber-500/5 border-amber-500/20' :
      'bg-red-500/5 border-red-500/20'
    }`}>
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          {status === 'ready' && <CheckCircle2 size={16} className="text-green-500" />}
          {status === 'warning' && <AlertTriangle size={16} className="text-amber-500" />}
          {status === 'blocked' && <XCircle size={16} className="text-red-500" />}
          <span className={`text-xs font-bold uppercase tracking-wide ${
            status === 'ready' ? 'text-green-500' :
            status === 'warning' ? 'text-amber-500' :
            'text-red-500'
          }`}>
            {status === 'ready' ? `Ready for ${target}` :
             status === 'warning' ? 'Ready with Warnings' :
             'Blocked'}
          </span>
        </div>
      </div>

      {(blockers.length > 0 || warnings.length > 0) && (
        <div className="flex flex-col gap-1.5">
          {blockers.map((code) => (
            <div key={code} className="flex gap-2">
              <div className="mt-1 h-1 w-1 rounded-full bg-red-500 shrink-0" />
              <p className="text-[10px] text-red-400/80 leading-relaxed">
                {READINESS_CATALOG[code]?.messageTemplate || code}
              </p>
            </div>
          ))}
          {warnings.map((code) => (
            <div key={code} className="flex gap-2">
              <div className="mt-1 h-1 w-1 rounded-full bg-amber-500 shrink-0" />
              <p className="text-[10px] text-amber-400/80 leading-relaxed">
                {READINESS_CATALOG[code]?.messageTemplate || code}
              </p>
            </div>
          ))}
        </div>
      )}

      <button
        disabled={status === 'blocked' || isPassing}
        onClick={onPass}
        className={`flex items-center justify-center gap-2 w-full py-2 rounded font-bold text-xs transition-all ${
          status === 'blocked'
            ? 'bg-slate-800 text-slate-600 cursor-not-allowed'
            : 'bg-blue-600 text-white hover:bg-blue-500 shadow-lg shadow-blue-900/20'
        }`}
      >
        {isPassing ? 'Processing...' : `Pass to ${target}`}
        {!isPassing && <ArrowRight size={14} />}
      </button>
    </div>
  );
}
