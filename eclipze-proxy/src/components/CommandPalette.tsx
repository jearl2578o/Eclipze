import React, { useEffect, useRef, useState } from 'react';
import { Search, ArrowUpRight, Globe, X } from 'lucide-react';
import { FEATURE_DIRECTORY } from '../data/catalog';
import { BookmarkItem, SectionId } from '../types/proxy';
import { isBareHostOrUrl } from '../utils/uvCodec';

interface CommandPaletteProps {
  open: boolean;
  bookmarks: BookmarkItem[];
  onClose: () => void;
  onSelectSection: (section: SectionId) => void;
  onNavigateUrl: (url: string) => void;
}

export const CommandPalette: React.FC<CommandPaletteProps> = ({
  open,
  bookmarks,
  onClose,
  onSelectSection,
  onNavigateUrl,
}) => {
  const [query, setQuery] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (open) {
      setQuery('');
      setTimeout(() => inputRef.current?.focus(), 20);
    }
  }, [open]);

  if (!open) return null;

  const q = query.trim().toLowerCase();
  const matchedFeatures = FEATURE_DIRECTORY.filter(
    (f) => !q || f.name.toLowerCase().includes(q) || f.category.toLowerCase().includes(q) || f.summary.toLowerCase().includes(q)
  ).slice(0, 12);

  const matchedBookmarks = bookmarks
    .filter((b) => !q || b.title.toLowerCase().includes(q) || b.url.toLowerCase().includes(q))
    .slice(0, 5);

  return (
    <div
      className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-start justify-center pt-20 px-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-xl rounded-2xl bg-white dark:bg-[#11111b] border border-slate-200 dark:border-white/15 shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-2.5 px-4 py-3 border-b border-slate-200 dark:border-white/10">
          <Search className="w-4 h-4 text-slate-400 shrink-0" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Escape') onClose();
              if (e.key === 'Enter' && query.trim()) {
                if (isBareHostOrUrl(query.trim()) || matchedFeatures.length === 0) {
                  onNavigateUrl(query.trim());
                  onClose();
                } else if (matchedFeatures[0]) {
                  onSelectSection(matchedFeatures[0].section);
                  onClose();
                }
              }
            }}
            placeholder={`Jump to any of ${FEATURE_DIRECTORY.length} features, bookmark, or search the web...`}
            className="flex-1 bg-transparent text-sm text-slate-900 dark:text-white focus:outline-none"
          />
          <button onClick={onClose} className="text-slate-400 hover:text-white">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="max-h-96 overflow-auto divide-y divide-slate-100 dark:divide-white/[0.06]">
          {query.trim() && (
            <button
              onClick={() => {
                onNavigateUrl(query.trim());
                onClose();
              }}
              className="w-full text-left px-4 py-3 hover:bg-slate-50 dark:hover:bg-white/[0.04] flex items-center justify-between text-xs"
            >
              <span className="flex items-center gap-2 font-medium text-indigo-500">
                <Globe className="w-3.5 h-3.5" />
                Browse &ldquo;{query.trim()}&rdquo; via Proxy
              </span>
              <ArrowUpRight className="w-3.5 h-3.5 text-slate-400" />
            </button>
          )}

          {matchedBookmarks.map((b) => (
            <button
              key={b.id}
              onClick={() => {
                onNavigateUrl(b.url);
                onClose();
              }}
              className="w-full text-left px-4 py-2.5 hover:bg-slate-50 dark:hover:bg-white/[0.04] flex items-center justify-between text-xs"
            >
              <span className="truncate font-medium text-slate-900 dark:text-white">Bookmark: {b.title}</span>
              <span className="font-mono text-[11px] text-slate-400 truncate max-w-[180px]">{b.url}</span>
            </button>
          ))}

          {matchedFeatures.map((f) => (
            <button
              key={f.id}
              onClick={() => {
                onSelectSection(f.section);
                onClose();
              }}
              className="w-full text-left px-4 py-3 hover:bg-slate-50 dark:hover:bg-white/[0.04] flex items-center justify-between gap-3"
            >
              <div className="min-w-0">
                <div className="text-xs font-semibold text-slate-900 dark:text-white truncate">{f.name}</div>
                <div className="text-[11px] text-slate-500 truncate">{f.summary}</div>
              </div>
              <span className="text-[11px] text-slate-400 whitespace-nowrap shrink-0">{f.category}</span>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
};
