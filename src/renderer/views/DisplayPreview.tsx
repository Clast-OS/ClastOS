import React from 'react';
import { ColorSwatch, formatScaleRange } from './devSettingsTypes';
import type { DisplayDefaultsResult } from './devSettingsTypes';

interface DisplayPreviewProps {
    displayDefaultsResult: DisplayDefaultsResult;
    mnemonicInput: string;
}

export const DisplayPreview: React.FC<DisplayPreviewProps> = ({
    displayDefaultsResult,
    mnemonicInput,
}) => (
    <div className="bg-base border border-borderColor rounded-[6px] p-4 space-y-2 font-jetbrains text-sm text-text-primary">
        <div className="font-semibold text-white">
            {mnemonicInput.trim().toUpperCase()} -&gt; {displayDefaultsResult.display_name}
        </div>
        <div className="flex items-center gap-2">
            <ColorSwatch color={displayDefaultsResult.color_hex} />
            <span>Color: {displayDefaultsResult.color_hex}</span>
        </div>
        <div>Scale: {formatScaleRange(displayDefaultsResult.scale_min, displayDefaultsResult.scale_max)} ({displayDefaultsResult.scale_type})</div>
        <div>Reversed: {displayDefaultsResult.scale_reversed ? 'Yes' : 'No'}</div>
        <div>Track width: {displayDefaultsResult.track_width}</div>
        <div>Overlay group: {displayDefaultsResult.overlay_group ?? '-'}</div>
        <div>PWLS ID: {displayDefaultsResult.pwls_property_id ?? '-'}</div>
    </div>
);
