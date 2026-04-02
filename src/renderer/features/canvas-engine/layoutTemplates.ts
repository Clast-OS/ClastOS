import type { CanvasLayoutTemplateDefinition, CanvasLayoutTemplateId } from './layoutTemplateTypes';
import { emptyTemplate } from './layoutTemplateEmpty';
import { autoLayoutTemplate } from './layoutTemplateAuto';
import { tripleComboTemplateGR } from './layoutTemplateTripleComboGR';
import { tripleComboTemplateDN } from './layoutTemplateTripleComboDN';
import { tripleComboTemplateSonic } from './layoutTemplateTripleComboSonic';
import { resistivityStudyTemplate } from './layoutTemplateResistivityStudy';
import { sonicQcTemplate } from './layoutTemplateSonicQc';

export type { CanvasLayoutTemplateId, CanvasLayoutTemplateDefinition, CurveSelector, TrackTemplateDefinition, PanelTemplateDefinition } from './layoutTemplateTypes';

export const CANVAS_LAYOUT_TEMPLATES: Record<CanvasLayoutTemplateId, CanvasLayoutTemplateDefinition> = {
    empty: emptyTemplate,
    auto_layout: autoLayoutTemplate,
    triple_combo_gr: tripleComboTemplateGR,
    triple_combo_dn: tripleComboTemplateDN,
    triple_combo_sonic: tripleComboTemplateSonic,
    resistivity_study: resistivityStudyTemplate,
    sonic_qc: sonicQcTemplate,
};
