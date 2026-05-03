import type { AutoLayoutResult } from './projectSettingsTypes';
import { AutoLayoutTrackRow } from './AutoLayoutTrackRow';

interface AutoLayoutResultsProps {
    result: AutoLayoutResult;
}

export function AutoLayoutResults({ result }: AutoLayoutResultsProps) {
    return (
        <div className="space-y-4 font-jetbrains text-sm text-text-primary">
            {result.panels.map((panel, panelIndex) => (
                <div key={`${panel.overlay_group}-${panelIndex}`} className="bg-base border border-borderColor rounded-[6px] p-4">
                    <div className="text-white mb-3">Panel {panelIndex + 1}: {panel.panel_name}</div>
                    <div className="space-y-2 pl-4 border-l border-borderColor">
                        {panel.tracks.map((track) => (
                            <AutoLayoutTrackRow key={track.curve_id} track={track} />
                        ))}
                    </div>
                </div>
            ))}

            <div className="bg-base border border-borderColor rounded-[6px] p-4">
                <div className="text-white mb-3">Unassigned</div>
                {result.unassigned.length > 0 ? (
                    <div className="space-y-2 pl-4 border-l border-borderColor">
                        {result.unassigned.map((track) => (
                            <AutoLayoutTrackRow key={track.curve_id} track={track} />
                        ))}
                    </div>
                ) : (
                    <div className="text-text-secondary">None</div>
                )}
            </div>
        </div>
    );
}
