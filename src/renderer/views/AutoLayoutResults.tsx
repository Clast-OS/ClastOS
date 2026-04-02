import type { AutoLayoutResult } from './projectSettingsTypes';
import { AutoLayoutTrackRow } from './AutoLayoutTrackRow';

interface AutoLayoutResultsProps {
    result: AutoLayoutResult;
}

export function AutoLayoutResults({ result }: AutoLayoutResultsProps) {
    return (
        <div className="space-y-4 font-jetbrains text-sm text-[#E5E7EB]">
            {result.panels.map((panel, panelIndex) => (
                <div key={`${panel.overlay_group}-${panelIndex}`} className="bg-[#0D1117] border border-[#2D3748] rounded-[6px] p-4">
                    <div className="text-white mb-3">Panel {panelIndex + 1}: {panel.panel_name}</div>
                    <div className="space-y-2 pl-4 border-l border-[#2D3748]">
                        {panel.tracks.map((track) => (
                            <AutoLayoutTrackRow key={track.curve_id} track={track} />
                        ))}
                    </div>
                </div>
            ))}

            <div className="bg-[#0D1117] border border-[#2D3748] rounded-[6px] p-4">
                <div className="text-white mb-3">Unassigned</div>
                {result.unassigned.length > 0 ? (
                    <div className="space-y-2 pl-4 border-l border-[#2D3748]">
                        {result.unassigned.map((track) => (
                            <AutoLayoutTrackRow key={track.curve_id} track={track} />
                        ))}
                    </div>
                ) : (
                    <div className="text-[#94A3B8]">None</div>
                )}
            </div>
        </div>
    );
}
