// Loading feature type definitions

export interface LasCurveData {
    values: number[];
    quality_flags: number[];
    min: number;
    max: number;
    mean: number;
}

export interface LasCurve {
    mnemonic_original: string;
    mnemonic_standard: string;
    unit_original: string;
    description: string;
    data: LasCurveData;
}

export interface LasWellMetadata {
    WELL: string;
    UWI: string;
    COMP: string;
    FLD: string;
    CTRY: string;
    STRT: number;
    STOP: number;
    STEP: number;
    STRT_UNIT: string;
    NULL: number;
}

export interface LasParserResult {
    curves: LasCurve[];
    well_metadata: LasWellMetadata;
    null_summary: {
        declared_null_count: number;
    };
    errors: string[];
    primary_depths: number[];
}

export interface DuplicateWellInfo {
    well_id: string;
    name: string;
    date_loaded: string;
}

export interface FileAnalysis {
    parser_result: LasParserResult;
    duplicate_well?: DuplicateWellInfo;
    vault_file_path: string;
}
