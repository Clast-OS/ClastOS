import React, { useState, useRef } from 'react';
import { Upload, FileText, AlertCircle, CheckCircle } from 'lucide-react';
import { formationTopsApi, type ImportResult } from '../lib/formationTopsApi';

interface FormationTopsImporterProps {
    wellId: string;
    wellName: string;
    onImportComplete?: () => void;
}

export function FormationTopsImporter({ wellId, wellName, onImportComplete }: FormationTopsImporterProps) {
    const [isLoading, setIsLoading] = useState(false);
    const [result, setResult] = useState<ImportResult | null>(null);
    const [error, setError] = useState<string | null>(null);
    const fileInputRef = useRef<HTMLInputElement>(null);

    const handleFileChange = async (event: React.ChangeEvent<HTMLInputElement>) => {
        const file = event.target.files?.[0];
        if (!file) return;

        setIsLoading(true);
        setError(null);
        setResult(null);

        try {
            const csvContent = await file.text();
            const importResult = await formationTopsApi.importFormationTops({
                well_id: wellId,
                csv_content: csvContent,
            });
            setResult(importResult);
            if (importResult.imported > 0 && onImportComplete) {
                onImportComplete();
            }
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Failed to import formation tops');
        } finally {
            setIsLoading(false);
            if (fileInputRef.current) {
                fileInputRef.current.value = '';
            }
        }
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
                <span className="text-sm">{isLoading ? 'Importing...' : 'Select CSV File'}</span>
            </label>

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
