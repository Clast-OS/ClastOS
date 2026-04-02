import type { TrackHeaderTemplate } from './models';

export type CanvasLayoutTemplateId =
    | 'empty'
    | 'auto_layout'
    | 'triple_combo_gr'
    | 'triple_combo_dn'
    | 'triple_combo_sonic'
    | 'resistivity_study'
    | 'sonic_qc';

export interface CurveSelector {
    mnemonics?: string[];
    quantityTypes?: string[];
}

export interface TrackTemplateDefinition {
    label: string;
    headerTemplate?: TrackHeaderTemplate;
    selectors: CurveSelector[];
}

export interface PanelTemplateDefinition {
    name: string;
    tracks: TrackTemplateDefinition[];
}

export interface CanvasLayoutTemplateDefinition {
    id: CanvasLayoutTemplateId;
    label: string;
    description: string;
    requiresWell: boolean;
    panels: PanelTemplateDefinition[];
}
