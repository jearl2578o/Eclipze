import React from 'react';
import { Download, ExternalLink, FileText, Trash2, X } from 'lucide-react';
import { DownloadRecord } from '../types/proxy';

interface DownloadDrawerProps {
  open: boolean;
  downloads: DownloadRecord[];
  onClose: () => void;
  onDeleteDownload: (id: string) => void;
  onClearAll: () => void;
  onOpenUrl: (url: string) => void;
}

function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export const DownloadDrawer: React.FC<DownloadDrawerProps> = ({
  open,
  downloads,
  onClose,
  onDeleteDownload,
  onClearAll,
  onOpenUrl,
}) => {
  if (!open) return null;

  const triggerReDownload = (item: DownloadRecord) => {
    if (!item.content) return;
    const blob = new Blob([item.content], { type: item.mimeType || 'text/html' });
    const objUrl = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = objUrl;
    a.download = item.filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(objUrl), 1000);
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/50 backdrop-blur-xs" onClick={onClose}>
      <aside
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-sm h-full bg-white dark:bg-[#11111b] border-l border-slate-200 dark:border-white/10 shadow-2xl flex flex-col"
      >
        <div className="px-4 py-3.5 border-b border-slate-200 dark:border-white/[0.08] flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Download className="w-4 h-4 text-indigo-500" />
            <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
              Downloads & Saved Files ({downloads.length})
            </h2>
          </div>
          <div className="flex items-center gap-1.5">
            {downloads.length > 0 && (
              <button
                type="button"
                onClick={onClearAll}
                className="text-xs font-medium text-rose-500 hover:underline px-2 py-1"
              >
                Clear all
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-lg text-slate-400 hover:text-slate-900 dark:hover:text-white"
              aria-label="Close downloads drawer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-3 space-y-2.5">
          {downloads.length === 0 ? (
            <div className="py-16 px-4 text-center space-y-2">
              <FileText className="w-8 h-8 mx-auto text-slate-400" />
              <p className="text-sm font-medium text-slate-700 dark:text-slate-200">No saved files yet</p>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Save offline HTML snapshots or page captures from the browser bar to manage them here.
              </p>
            </div>
          ) : (
            downloads.map((item) => (
              <div
                key={item.id}
                className="p-3 rounded-xl bg-slate-50 dark:bg-white/[0.04] border border-slate-200 dark:border-white/[0.07] space-y-2"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                      {item.filename}
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate mt-0.5">
                      {item.title || item.url}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => onDeleteDownload(item.id)}
                    className="p-1 rounded-md text-slate-400 hover:text-rose-500 shrink-0"
                    title="Remove entry"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>

                <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                  <span>{formatBytes(item.sizeBytes)}</span>
                  <span>{new Date(item.downloadedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
                </div>

                <div className="flex items-center gap-2 pt-1">
                  {item.content && (
                    <button
                      type="button"
                      onClick={() => triggerReDownload(item)}
                      className="flex-1 inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-[11px] font-semibold"
                    >
                      <Download className="w-3 h-3" />
                      Download File
                    </button>
                  )}
                  {item.url && /^https?:\/\//i.test(item.url) && (
                    <button
                      type="button"
                      onClick={() => {
                        onOpenUrl(item.url);
                        onClose();
                      }}
                      className="inline-flex items-center justify-center gap-1 px-2.5 py-1.5 rounded-lg bg-white dark:bg-white/[0.08] border border-slate-200 dark:border-white/10 text-[11px] font-medium text-slate-700 dark:text-slate-200 hover:border-indigo-400"
                    >
                      <ExternalLink className="w-3 h-3" />
                      Reopen
                    </button>
                  )}
                </div>
              </div>
            ))
          )}
        </div>
      </aside>
    </div>
  );
};
