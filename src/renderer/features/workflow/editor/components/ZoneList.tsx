import { Check, X } from 'lucide-react'
import type { AnnotatedZone } from '../contracts/scopeV1'

interface Props {
  zones: AnnotatedZone[];
  selected: string[];
  onToggle: (zoneId: string) => void;
  showNonMatching: boolean;
}

export function ZoneList({ zones, selected, onToggle, showNonMatching }: Props) {
  const visible = showNonMatching ? zones : zones.filter(z => z.satisfies_requirement)

  return (
    <div className="max-h-48 overflow-y-auto divide-y divide-slate-800/50">
      {visible.map(zone => (
        <div
          key={zone.zone_id}
          onClick={() => onToggle(zone.zone_id)}
          className={`flex items-center gap-2 p-1.5 hover:bg-slate-800/30 cursor-pointer group ${
            !zone.satisfies_requirement ? 'opacity-50' : ''
          }`}
        >
          <div className={`flex h-3 w-3 items-center justify-center rounded border transition-colors ${
            selected.includes(zone.zone_id)
              ? 'bg-blue-500 border-blue-500 text-white'
              : 'border-slate-700 group-hover:border-slate-500'
          }`}>
            {selected.includes(zone.zone_id) && <Check size={10} strokeWidth={4} />}
          </div>
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-1.5">
              <span className="text-[10px] text-slate-300 truncate font-medium">
                {zone.zone_name}
              </span>
              {zone.satisfies_requirement ? (
                <div className="flex h-3 w-3 items-center justify-center rounded-full bg-green-500/10 text-green-500 border border-green-500/20">
                  <Check size={8} strokeWidth={4} />
                </div>
              ) : (
                <div className="flex h-3 w-3 items-center justify-center rounded-full bg-slate-800 text-slate-600">
                  <X size={8} strokeWidth={4} />
                </div>
              )}
            </div>
            <p className="text-[9px] text-slate-500">
              {zone.top_md} – {zone.base_md} m · {zone.overlapping_curve_ids.length} overlaps
            </p>
          </div>
        </div>
      ))}
      {visible.length === 0 && (
        <div className="p-4 text-center">
          <p className="text-[10px] text-slate-600 italic">No zones to display.</p>
        </div>
      )}
    </div>
  )
}
