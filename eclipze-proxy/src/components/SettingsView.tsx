import React, { useRef, useState } from 'react';
import {
  Settings,
  Sun,
  Moon,
  Download,
  Upload,
  RotateCcw,
  Keyboard,
  X,
  Palette,
  Shield,
  Sliders,
  Lock,
  Database,
  KeyRound,
} from 'lucide-react';
import { SEARCH_ENGINES, THEME_SKINS } from '../data/catalog';
import {
  BackdropStyle,
  ProxySettings,
  SearchEngineId,
  ThemeSkin,
  TransportMode,
  UserAgentPreset,
} from '../types/proxy';
import { LearningAcademyView } from './LearningAcademyView';

interface SettingsViewProps {
  settings: ProxySettings;
  sessionTabsCount?: number;
  bookmarksCount?: number;
  historyCount?: number;
  onUpdateSettings: (patch: Partial<ProxySettings>) => void;
  onResetDefaults: () => void;
  onExportBackup: () => void;
  onImportBackup: (jsonText: string) => void;
}

type SettingsTabId = 'appearance' | 'proxy' | 'browsing' | 'security' | 'data';

export const SettingsView: React.FC<SettingsViewProps> = ({
  settings,
  sessionTabsCount = 1,
  bookmarksCount = 0,
  historyCount = 0,
  onUpdateSettings,
  onResetDefaults,
  onExportBackup,
  onImportBackup,
}) => {
  const fileRef = useRef<HTMLInputElement>(null);
  const [activeTab, setActiveTab] = useState<SettingsTabId>('appearance');
  const [importStatus, setImportStatus] = useState('');
  const [showShortcutsModal, setShowShortcutsModal] = useState(false);

  // Session Sync Key (Veil-style portable snapshot code)
  const [syncKeyInput, setSyncKeyInput] = useState('');
  const [syncFeedback, setSyncFeedback] = useState('');

  // Discreet hidden Academy trigger inside Data -> Build Diagnostics (5 taps)
  const [diagTaps, setDiagTaps] = useState(0);
  const [academyOpen, setAcademyOpen] = useState(false);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    onImportBackup(text);
    setImportStatus('Profile imported successfully.');
  };

  const generateSyncKey = () => {
    try {
      const payload = JSON.stringify({
        settings,
        learning: localStorage.getItem('eclipse_learning_progress_v1'),
        bookmarks: localStorage.getItem('eclipse_bookmarks'),
      });
      const encoded = btoa(unescape(encodeURIComponent(payload)));
      setSyncKeyInput(encoded);
      navigator.clipboard?.writeText(encoded);
      setSyncFeedback('Sync Key copied to clipboard!');
    } catch {
      setSyncFeedback('Could not generate Sync Key.');
    }
  };

  const applySyncKey = () => {
    if (!syncKeyInput.trim()) return;
    try {
      const decoded = decodeURIComponent(escape(atob(syncKeyInput.trim())));
      const parsed = JSON.parse(decoded) as {
        settings?: Partial<ProxySettings>;
        learning?: string | null;
      };
      if (parsed.settings) onUpdateSettings(parsed.settings);
      if (parsed.learning) localStorage.setItem('eclipse_learning_progress_v1', parsed.learning);
      setSyncFeedback('Session synced cleanly!');
    } catch {
      setSyncFeedback('Invalid Sync Key string.');
    }
  };

  const handleDiagTap = () => {
    const next = diagTaps + 1;
    if (next >= 5) {
      setDiagTaps(0);
      setAcademyOpen(true);
    } else {
      setDiagTaps(next);
    }
  };

  if (academyOpen) {
    return (
      <div className="relative z-10 max-w-6xl mx-auto px-4 sm:px-6 py-6">
        <LearningAcademyView onClose={() => setAcademyOpen(false)} />
      </div>
    );
  }

  return (
    <div className="relative z-10 max-w-5xl mx-auto px-4 sm:px-6 py-6 space-y-6 animate-eclipze-fade-in">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl eclipze-accent-bg text-white flex items-center justify-center shrink-0">
            <Settings className="w-4 h-4" />
          </div>
          <div>
            <h1 className="text-xl font-bold text-slate-900 dark:text-white">Eclipze Settings</h1>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Themes, proxy transport, startup behavior, animations &amp; portable sync
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={() => setShowShortcutsModal(true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white dark:bg-white/[0.06] border border-slate-200 dark:border-white/10 text-xs font-semibold text-slate-800 dark:text-white"
          >
            <Keyboard className="w-4 h-4" />
            Shortcuts
          </button>
          <button
            onClick={() => onUpdateSettings({ darkMode: !settings.darkMode })}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl eclipze-accent-bg text-white text-xs font-semibold whitespace-nowrap shrink-0"
          >
            {settings.darkMode ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            {settings.darkMode ? 'Light Mode' : 'Dark Mode'}
          </button>
        </div>
      </div>

      {/* Session Metrics Overview */}
      <section className="grid grid-cols-3 gap-3">
        <div className="p-4 rounded-2xl bg-white dark:bg-[#11111b] border border-slate-200 dark:border-white/[0.08]">
          <div className="text-[11px] text-slate-500">Open Tabs</div>
          <div className="text-lg font-mono font-bold text-slate-900 dark:text-white tabular-nums">{sessionTabsCount}</div>
        </div>
        <div className="p-4 rounded-2xl bg-white dark:bg-[#11111b] border border-slate-200 dark:border-white/[0.08]">
          <div className="text-[11px] text-slate-500">Saved Bookmarks</div>
          <div className="text-lg font-mono font-bold text-slate-900 dark:text-white tabular-nums">{bookmarksCount}</div>
        </div>
        <div className="p-4 rounded-2xl bg-white dark:bg-[#11111b] border border-slate-200 dark:border-white/[0.08]">
          <div className="text-[11px] text-slate-500">History Entries</div>
          <div className="text-lg font-mono font-bold text-slate-900 dark:text-white tabular-nums">{historyCount}</div>
        </div>
      </section>

      {/* Clean Veil-Style Structured Settings Tabs */}
      <div className="flex flex-wrap gap-1.5 p-1.5 rounded-2xl bg-slate-100 dark:bg-[#11111b] border border-slate-200 dark:border-white/[0.08]">
        {([
          { id: 'appearance', label: 'Appearance', icon: Palette },
          { id: 'proxy', label: 'Privacy & Proxy', icon: Shield },
          { id: 'browsing', label: 'Browsing & UX', icon: Sliders },
          { id: 'security', label: 'Security & Clock', icon: Lock },
          { id: 'data', label: 'Data & Sync', icon: Database },
        ] as const).map((t) => {
          const Icon = t.icon;
          const active = activeTab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setActiveTab(t.id)}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold transition-all ${
                active
                  ? 'eclipze-accent-bg text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-300 hover:bg-white/70 dark:hover:bg-white/[0.05]'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              {t.label}
            </button>
          );
        })}
      </div>

      {/* 1. APPEARANCE */}
      {activeTab === 'appearance' && (
        <section className="p-5 rounded-2xl bg-white dark:bg-[#11111b] border border-slate-200 dark:border-white/[0.08] space-y-5 animate-eclipze-fade-in">
          <div>
            <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
              Theme Skins (Syncs Logo, Corona &amp; Global Accents)
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Selecting any color theme recolors the Eclipze crescent logo, buttons, favicon, and accent glows site-wide.
            </p>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2.5">
            {THEME_SKINS.map((skin) => (
              <button
                key={skin.id}
                onClick={() =>
                  onUpdateSettings({
                    themeSkin: skin.id as ThemeSkin,
                    customAccentHex: skin.swatch,
                    darkMode: true,
                  })
                }
                className={`p-3 rounded-xl border text-left transition-all ${
                  settings.themeSkin === skin.id
                    ? 'border-[var(--eclipze-accent)] bg-white/[0.06] shadow-md'
                    : 'border-slate-200 dark:border-white/10 hover:border-[var(--eclipze-accent)]'
                }`}
              >
                <span className="block w-6 h-6 rounded-lg mb-2" style={{ backgroundColor: skin.swatch }} />
                <span className="text-xs font-semibold text-slate-900 dark:text-white block truncate">{skin.name}</span>
              </button>
            ))}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-3 border-t border-slate-200 dark:border-white/[0.06]">
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">Background Style</label>
              <div className="flex flex-wrap gap-2">
                {(['stars', 'waves', 'grid', 'clean'] as BackdropStyle[]).map((b) => (
                  <button
                    key={b}
                    onClick={() => onUpdateSettings({ backdrop: b })}
                    className={`px-3 py-1.5 rounded-lg text-xs font-medium capitalize ${
                      settings.backdrop === b ? 'eclipze-accent-bg text-white' : 'bg-slate-100 dark:bg-white/[0.05] text-slate-700 dark:text-slate-300'
                    }`}
                  >
                    {b}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">Custom Global Accent</label>
              <div className="flex items-center gap-2">
                <input
                  type="color"
                  value={settings.customAccentHex || '#6366f1'}
                  onChange={(e) => onUpdateSettings({ customAccentHex: e.target.value })}
                  className="w-10 h-9 rounded cursor-pointer border-0 bg-transparent"
                />
                <span className="font-mono text-xs text-slate-500">{settings.customAccentHex || '#6366f1'}</span>
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">Start Page Subtitle</label>
              <input
                type="text"
                value={settings.welcomeQuote}
                onChange={(e) => onUpdateSettings({ welcomeQuote: e.target.value })}
                className="w-full px-3 py-2 text-xs rounded-xl bg-slate-50 dark:bg-black/40 border border-slate-200 dark:border-white/10"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 text-xs">
            <label className="flex items-center justify-between p-3 rounded-xl bg-slate-50 dark:bg-white/[0.03] border border-slate-200 dark:border-white/10 cursor-pointer">
              <span className="font-medium text-slate-800 dark:text-slate-200">More Animations (Smooth UI Transitions)</span>
              <input
                type="checkbox"
                checked={settings.moreAnimations !== false}
                onChange={(e) => onUpdateSettings({ moreAnimations: e.target.checked })}
              />
            </label>
            <label className="flex items-center justify-between p-3 rounded-xl bg-slate-50 dark:bg-white/[0.03] border border-slate-200 dark:border-white/10 cursor-pointer">
              <span className="font-medium text-slate-800 dark:text-slate-200">Reduced Motion Animations</span>
              <input
                type="checkbox"
                checked={Boolean(settings.reducedMotion)}
                onChange={(e) => onUpdateSettings({ reducedMotion: e.target.checked })}
              />
            </label>
          </div>
        </section>
      )}

      {/* 2. PRIVACY & PROXY */}
      {activeTab === 'proxy' && (
        <section className="p-5 rounded-2xl bg-white dark:bg-[#11111b] border border-slate-200 dark:border-white/[0.08] space-y-4 animate-eclipze-fade-in">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-white">Proxy Transport &amp; Privacy Filters</h2>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
            <div>
              <label className="block text-slate-500 mb-1">Default Search Engine</label>
              <select
                value={settings.searchEngine}
                onChange={(e) => onUpdateSettings({ searchEngine: e.target.value as SearchEngineId })}
                className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-black/40 border border-slate-200 dark:border-white/10"
              >
                {SEARCH_ENGINES.map((se) => (
                  <option key={se.id} value={se.id} className="bg-white dark:bg-slate-900">{se.label}</option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-slate-500 mb-1">Proxy Transport Codec</label>
              <select
                value={settings.defaultTransport}
                onChange={(e) => onUpdateSettings({ defaultTransport: e.target.value as TransportMode })}
                className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-black/40 border border-slate-200 dark:border-white/10"
              >
                <option value="uv-proxy" className="bg-white dark:bg-slate-900">Ultraviolet XOR Proxy</option>
                <option value="b64-proxy" className="bg-white dark:bg-slate-900">Base64URL Proxy</option>
                <option value="reader" className="bg-white dark:bg-slate-900">Reader Mode</option>
                <option value="direct-frame" className="bg-white dark:bg-slate-900">Direct Embed Frame</option>
              </select>
            </div>

            <div>
              <label className="block text-slate-500 mb-1">Spoofed User-Agent</label>
              <select
                value={settings.userAgent}
                onChange={(e) => onUpdateSettings({ userAgent: e.target.value as UserAgentPreset })}
                className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-black/40 border border-slate-200 dark:border-white/10"
              >
                <option value="chrome" className="bg-white dark:bg-slate-900">Chrome Desktop (Windows)</option>
                <option value="safari" className="bg-white dark:bg-slate-900">Safari Desktop (macOS)</option>
                <option value="mobile" className="bg-white dark:bg-slate-900">Mobile Safari (iPhone)</option>
                <option value="firefox" className="bg-white dark:bg-slate-900">Firefox (Linux)</option>
                <option value="bot" className="bg-white dark:bg-slate-900">Googlebot Crawler</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 pt-2 text-xs">
            {[
              { key: 'adblock' as const, label: 'Ad & Tracker Script Stripper' },
              { key: 'noJs' as const, label: 'Strict No-JavaScript Sandbox' },
              { key: 'forceHttps' as const, label: 'Upgrade HTTP to HTTPS' },
              { key: 'safeSearch' as const, label: 'SafeSearch Clean Filter' },
              { key: 'incognito' as const, label: 'Incognito (Pause History)' },
            ].map((item) => (
              <label
                key={item.key}
                className="flex items-center justify-between p-3 rounded-xl bg-slate-50 dark:bg-white/[0.03] border border-slate-200 dark:border-white/10 cursor-pointer"
              >
                <span className="font-medium text-slate-800 dark:text-slate-200">{item.label}</span>
                <input
                  type="checkbox"
                  checked={Boolean(settings[item.key])}
                  onChange={(e) => onUpdateSettings({ [item.key]: e.target.checked })}
                />
              </label>
            ))}
          </div>
        </section>
      )}

      {/* 3. BROWSING & UX */}
      {activeTab === 'browsing' && (
        <section className="p-5 rounded-2xl bg-white dark:bg-[#11111b] border border-slate-200 dark:border-white/[0.08] space-y-4 animate-eclipze-fade-in">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-white">Browsing Behavior &amp; Accessibility</h2>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
            <div>
              <label className="block text-slate-500 mb-1">When I Come Back (Startup)</label>
              <select
                value={settings.startupBehavior || 'home'}
                onChange={(e) => onUpdateSettings({ startupBehavior: e.target.value as 'home' | 'restore' })}
                className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-black/40 border border-slate-200 dark:border-white/10"
              >
                <option value="home" className="bg-white dark:bg-slate-900">Always Open Clean Start Page</option>
                <option value="restore" className="bg-white dark:bg-slate-900">Keep Open Tabs &amp; Workspaces</option>
              </select>
            </div>

            <div>
              <label className="block text-slate-500 mb-1">Browser Search Mode</label>
              <select
                value={settings.browserSearchMode}
                onChange={(e) => onUpdateSettings({ browserSearchMode: e.target.value as 'clean-search' | 'live-frame' })}
                className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-black/40 border border-slate-200 dark:border-white/10"
              >
                <option value="clean-search" className="bg-white dark:bg-slate-900">Clean Search Results (Recommended)</option>
                <option value="live-frame" className="bg-white dark:bg-slate-900">Live Proxy Frame</option>
              </select>
            </div>

            <div>
              <label className="block text-slate-500 mb-1">Global Stream Source</label>
              <select
                value={settings.youtubeEngine}
                onChange={(e) => onUpdateSettings({ youtubeEngine: e.target.value as 'youtube' | 'piped' })}
                className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-black/40 border border-slate-200 dark:border-white/10"
              >
                <option value="youtube" className="bg-white dark:bg-slate-900">Eclipze Stream Direct</option>
                <option value="piped" className="bg-white dark:bg-slate-900">Piped Privacy Mirror</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 pt-2 text-xs">
            {[
              { key: 'showBookmarksBar' as const, label: 'Show Bookmarks Bar in Browser' },
              { key: 'compactRail' as const, label: 'Compact Sidebar Rail' },
              { key: 'dyslexiaFont' as const, label: 'Dyslexia-Friendly Typography' },
              { key: 'highContrast' as const, label: 'High Contrast UI Borders' },
              { key: 'uiSounds' as const, label: 'Subtle UI Feedback Sounds' },
            ].map((item) => (
              <label
                key={item.key}
                className="flex items-center justify-between p-3 rounded-xl bg-slate-50 dark:bg-white/[0.03] border border-slate-200 dark:border-white/10 cursor-pointer"
              >
                <span className="font-medium text-slate-800 dark:text-slate-200">{item.label}</span>
                <input
                  type="checkbox"
                  checked={Boolean(settings[item.key])}
                  onChange={(e) => onUpdateSettings({ [item.key]: e.target.checked })}
                />
              </label>
            ))}
          </div>
        </section>
      )}

      {/* 4. SECURITY & CLOCK */}
      {activeTab === 'security' && (
        <section className="p-5 rounded-2xl bg-white dark:bg-[#11111b] border border-slate-200 dark:border-white/[0.08] space-y-4 animate-eclipze-fade-in">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-white">Clock, Weather &amp; Auto-Clean</h2>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
            <div>
              <label className="block text-slate-500 mb-1">Auto-Clear History</label>
              <select
                value={settings.autoClearHistoryHours || 0}
                onChange={(e) => onUpdateSettings({ autoClearHistoryHours: Number(e.target.value) })}
                className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-black/40 border border-slate-200 dark:border-white/10"
              >
                <option value={0} className="bg-white dark:bg-slate-900">Off (Keep History)</option>
                <option value={1} className="bg-white dark:bg-slate-900">Clear Entries Older Than 1 Hour</option>
                <option value={24} className="bg-white dark:bg-slate-900">Clear Entries Older Than 24 Hours</option>
              </select>
            </div>
            <div>
              <label className="block text-slate-500 mb-1">Weather City</label>
              <input
                type="text"
                value={settings.weatherCity}
                onChange={(e) => onUpdateSettings({ weatherCity: e.target.value })}
                placeholder="Los Angeles"
                className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-black/40 border border-slate-200 dark:border-white/10"
              />
            </div>
            <div>
              <label className="block text-slate-500 mb-1">Weather Unit</label>
              <select
                value={settings.weatherUnit}
                onChange={(e) => onUpdateSettings({ weatherUnit: e.target.value as 'fahrenheit' | 'celsius' })}
                className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-black/40 border border-slate-200 dark:border-white/10"
              >
                <option value="fahrenheit" className="bg-white dark:bg-slate-900">°F (Fahrenheit)</option>
                <option value="celsius" className="bg-white dark:bg-slate-900">°C (Celsius)</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 text-xs">
            <label className="flex items-center justify-between p-3 rounded-xl bg-slate-50 dark:bg-white/[0.03] border border-slate-200 dark:border-white/10 cursor-pointer">
              <span className="font-medium text-slate-800 dark:text-slate-200">24-Hour Digital Clock</span>
              <input
                type="checkbox"
                checked={Boolean(settings.clock24h)}
                onChange={(e) => onUpdateSettings({ clock24h: e.target.checked })}
              />
            </label>
            <label className="flex items-center justify-between p-3 rounded-xl bg-slate-50 dark:bg-white/[0.03] border border-slate-200 dark:border-white/10 cursor-pointer">
              <span className="font-medium text-slate-800 dark:text-slate-200">Show Seconds on Start Clock</span>
              <input
                type="checkbox"
                checked={Boolean(settings.showClockSeconds)}
                onChange={(e) => onUpdateSettings({ showClockSeconds: e.target.checked })}
              />
            </label>
          </div>
        </section>
      )}

      {/* 5. DATA & SYNC + DISCREET DIAGNOSTICS INDEX */}
      {activeTab === 'data' && (
        <section className="p-5 rounded-2xl bg-white dark:bg-[#11111b] border border-slate-200 dark:border-white/[0.08] space-y-5 animate-eclipze-fade-in">
          <div className="space-y-2">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-2">
              <KeyRound className="w-4 h-4 eclipze-accent-text" />
              Portable Session Sync Key
            </h2>
            <p className="text-xs text-slate-500">
              Generate a compact Sync Key to transfer your settings, bookmarks, and learning history to another device cleanly.
            </p>
            <div className="flex flex-wrap items-center gap-2">
              <input
                type="text"
                value={syncKeyInput}
                onChange={(e) => setSyncKeyInput(e.target.value)}
                placeholder="Paste or generate portable Eclipze Sync Key..."
                className="flex-1 min-w-[220px] px-3 py-2 text-xs font-mono rounded-xl bg-slate-50 dark:bg-black/40 border border-slate-200 dark:border-white/10"
              />
              <button
                type="button"
                onClick={generateSyncKey}
                className="px-3.5 py-2 rounded-xl eclipze-accent-bg text-white text-xs font-semibold"
              >
                Generate Key
              </button>
              <button
                type="button"
                onClick={applySyncKey}
                className="px-3.5 py-2 rounded-xl bg-emerald-600 text-white text-xs font-semibold"
              >
                Load Key
              </button>
            </div>
            {syncFeedback && <div className="text-xs text-emerald-500 font-medium">{syncFeedback}</div>}
          </div>

          <div className="pt-4 border-t border-slate-200 dark:border-white/[0.06] flex flex-wrap items-center justify-between gap-4">
            <div className="flex flex-wrap items-center gap-2">
              <button
                onClick={onExportBackup}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl eclipze-accent-bg text-white text-xs font-semibold"
              >
                <Download className="w-3.5 h-3.5" />
                Export Profile JSON
              </button>
              <button
                onClick={() => fileRef.current?.click()}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-slate-100 dark:bg-white/10 text-xs font-semibold text-slate-800 dark:text-slate-200"
              >
                <Upload className="w-3.5 h-3.5" />
                Import Profile JSON
              </button>
              <input ref={fileRef} type="file" accept="application/json" onChange={handleFileChange} className="hidden" />
              {importStatus && <span className="text-xs text-emerald-500">{importStatus}</span>}
            </div>

            <button
              onClick={onResetDefaults}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-rose-500/40 text-rose-500 text-xs font-semibold hover:bg-rose-500/10"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Reset All Settings
            </button>
          </div>

          {/* Subtle discreet diagnostics footer trigger for the hidden Learning Academy */}
          <div className="pt-3 border-t border-slate-100 dark:border-white/[0.05] flex items-center justify-between text-[11px] text-slate-500 select-none">
            <button
              type="button"
              onClick={handleDiagTap}
              className="hover:text-slate-300 transition-colors cursor-default"
              title="System build checksum"
            >
              Eclipze OS Build 4.2.0 · Diagnostics Index{diagTaps > 0 ? ` (${5 - diagTaps})` : ''}
            </button>
            <span className="font-mono opacity-60">v4.2-sync</span>
          </div>
        </section>
      )}

      {/* Keyboard Shortcuts Modal */}
      {showShortcutsModal && (
        <div className="fixed inset-0 z-50 bg-black/65 backdrop-blur-sm flex items-center justify-center p-4" onClick={() => setShowShortcutsModal(false)}>
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-2xl bg-white dark:bg-[#11111b] border border-slate-200 dark:border-white/15 p-5 space-y-4 animate-eclipze-pop"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <Keyboard className="w-4 h-4 eclipze-accent-text" />
                Keyboard Shortcuts
              </h3>
              <button onClick={() => setShowShortcutsModal(false)} className="text-slate-400 hover:text-white">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="space-y-2 text-xs">
              {[
                ['Ctrl / Cmd + K', 'Open Command Palette'],
                ['Ctrl / Cmd + Shift + T', 'Reopen Last Closed Tab'],
                [`${settings.panicKey} or Double Escape`, 'Instant Decoy Panic Mode'],
                ['Arrow Keys (Arcade)', 'Control 2048 / Snake / Tetris'],
              ].map(([key, desc]) => (
                <div key={key} className="flex items-center justify-between py-2 border-b border-slate-100 dark:border-white/[0.06]">
                  <span className="text-slate-600 dark:text-slate-300">{desc}</span>
                  <kbd className="px-2 py-1 rounded bg-slate-100 dark:bg-white/10 font-mono text-[11px] font-bold">{key}</kbd>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
