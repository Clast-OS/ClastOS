import { useState, useEffect } from 'react';

const UNIT_PATTERNS = [
    /^ft$/i, /^m$/i, /^meters$/i, /^feet$/i, /^deg$/i, /^gapi$/i,
    /^ohmm$/i, /^us\/ft$/i, /^g\/cc$/i, /^v\/v$/i, /^%$/i, /^\s*$/,
    /^in$/i, /^psi$/i, /^bar$/i,
];
const FORM_CANDIDATES = ['formation', 'formation_name', 'formation_top', 'formation top', 'formation tops', 'top name', 'zone name', 'name', 'marker', 'horizon'];
const DEPTH_CANDIDATES = ['depth', 'md', 'tvd', 'md_m', 'md_ft', 'measured_depth', 'top_depth'];

interface Result {
    isCsv: boolean;
    csvHeaders: string[];
    formCol: string;
    depthCol: string;
    detectedUnitsRow: string[];
    isUnitsRow: boolean;
    normalizedDepthUnit: string | null;
}

interface Setters {
    setFormationColumn: (v: string | null) => void;
    setDepthColumn: (v: string | null) => void;
    setDataStartRow: (v: number) => void;
    setDetectedDepthUnit: (v: string | null) => void;
}

export function useCsvColumnDetection(file: { name: string; rawContent?: string } | undefined, setters: Setters): Result & { setFormCol: (v: string) => void; setDepthCol: (v: string) => void } {
    const [isCsv, setIsCsv] = useState(false);
    const [csvHeaders, setCsvHeaders] = useState<string[]>([]);
    const [formCol, setFormColState] = useState('');
    const [depthCol, setDepthColState] = useState('');
    const [detectedUnitsRow, setDetectedUnitsRow] = useState<string[]>([]);
    const [isUnitsRow, setIsUnitsRow] = useState(false);
    const [normalizedDepthUnit, setNormalizedDepthUnit] = useState<string | null>(null);

    useEffect(() => {
        if (!file) return;
        const isFormationCsv = file.name.toLowerCase().endsWith('.csv');
        setIsCsv(isFormationCsv);
        if (!isFormationCsv || !file.rawContent) return;

        const lines = file.rawContent.split('\n').filter((l) => l.trim());
        const firstLine = lines[0] || '';
        const delimiter = firstLine.includes(';') ? ';' : firstLine.includes('\t') ? '\t' : ',';
        const headers = firstLine.split(delimiter).map((h) => h.trim().replace(/^"|"$/g, '')).filter(Boolean);
        setCsvHeaders(headers);

        const row2Values = (lines[1] || '').split(delimiter).map((v: string) => v.trim().replace(/^"|"$/g, ''));
        const unitsDetected = row2Values.length > 0 && row2Values.every((v: string) => v === '' || UNIT_PATTERNS.some((p) => p.test(v)) || (v.length < 8 && isNaN(Number(v))));
        setIsUnitsRow(unitsDetected);
        setDetectedUnitsRow(row2Values);
        setters.setDataStartRow(unitsDetected ? 3 : 2);

        const depthColIndex = headers.findIndex((h) => DEPTH_CANDIDATES.includes(h.toLowerCase()));
        const rawDepthUnit = depthColIndex >= 0 ? row2Values[depthColIndex]?.toLowerCase().trim() ?? '' : '';
        const normalized = ['ft', 'feet', 'foot'].includes(rawDepthUnit) ? 'ft' : ['m', 'meters', 'metre', 'metres'].includes(rawDepthUnit) ? 'm' : null;
        setNormalizedDepthUnit(normalized);
        setters.setDetectedDepthUnit(normalized);

        const autoForm = headers.find((h) => FORM_CANDIDATES.includes(h.toLowerCase())) || '';
        const autoDepth = headers.find((h) => DEPTH_CANDIDATES.includes(h.toLowerCase())) || '';
        setFormColState(autoForm);
        setDepthColState(autoDepth);
        setters.setFormationColumn(autoForm || null);
        setters.setDepthColumn(autoDepth || null);
    }, [file?.name, file?.rawContent]);

    const setFormCol = (v: string) => { setFormColState(v); setters.setFormationColumn(v || null); };
    const setDepthCol = (v: string) => { setDepthColState(v); setters.setDepthColumn(v || null); };

    return { isCsv, csvHeaders, formCol, depthCol, detectedUnitsRow, isUnitsRow, normalizedDepthUnit, setFormCol, setDepthCol };
}
