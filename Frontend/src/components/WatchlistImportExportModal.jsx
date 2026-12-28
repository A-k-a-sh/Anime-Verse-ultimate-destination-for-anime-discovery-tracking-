import { useState, useMemo, useRef } from 'react';
import {
  XMarkIcon,
  ArrowUpTrayIcon,
  DocumentTextIcon,
  CheckCircleIcon,
  ExclamationTriangleIcon,
} from '@heroicons/react/24/outline';
import { watchlistService } from '../services/watchlistService';

const MAX_IMPORT_ENTRIES = 500;

const parseInputPreview = (raw) => {
  const trimmed = raw.trim();
  if (!trimmed) {
    return { format: null, count: 0, payload: null, error: '' };
  }

  if (trimmed.startsWith('<')) {
    const matches = trimmed.match(/<(anime|manga)>[\s\S]*?<\/\1>/gi) || [];
    if (matches.length === 0) {
      return {
        format: 'xml',
        count: 0,
        payload: null,
        error: 'No <anime> or <manga> blocks found in XML.',
      };
    }
    return {
      format: 'xml',
      count: matches.length,
      payload: { xml: trimmed },
      error: '',
    };
  }

  try {
    const parsed = JSON.parse(trimmed);
    const entries = Array.isArray(parsed)
      ? parsed
      : Array.isArray(parsed?.entries)
      ? parsed.entries
      : null;

    if (!entries) {
      return {
        format: 'json',
        count: 0,
        payload: null,
        error: 'JSON must be an array of entries or an object with an "entries" array.',
      };
    }

    if (entries.length === 0) {
      return {
        format: 'json',
        count: 0,
        payload: null,
        error: 'The JSON array contains no entries to import.',
      };
    }

    return {
      format: 'json',
      count: entries.length,
      payload: { entries },
      error: '',
    };
  } catch {
    return {
      format: null,
      count: 0,
      payload: null,
      error: 'Unrecognized format. Paste a MyAnimeList .xml export or valid .json array.',
    };
  }
};

