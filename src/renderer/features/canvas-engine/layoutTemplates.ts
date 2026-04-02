import type { CanvasLayoutTemplateDefinition, CanvasLayoutTemplateId } from './layoutTemplateTypes';
import { emptyTemplate } from './layoutTemplateEmpty';
import { autoLayoutTemplate } from './layoutTemplateAuto';
import { tripleComboTemplate } from './layoutTemplateTripleCombo';
import { resistivityStudyTemplate } from './layoutTemplateResistivityStudy';
import { sonicQcTemplate } from './layoutTemplateSonicQc';

export type { CanvasLayoutTemplateId, CanvasLayoutTemplateDefinition, CurveSelector, TrackTemplateDefinition, PanelTemplateDefinition } from './layoutTemplateTypes';

export const CANVAS_LAYOUT_TEMPLATES: Record<CanvasLayoutTemplateId, CanvasLayoutTemplateDefinition> = {
    empty: emptyTemplate,
    auto_layout: autoLayoutTemplate,
    triple_combo: tripleComboTemplate,
    resistivity_study: resistivityStudyTemplate,
    sonic_qc: sonicQcTemplate,
};
