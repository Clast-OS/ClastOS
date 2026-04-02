import type { TrackHeaderTemplate } from '../models';
import type { HeaderTemplateConfig } from './headerTemplateConfig';

export const HEADER_TEMPLATES: Record<TrackHeaderTemplate, HeaderTemplateConfig> = {
    classic: {
        rowStart: 22,
        rowHeight: 28,
        showLiveValue: true,
        showBadges: true,
    },
    compact: {
        rowStart: 22,
        rowHeight: 24,
        showLiveValue: true,
        showBadges: true,
    },
};