const WatchlistImportExportModal = ({ isOpen, onClose, onSuccess }) => {
  const [rawContent, setRawContent] = useState('');
  const [fileName, setFileName] = useState('');
  const [importing, setImporting] = useState(false);
  const [result, setResult] = useState(null);
  const [error, setError] = useState('');
  const fileInputRef = useRef(null);

  const preview = useMemo(() => parseInputPreview(rawContent), [rawContent]);

  if (!isOpen) return null;

  const handleClose = () => {
    if (importing) return;
    setRawContent('');
    setFileName('');
    setResult(null);
    setError('');
    onClose();
  };

  const handleFileChange = (event) => {
    const file = event.target.files?.[0];
    if (!file) return;

    setResult(null);
    setError('');
    setFileName(file.name);

    const reader = new FileReader();
    reader.onload = () => {
      setRawContent(typeof reader.result === 'string' ? reader.result : '');
    };
    reader.onerror = () => {
      setError('Failed to read the selected file.');
    };
    reader.readAsText(file);
  };

  const handleImport = async () => {
    if (!preview.payload || importing) return;

    try {
      setImporting(true);
      setError('');
      setResult(null);

      const response = await watchlistService.importMAL(preview.payload);
      if (response?.success && response?.data) {
        setResult(response.data);
        if (onSuccess) onSuccess(response.data);
      } else {
        setError(response?.message || 'Import failed. Please check your file and try again.');
      }
    } catch (err) {
      setError(err.response?.data?.message || err.userMessage || 'Import failed. Please try again.');
    } finally {
      setImporting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm"
      onClick={handleClose}
    >
      <div
        className="relative w-full max-w-xl rounded-2xl bg-[#141728]/90 backdrop-blur-xl border border-white/[0.12] shadow-[0_24px_64px_rgba(0,0,0,0.55),inset_0_1px_0_rgba(255,255,255,0.06)] overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-primary/40 to-transparent" />

        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-white/[0.08]">
          <div className="flex items-center gap-3">
            <div className="p-2 rounded-xl bg-primary/15 border border-primary/25 text-primary">
              <ArrowUpTrayIcon className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-lg font-display font-bold text-white">Import from MyAnimeList</h2>
              <p className="text-xs text-gray-400">Upload or paste a MAL .xml or .json export (up to {MAX_IMPORT_ENTRIES} entries)</p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleClose}
            className="p-2 rounded-xl text-gray-400 hover:text-white hover:bg-white/5 transition-colors"
            aria-label="Close modal"
          >
            <XMarkIcon className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="p-6 space-y-4">
          {/* File Upload Area */}
          <div>
            <input
              ref={fileInputRef}
              type="file"
              accept=".xml,.json,text/xml,application/xml,application/json"
              onChange={handleFileChange}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="w-full flex items-center justify-center gap-2 px-4 py-3 rounded-xl bg-[#121524]/60 hover:bg-[#121524] border border-dashed border-white/[0.18] hover:border-primary/50 text-sm text-gray-300 hover:text-white transition-all"
            >
              <DocumentTextIcon className="w-5 h-5 text-primary shrink-0" />
              <span className="truncate">
                {fileName ? `Loaded: ${fileName}` : 'Choose .xml or .json file'}
              </span>
            </button>
          </div>

          {/* Paste Textarea */}
          <div>
            <label className="block text-xs font-semibold uppercase tracking-wider text-gray-400 mb-2">
              Or paste XML / JSON content
            </label>
            <textarea
              value={rawContent}
              onChange={(e) => {
                setRawContent(e.target.value);
                setResult(null);
                setError('');
              }}
              rows={6}
              placeholder={'<myanimelist>\n  <anime>\n    <series_animedb_id>5114</series_animedb_id>\n    <series_title>Fullmetal Alchemist: Brotherhood</series_title>\n    <my_status>Completed</my_status>\n    <my_score>10</my_score>\n  </anime>\n</myanimelist>'}
              className="w-full rounded-xl bg-[#121524]/60 border border-white/[0.12] focus:border-primary/60 focus:outline-none px-4 py-3 text-xs font-mono text-gray-200 placeholder-gray-500 resize-y"
            />
          </div>

          {/* Preview Count */}
          {rawContent.trim() && (
            <div className={`flex items-center justify-between gap-3 px-4 py-2.5 rounded-xl border text-xs ${
              preview.error
                ? 'bg-amber-500/10 border-amber-500/30 text-amber-300'
                : 'bg-[#121524]/60 border-white/[0.1] text-gray-300'
            }`}>
              {preview.error ? (
                <div className="flex items-center gap-2">
                  <ExclamationTriangleIcon className="w-4 h-4 shrink-0" />
                  <span>{preview.error}</span>
                </div>
              ) : (
                <>
                  <span>
                    Detected <strong className="text-white">{preview.count}</strong> {preview.format?.toUpperCase()} {preview.count === 1 ? 'entry' : 'entries'}
                  </span>
                  {preview.count > MAX_IMPORT_ENTRIES && (
                    <span className="text-amber-300 font-medium">
                      Only first {MAX_IMPORT_ENTRIES} will be imported
                    </span>
                  )}
                </>
              )}
            </div>
          )}

          {/* Error Banner */}
          {error && (
            <div className="px-4 py-3 rounded-xl bg-red-500/10 border border-red-500/30 text-red-300 text-xs">
              {error}
            </div>
          )}

          {/* Result Summary */}
          {result && (
            <div className="rounded-xl bg-emerald-500/10 border border-emerald-500/30 p-4 space-y-2">
              <div className="flex items-center gap-2 text-emerald-300 text-sm font-semibold">
                <CheckCircleIcon className="w-5 h-5" />
                <span>Import Complete</span>
              </div>
              <div className="grid grid-cols-3 gap-2 text-center">
                <div className="rounded-lg bg-[#121524]/60 border border-white/[0.08] py-2">
                  <div className="text-lg font-display font-bold text-white">{result.imported ?? 0}</div>
                  <div className="text-[11px] text-gray-400">Imported</div>
                </div>
                <div className="rounded-lg bg-[#121524]/60 border border-white/[0.08] py-2">
                  <div className="text-lg font-display font-bold text-white">{result.updated ?? 0}</div>
                  <div className="text-[11px] text-gray-400">Updated</div>
                </div>
                <div className="rounded-lg bg-[#121524]/60 border border-white/[0.08] py-2">
                  <div className="text-lg font-display font-bold text-white">{result.skipped ?? 0}</div>
                  <div className="text-[11px] text-gray-400">Skipped</div>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-end gap-3 px-6 py-4 border-t border-white/[0.08] bg-[#121524]/40">
          <button
            type="button"
            onClick={handleClose}
            disabled={importing}
            className="px-4 py-2 rounded-xl bg-white/5 hover:bg-white/10 border border-white/[0.12] text-gray-300 hover:text-white text-sm font-semibold transition-colors disabled:opacity-50"
          >
            {result ? 'Done' : 'Cancel'}
          </button>
          <button
            type="button"
            onClick={handleImport}
            disabled={!preview.payload || importing}
            className="inline-flex items-center gap-2 px-5 py-2 rounded-xl bg-primary hover:bg-primary/90 text-white text-sm font-bold shadow-lg hover:shadow-glow-sm transition-all disabled:opacity-40 disabled:cursor-not-allowed"
          >
            {importing ? (
              <>
                <span className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                <span>Importing...</span>
              </>
            ) : (
              <>
                <ArrowUpTrayIcon className="w-4 h-4" />
                <span>Import{preview.count > 0 ? ` (${Math.min(preview.count, MAX_IMPORT_ENTRIES)})` : ''}</span>
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
};

export default WatchlistImportExportModal;
