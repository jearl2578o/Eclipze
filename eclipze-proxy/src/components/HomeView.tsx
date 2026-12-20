import React, { useEffect, useState } from 'react';
import {
  Search,
  Plus,
  Trash2,
  Globe,
  RefreshCw,
  Command,
  X,
  Upload,
  EyeOff,
  Eye,
  SlidersHorizontal,
  ArrowUp,
  ArrowDown,
} from 'lucide-react';
import { SEARCH_ENGINES } from '../data/catalog';
import { ProxySettings, QuickShortcut, SearchEngineId, SectionId } from '../types/proxy';
import { EclipseLogo } from './EclipseLogo';

interface HomeViewProps {
  settings: ProxySettings;
  shortcuts: QuickShortcut[];
  latencyMs: number | null;
  accountCoins: number | null;
  onPing: () => void;
  onSearchOrNavigate: (input: string, engineOverride?: SearchEngineId) => void;
  onOpenSection: (section: SectionId) => void;
  onAddShortcut: (shortcut: QuickShortcut) => void;
  onRemoveShortcut: (id: string) => void;
  onChangeSearchEngine: (engine: SearchEngineId) => void;
  onFetchNewUrl: () => void;
  onOpenCommandPalette: () => void;
  onUpdateSettings?: (patch: Partial<ProxySettings>) => void;
}

const DEFAULT_SECTIONS = ['clock', 'utilities', 'shortcuts'] as const;

