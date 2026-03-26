import React, { useState, useRef } from 'react';
import { useShallow } from 'zustand/react/shallow';
import { Upload, FileText, AlertCircle, CheckCircle, Settings } from 'lucide-react';
import { formationTopsApi, type ImportResult } from '../lib/formationTopsApi';
import { useLoadingStore } from '../features/loading/store/loadingStore';

interface CsvColumn {
    name: string;
    mappedTo?: string;
}

interface FormationTopsImporterProps {
    wellId: string;
    wellName: string;
    onImportComplete?: () => void;
}

// Standard field names that the backend expects
const TARGET_FIELDS = [
    { key: 'formation_name', label: 'Formation Name', required: true },
    { key: 'top_depth', label: 'Top Depth', required: true },
    { key: 'base_depth', label: 'Base Depth', required: false },
    { key: 'group_name', label: 'Group Name', required: false },
    { key: 'lithology', label: 'Lithology', required: false },
    { key: 'confidence', label: 'Confidence', required: false },
    { key: 'method', label: 'Method', required: false },
    { key: 'notes', label: 'Notes', required: false },
];

export function FormationTopsImporter({ wellId, wellName, onImportComplete }: FormationTopsImporterProps) {
    const { setFormationColumn, setDepthColumn } = useLoadingStore(useShallow((s) => ({ setFormationColumn: s.setFormationColumn, setDepthColumn: s.setDepthColumn })));
    const [isLoading, setIsLoading] = useState(false);
    const [result, setResult] = useState<ImportResult | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [showMapping, setShowMapping] = useState(false);
    const [csvColumns, setCsvColumns] = useState<CsvColumn[]>([]);
    const [columnMapping, setColumnMapping] = useState<Record<string, string>>({});
    const [csvContent, setCsvContent] = useState<string>('');
    const fileInputRef = useRef<HTMLInputElement>(null);

    const parseCsvHeader = (content: string): CsvColumn[] => {
        const firstLine = content.split('\n')[0];
        const columns = firstLine.split(',').map(col => col.trim().replace(/^["']|["']$/g, ''));
        return columns.map(name => ({ name }));
    };

    const handleFileChange = async (event: React.ChangeEvent<HTMLInputElement>) => {
        const file = event.target.files?.[0];
        if (!file) return;

        setIsLoading(true);
        setError(null);
        setResult(null);
        setShowMapping(false);
        setColumnMapping({});

        try {
            const content = await file.text();
            setCsvContent(content);
            const columns = parseCsvHeader(content);
            setCsvColumns(columns);
            
            // Auto-map columns that match exactly
            const autoMapping: Record<string, string> = {};
            columns.forEach(col => {
                const lowerName = col.name.toLowerCase();
                if (lowerName.includes('formation') || lowerName.includes('name') || lowerName.includes('top')) {
                    autoMapping.formation_name = col.name;
                } else if (lowerName.includes('depth') || lowerName.includes('md')) {
                    if (!autoMapping.top_depth) {
                        autoMapping.top_depth = col.name;
                    } else if (!autoMapping.base_depth) {
                        autoMapping.base_depth = col.name;
                    }
                } else if (lowerName.includes('group')) {
                    autoMapping.group_name = col.name;
                } else if (lowerName.includes('lith') || lowerName.includes('lithology')) {
                    autoMapping.lithology = col.name;
                } else if (lowerName.includes('confidence') || lowerName.includes('conf')) {
                    autoMapping.confidence = col.name;
                } else if (lowerName.includes('method')) {
                    autoMapping.method = col.name;
                } else if (lowerName.includes('note')) {
                    autoMapping.notes = col.name;
                }
            });
            setColumnMapping(autoMapping);
            setShowMapping(true);
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Failed to read file');
        } finally {
            setIsLoading(false);
            if (fileInputRef.current) {
                fileInputRef.current.value = '';
            }
        }
    };

    const handleMappingChange = (field: string, csvColumn: string) => {
        setColumnMapping(prev => {
            const next = { ...prev };
            if (csvColumn) {
                next[field] = csvColumn;
            } else {
                delete next[field];
            }
            return next;
        });
    };

    const handleImport = async () => {
        setFormationColumn(columnMapping.formation_name ?? null);
        setDepthColumn(columnMapping.top_depth ?? null);
        setIsLoading(true);
        setError(null);
        setResult(null);

        try {
            const importResult = await formationTopsApi.importFormationTops({
                well_id: wellId,
                csv_content: csvContent,
                formation_column: columnMapping.formation_name,
                depth_column: columnMapping.top_depth,
                well_name: wellName,
            });
            setResult(importResult);
            if (importResult.imported > 0 && onImportComplete) {
                onImportComplete();
            }
            setShowMapping(false);
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Failed to import formation tops');
        } finally {
            setIsLoading(false);
        }
    };

    const isMappingValid = (): boolean => {
        return columnMapping.formation_name !== undefined && columnMapping.top_depth !== undefined;
    };

    return (
        <div className="p-4 bg-slate-800 rounded-lg border border-slate-700">
            <div className="flex items-center gap-2 mb-3">
                <FileText className="w-4 h-4 text-slate-400" />
                <span className="text-sm font-medium text-slate-200">Import Formation Tops</span>
            </div>

            <p className="text-xs text-slate-400 mb-3">
                Upload a CSV file with formation tops for well: <span className="text-slate-200">{wellName}</span>
            </p>

            {!showMapping ? (
                <>
                    <input
                        ref={fileInputRef}
                        type="file"
                        accept=".csv,.txt"
                        onChange={handleFileChange}
                        disabled={isLoading}
                        className="hidden"
                        id="formation-tops-upload"
                    />

                    <label
                        htmlFor="formation-tops-upload"
                        className={`flex items-center justify-center gap-2 px-4 py-2 rounded-md cursor-pointer transition-colors ${
                            isLoading
                                ? 'bg-slate-700 text-slate-400 cursor-not-allowed'
                                : 'bg-blue-600 hover:bg-blue-700 text-white'
                        }`}
                    >
                        <Upload className="w-4 h-4" />
                        <span className="text-sm">{isLoading ? 'Reading...' : 'Select CSV File'}</span>
                    </label>
                </>
            ) : (
                <div className="space-y-3">
                    <div className="flex items-center gap-2 text-sm text-slate-300 mb-2">
                        <Settings className="w-4 h-4" />
                        <span>Map CSV columns to fields</span>
                    </div>

                    {TARGET_FIELDS.map(field => (
                        <div key={field.key} className="flex items-center gap-2">
                            <label className="w-32 text-xs text-slate-400">
                                {field.label}
                                {field.required && <span className="text-red-400">*</span>}
                            </label>
                            <select
                                value={columnMapping[field.key] || ''}
                                onChange={(e) => handleMappingChange(field.key, e.target.value)}
                                className="flex-1 px-2 py-1 text-sm bg-slate-700 border border-slate-600 rounded text-slate-200"
                            >
                                <option value="">-- Select column --</option>
                                {csvColumns.map(col => (
                                    <option key={col.name} value={col.name}>
                                        {col.name}
                                    </option>
                                ))}
                            </select>
                        </div>
                    ))}

                    <div className="flex gap-2 mt-4">
                        <button
                            onClick={() => {
                                setShowMapping(false);
                                setCsvContent('');
                                setCsvColumns([]);
                            }}
                            className="flex-1 px-3 py-2 text-sm bg-slate-700 hover:bg-slate-600 text-slate-300 rounded"
                        >
                            Cancel
                        </button>
                        <button
                            onClick={handleImport}
                            disabled={!isMappingValid() || isLoading}
                            className={`flex-1 px-3 py-2 text-sm rounded ${
                                isMappingValid() && !isLoading
                                    ? 'bg-green-600 hover:bg-green-700 text-white'
                                    : 'bg-slate-600 text-slate-400 cursor-not-allowed'
                            }`}
                        >
                            {isLoading ? 'Importing...' : 'Import'}
                        </button>
                    </div>
                </div>
            )}

            {result && result.imported > 0 && (
                <div className="mt-3 flex items-center gap-2 text-green-400">
                    <CheckCircle className="w-4 h-4" />
                    <span className="text-sm">Imported {result.imported} formation tops</span>
                </div>
            )}

            {result && result.errors.length > 0 && (
                <div className="mt-3 p-2 bg-amber-900/30 rounded border border-amber-700">
                    <div className="flex items-center gap-2 text-amber-400 mb-1">
                        <AlertCircle className="w-4 h-4" />
                        <span className="text-sm">Warnings:</span>
                    </div>
                    <ul className="text-xs text-amber-300 list-disc list-inside">
                        {result.errors.slice(0, 5).map((err, i) => (
                            <li key={i}>{err}</li>
                        ))}
                        {result.errors.length > 5 && (
                            <li>...and {result.errors.length - 5} more</li>
                        )}
                    </ul>
                </div>
            )}

            {error && (
                <div className="mt-3 flex items-center gap-2 text-red-400">
                    <AlertCircle className="w-4 h-4" />
                    <span className="text-sm">{error}</span>
                </div>
            )}

            <div className="mt-3 text-xs text-slate-500">
                <p>CSV format: formation_name, top_depth_md, base_depth_md, confidence, lithology, group_name</p>
            </div>
        </div>
    );
}