export const HomeView: React.FC<HomeViewProps> = ({
  settings,
  shortcuts,
  latencyMs,
  onPing,
  onSearchOrNavigate,
  onOpenSection,
  onAddShortcut,
  onRemoveShortcut,
  onChangeSearchEngine,
  onFetchNewUrl,
  onOpenCommandPalette,
  onUpdateSettings,
}) => {
  const [query, setQuery] = useState('');
  const [now, setNow] = useState(() => new Date());
  const [showAddModal, setShowAddModal] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [newUrl, setNewUrl] = useState('');
  const [newIconUrl, setNewIconUrl] = useState('');
  const [newAccent, setNewAccent] = useState('#6366f1');
  const [failedIcons, setFailedIcons] = useState<Record<string, boolean>>({});
  const [zenMode, setZenMode] = useState(false);
  const [editingLayout, setEditingLayout] = useState(false);

  const sectionOrder = (settings.homeSectionOrder && settings.homeSectionOrder.length > 0
    ? settings.homeSectionOrder
    : [...DEFAULT_SECTIONS]) as string[];

  const moveSection = (id: string, dir: -1 | 1) => {
    const idx = sectionOrder.indexOf(id);
    if (idx < 0) return;
    const nextIdx = idx + dir;
    if (nextIdx < 0 || nextIdx >= sectionOrder.length) return;
    const next = [...sectionOrder];
    const [item] = next.splice(idx, 1);
    next.splice(nextIdx, 0, item);
    onUpdateSettings?.({ homeSectionOrder: next });
  };

  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(id);
  }, []);

  const formattedTime = now.toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
    ...(settings.showClockSeconds ? { second: '2-digit' } : {}),
    hour12: !settings.clock24h,
  });

  const formattedDate = now.toLocaleDateString([], {
    weekday: 'long',
    month: 'short',
    day: 'numeric',
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!query.trim()) return;
    onSearchOrNavigate(query.trim());
    setQuery('');
  };

  const handleLogoFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setNewIconUrl(reader.result);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleCreateShortcut = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTitle.trim() || !newUrl.trim()) return;
    const cleanUrl = /^https?:\/\//i.test(newUrl.trim()) ? newUrl.trim() : `https://${newUrl.trim()}`;
    let autoIcon = newIconUrl.trim();
    if (!autoIcon) {
      try {
        const host = new URL(cleanUrl).hostname;
        if (host) {
          autoIcon = `/api/asset?url=${encodeURIComponent(`https://www.google.com/s2/favicons?domain=${host}&sz=128`)}`;
        }
      } catch {}
    }
    onAddShortcut({
      id: `sc-${Date.now()}`,
      title: newTitle.trim(),
      url: cleanUrl,
      accent: newAccent,
      letter: newTitle.trim().slice(0, 2).toUpperCase(),
      iconUrl: autoIcon || undefined,
    });
    setNewTitle('');
    setNewUrl('');
    setNewIconUrl('');
    setShowAddModal(false);
  };

  const renderSection = (sectionId: string) => {
    if (sectionId === 'clock' && !zenMode) {
      return (
        <div key="clock" className="pt-2 sm:pt-4 flex flex-col items-center text-center animate-eclipze-slide-up">
          <div className="font-mono text-4xl sm:text-6xl font-semibold tracking-tight tabular-nums text-slate-900 dark:text-white">
            {formattedTime}
          </div>
          <p className="mt-2 text-xs sm:text-sm text-slate-500 dark:text-slate-400">
            {formattedDate} <span aria-hidden="true">·</span> {settings.welcomeQuote}
          </p>
        </div>
      );
    }

    if (sectionId === 'utilities') {
      return (
        <div key="utilities" className="flex flex-col items-center text-center">
          <div className="mt-2 flex items-center justify-center gap-3.5">
            <EclipseLogo size={54} />
            <div className="text-left">
              <h1 className="text-3xl sm:text-5xl font-bold tracking-tight text-slate-900 dark:text-white leading-none">
                Eclipze
              </h1>
              <div className="mt-2 h-0.5 w-32 rounded-full eclipze-accent-gradient" />
            </div>
          </div>

          <form onSubmit={handleSubmit} className="mt-7 w-full max-w-2xl">
            <div className="flex items-center gap-2 p-1.5 rounded-2xl bg-white dark:bg-[#11111b] border border-slate-200 dark:border-white/10 focus-within:border-[var(--eclipze-accent)] shadow-sm transition-colors">
              <Search className="w-4 h-4 ml-3 text-slate-400 shrink-0" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={`Search ${SEARCH_ENGINES.find((s) => s.id === settings.searchEngine)?.label || 'Web'} or enter any URL...`}
                className="flex-1 bg-transparent py-2.5 px-1 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none min-w-0"
                aria-label="Search the web or enter URL"
              />
              <select
                value={settings.searchEngine}
                onChange={(e) => onChangeSearchEngine(e.target.value as SearchEngineId)}
                className="text-xs font-medium bg-slate-100 dark:bg-white/5 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-white/10 rounded-lg px-2.5 py-1.5 focus:outline-none"
                aria-label="Select search engine"
              >
                {SEARCH_ENGINES.map((engine) => (
                  <option key={engine.id} value={engine.id} className="bg-white dark:bg-slate-900">
                    {engine.label}
                  </option>
                ))}
              </select>
              <button
                type="submit"
                className="px-4 py-2 rounded-xl eclipze-accent-bg text-white text-xs font-semibold transition-all whitespace-nowrap shrink-0"
              >
                Launch
              </button>
            </div>
          </form>

          {!zenMode && (
            <div className="mt-4 flex flex-wrap items-center justify-center gap-2 text-xs">
              <button
                onClick={onFetchNewUrl}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white dark:bg-white/[0.04] border border-slate-200 dark:border-white/10 hover:border-amber-500/50 text-xs font-medium text-slate-700 dark:text-slate-300 transition-colors whitespace-nowrap shrink-0"
              >
                <Globe className="w-3.5 h-3.5 text-amber-500" />
                Mask URL
              </button>
              <button
                onClick={onOpenCommandPalette}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-white/[0.03] border border-slate-200 dark:border-white/10 text-xs font-medium text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white transition-colors whitespace-nowrap shrink-0"
              >
                <Command className="w-3.5 h-3.5" />
                Quick Jump (Ctrl + K)
              </button>
            </div>
          )}
        </div>
      );
    }

    if (sectionId === 'shortcuts' && !zenMode) {
      return (
        <section key="shortcuts" aria-labelledby="shortcuts-heading" className="animate-eclipze-slide-up">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 id="shortcuts-heading" className="text-base font-semibold text-slate-900 dark:text-white">
                Quick Launch
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Pin your favorite apps or add custom icons
              </p>
            </div>
            <div className="flex items-center gap-3">
              <button
                onClick={onPing}
                className="inline-flex items-center gap-1.5 text-xs font-mono text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white transition-colors tabular-nums"
                title="Measure proxy server latency"
              >
                <RefreshCw className="w-3 h-3" />
                {latencyMs !== null ? `${latencyMs} ms` : 'Check Ping'}
              </button>
              <button
                onClick={() => setShowAddModal(true)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg eclipze-accent-bg text-white text-xs font-semibold hover:opacity-90 transition-opacity whitespace-nowrap shrink-0"
              >
                <Plus className="w-3.5 h-3.5" />
                Add App
              </button>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 gap-3">
            {shortcuts.map((item) => (
              <div
                key={item.id}
                className="group relative flex flex-col items-center justify-center p-4 rounded-xl bg-white dark:bg-[#11111b] border border-slate-200 dark:border-white/[0.08] hover:border-[var(--eclipze-accent)] transition-all"
              >
                <button
                  onClick={() => (item.action ? onOpenSection(item.action) : onSearchOrNavigate(item.url))}
                  className="w-full flex flex-col items-center gap-2.5 text-center focus:outline-none"
                >
                  {item.iconUrl && !failedIcons[item.id] ? (
                    <img
                      src={item.iconUrl}
                      alt={item.title}
                      referrerPolicy="no-referrer"
                      onError={() => setFailedIcons((prev) => ({ ...prev, [item.id]: true }))}
                      className="w-11 h-11 rounded-xl object-cover shadow-sm bg-slate-100 dark:bg-white/5"
                    />
                  ) : (
                    <span
                      className="w-11 h-11 rounded-xl flex items-center justify-center text-xs font-bold text-white shadow-sm"
                      style={{ backgroundColor: item.accent }}
                    >
                      {item.letter}
                    </span>
                  )}
                  <span className="text-xs font-medium text-slate-800 dark:text-slate-200 truncate max-w-full">
                    {item.title}
                  </span>
                </button>
                <button
                  onClick={() => onRemoveShortcut(item.id)}
                  className="opacity-0 group-hover:opacity-100 absolute top-2 right-2 p-1 rounded-md text-slate-400 hover:text-rose-500 hover:bg-slate-100 dark:hover:bg-white/10 transition-all"
                  aria-label={`Remove ${item.title}`}
                >
                  <Trash2 className="w-3 h-3" />
                </button>
              </div>
            ))}
          </div>
        </section>
      );
    }

    return null;
  };

  return (
    <div className="relative z-10 max-w-6xl mx-auto px-4 sm:px-8 py-6 space-y-10 animate-eclipze-fade-in">
      {/* Subtle Veil-style Top Controls: Edit Layout + Hide UI */}
      <div className="flex items-center justify-end gap-2">
        {onUpdateSettings && (
          <button
            type="button"
            onClick={() => setEditingLayout((v) => !v)}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-medium border transition-colors ${
              editingLayout
                ? 'eclipze-accent-bg text-white border-transparent'
                : 'bg-white/80 dark:bg-white/[0.04] border-slate-200 dark:border-white/10 text-slate-600 dark:text-slate-300'
            }`}
          >
            <SlidersHorizontal className="w-3.5 h-3.5" />
            {editingLayout ? 'Done Layout' : 'Edit Layout'}
          </button>
        )}
        <button
          type="button"
          onClick={() => setZenMode((v) => !v)}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white/80 dark:bg-white/[0.04] border border-slate-200 dark:border-white/10 text-xs font-medium text-slate-600 dark:text-slate-300 hover:text-white transition-colors"
        >
          {zenMode ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
          {zenMode ? 'Show UI' : 'Hide UI'}
        </button>
      </div>

      {editingLayout && (
        <div className="p-3.5 rounded-2xl bg-white/90 dark:bg-[#11111b]/95 border border-slate-200 dark:border-white/10 flex flex-wrap items-center justify-between gap-3 text-xs animate-eclipze-pop">
          <span className="font-semibold text-slate-700 dark:text-slate-200">Reorder Home Sections:</span>
          <div className="flex flex-wrap items-center gap-2">
            {sectionOrder.map((id, i) => (
              <div key={id} className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-white/[0.06]">
                <span className="capitalize font-medium">{id}</span>
                <button
                  type="button"
                  disabled={i === 0}
                  onClick={() => moveSection(id, -1)}
                  className="p-0.5 disabled:opacity-30 hover:eclipze-accent-text"
                >
                  <ArrowUp className="w-3 h-3" />
                </button>
                <button
                  type="button"
                  disabled={i === sectionOrder.length - 1}
                  onClick={() => moveSection(id, 1)}
                  className="p-0.5 disabled:opacity-30 hover:eclipze-accent-text"
                >
                  <ArrowDown className="w-3 h-3" />
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="space-y-10">{sectionOrder.map((id) => renderSection(id))}</div>

      {/* Add Custom Shortcut Modal */}
      {showAddModal && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-2xl bg-white dark:bg-[#11111b] border border-slate-200 dark:border-white/10 p-6 animate-eclipze-pop">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-base font-semibold text-slate-900 dark:text-white">Add Quick-Launch App</h3>
              <button
                onClick={() => setShowAddModal(false)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-900 dark:hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleCreateShortcut} className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">App Name</label>
                <input
                  type="text"
                  required
                  value={newTitle}
                  onChange={(e) => setNewTitle(e.target.value)}
                  placeholder="e.g. Reddit"
                  className="w-full px-3 py-2 text-sm rounded-lg bg-slate-50 dark:bg-black/40 border border-slate-200 dark:border-white/10 text-slate-900 dark:text-white focus:outline-none focus:border-[var(--eclipze-accent)]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">Destination URL</label>
                <input
                  type="text"
                  required
                  value={newUrl}
                  onChange={(e) => setNewUrl(e.target.value)}
                  placeholder="https://www.reddit.com"
                  className="w-full px-3 py-2 text-sm rounded-lg bg-slate-50 dark:bg-black/40 border border-slate-200 dark:border-white/10 text-slate-900 dark:text-white focus:outline-none focus:border-[var(--eclipze-accent)]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Custom Logo URL or Upload Image (Optional)
                </label>
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    value={newIconUrl}
                    onChange={(e) => setNewIconUrl(e.target.value)}
                    placeholder="https://example.com/logo.png"
                    className="flex-1 px-3 py-2 text-xs rounded-lg bg-slate-50 dark:bg-black/40 border border-slate-200 dark:border-white/10 text-slate-900 dark:text-white focus:outline-none focus:border-[var(--eclipze-accent)]"
                  />
                  <label className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-slate-100 dark:bg-white/10 text-xs font-medium text-slate-700 dark:text-slate-200 cursor-pointer hover:bg-slate-200 dark:hover:bg-white/15 shrink-0">
                    <Upload className="w-3.5 h-3.5" />
                    Upload
                    <input type="file" accept="image/*" onChange={handleLogoFileUpload} className="hidden" />
                  </label>
                </div>
              </div>
              <div className="flex items-center justify-between">
                <label className="text-xs font-medium text-slate-700 dark:text-slate-300">Fallback Badge Color</label>
                <input
                  type="color"
                  value={newAccent}
                  onChange={(e) => setNewAccent(e.target.value)}
                  className="w-10 h-8 rounded cursor-pointer bg-transparent border-0"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowAddModal(false)}
                  className="px-4 py-2 rounded-lg text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/5"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-lg text-xs font-semibold eclipze-accent-bg text-white"
                >
                  Save Shortcut
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
