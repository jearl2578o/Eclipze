import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Shield,
  ExternalLink,
  Copy,
  Check,
  Download,
  Globe,
  AlertTriangle,
  Lock,
  Trash2,
  EyeOff,
} from 'lucide-react';
import {
  CLOAK_PRESETS,
  PANIC_SITE_PRESETS,
  applyUrlMask,
  buildCloakDownloadEndpoint,
  buildCloakedWrapperHtml,
  getPanicSiteInfo,
} from '../utils/cloakEngine';
import { DecoyTemplate, ProxySettings } from '../types/proxy';

interface CloakViewProps {
  settings: ProxySettings;
  onUpdateSettings: (patch: Partial<ProxySettings>) => void;
  onApplyPreset: (presetId: string) => void;
  onFetchNewUrl: () => Promise<{ slug: string; label: string }>;
  onActivatePanic: () => void;
  onWipeAllData: () => void;
}

export const CloakView: React.FC<CloakViewProps> = ({
  settings,
  onUpdateSettings,
  onApplyPreset,
  onFetchNewUrl,
  onActivatePanic,
  onWipeAllData,
}) => {
  const [blobUrl, setBlobUrl] = useState<string | null>(null);
  const [copiedBlob, setCopiedBlob] = useState(false);
  const [fetchedSlug, setFetchedSlug] = useState<string | null>(null);
  const [customSlug, setCustomSlug] = useState('/study/module-4');
  const [launchStatus, setLaunchStatus] = useState('');
  const [blobStatus, setBlobStatus] = useState('');
  const [pinDraft, setPinDraft] = useState(settings.pinCode);
  const [blobNonce, setBlobNonce] = useState(0);
  const blobLauncherRef = useRef<HTMLIFrameElement | null>(null);

  const stealthTargetUrl =
    typeof window !== 'undefined' ? `${window.location.origin}/?stealth=1` : '/?stealth=1';
  const activePreset = CLOAK_PRESETS.find((p) => p.id === settings.activeCloakId) || CLOAK_PRESETS[0];
  const effectiveTitle = settings.customCloakTitle || activePreset.title;
  const effectiveIcon = settings.customCloakIcon || activePreset.favicon;

  const wrapperHtml = useMemo(
    () => buildCloakedWrapperHtml(stealthTargetUrl, effectiveTitle, effectiveIcon),
    [stealthTargetUrl, effectiveTitle, effectiveIcon]
  );

  const downloadEndpoint = useMemo(
    () => buildCloakDownloadEndpoint(stealthTargetUrl, effectiveTitle, effectiveIcon),
    [stealthTargetUrl, effectiveTitle, effectiveIcon]
  );

  const downloadFilename = `${
    (effectiveTitle || 'study-portal').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') ||
    'study-portal'
  }.html`;

  const blobLauncherSrcdoc = useMemo(() => {
    const payloadJson = JSON.stringify(wrapperHtml).replace(/</g, '\\u003c');
    const reqNonce = blobNonce;
    return `<!doctype html>
<html>
<head>
<meta charset="utf-8" />
<style>
  * { box-sizing: border-box; margin: 0; padding: 0; font-family: system-ui, -apple-system, sans-serif; }
  html, body { width: 100%; height: 100%; background: transparent; overflow: hidden; }
  a#launch {
    display: flex; align-items: center; justify-content: center; gap: 6px;
    width: 100%; height: 100%; border-radius: 12px;
    background: #4f46e5; color: #ffffff; text-decoration: none;
    font-size: 12px; font-weight: 600; cursor: pointer;
    transition: background 0.15s ease;
  }
  a#launch:hover { background: #6366f1; }
</style>
</head>
<body>
  <a id="launch" href="#" target="_blank" rel="noopener">Launch blob: URL Tab</a>
  <script>
    try {
      var html = ${payloadJson};
      var b = new Blob([html], { type: 'text/html' });
      var u = URL.createObjectURL(b);
      var link = document.getElementById('launch');
      link.href = u;
      parent.postMessage({ type: 'eclipse-blob-ready', nonce: ${reqNonce}, url: u }, '*');
      link.addEventListener('click', function() {
        parent.postMessage({ type: 'eclipse-blob-opened', nonce: ${reqNonce}, url: u }, '*');
      });
    } catch (e) {
      parent.postMessage({ type: 'eclipse-blob-error', nonce: ${reqNonce} }, '*');
    }
  </script>
</body>
</html>`;
  }, [wrapperHtml, blobNonce]);

  useEffect(() => {
    const onMessage = (ev: MessageEvent) => {
      if (ev.source !== blobLauncherRef.current?.contentWindow) return;
      const data = ev.data as { type?: string; url?: string } | null;
      if (data?.type === 'eclipse-blob-ready' && typeof data.url === 'string') {
        setBlobUrl(data.url);
        setCopiedBlob(false);
      } else if (data?.type === 'eclipse-blob-opened') {
        setBlobStatus('Opened inside opaque blob:null tab!');
      } else if (data?.type === 'eclipse-blob-error') {
        setBlobStatus('Could not initialize sandboxed blob launcher — try about:blank or Download HTML.');
      }
    };
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, []);

  const handleAboutBlankLaunch = () => {
    try {
      const win = window.open('about:blank', '_blank');
      if (!win) {
        setLaunchStatus('Popup blocked by browser/iframe sandbox — use "Download Cloaked HTML" or "Launch blob: URL Tab".');
        return;
      }
      const doc = win.document;
      doc.open();
      doc.write(wrapperHtml);
      doc.close();
      setLaunchStatus('Opened cleanly inside an about:blank window.');
    } catch {
      setLaunchStatus('Sandbox restricted new window — click "Download Cloaked HTML" instead.');
    }
  };

  const handleRegenerateBlob = () => {
    setBlobStatus('');
    setBlobNonce((n) => n + 1);
  };

  const handleFetchUrl = async () => {
    const res = await onFetchNewUrl();
    setFetchedSlug(res.slug);
  };

  const handleApplyCustomSlug = async (e: React.FormEvent) => {
    e.preventDefault();
    const normalized = customSlug.startsWith('/') ? customSlug : `/${customSlug}`;
    applyUrlMask(normalized);
    setFetchedSlug(normalized);
    await fetch('/api/cloak/register', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ slug: normalized }),
    }).catch(() => {});
  };

  return (
    <div className="relative z-10 max-w-6xl mx-auto px-4 sm:px-6 py-6 space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-cyan-600 text-white flex items-center justify-center shrink-0">
            <Shield className="w-4 h-4" />
          </div>
          <div>
            <h1 className="text-xl font-bold text-slate-900 dark:text-white">Cloaking &amp; Stealth Studio</h1>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Disguise tab appearance, launch inside about:blank or blob: URLs, or fetch a new masked URL
            </p>
          </div>
        </div>

        <button
          onClick={onActivatePanic}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-bold transition-colors whitespace-nowrap shrink-0"
        >
          <EyeOff className="w-4 h-4" />
          Trigger Decoy Screen ({settings.panicKey})
        </button>
      </div>

      {/* Container Cloakers: about:blank, blob:, Fetch New URL */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {/* about:blank */}
        <div className="p-5 rounded-2xl bg-white dark:bg-[#11111b] border border-slate-200 dark:border-white/[0.08] space-y-3 flex flex-col justify-between">
          <div>
            <h2 className="text-sm font-semibold text-slate-900 dark:text-white">about:blank Cloaker</h2>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
              Embeds Eclipze inside a clean <code className="font-mono">about:blank</code> frame so the browser address bar shows no history or domain.
            </p>
          </div>
          <div className="space-y-2 pt-2">
            <button
              onClick={handleAboutBlankLaunch}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-cyan-600 hover:bg-cyan-500 text-white text-xs font-semibold transition-colors"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              Launch about:blank
            </button>
            <a
              href={downloadEndpoint}
              download={downloadFilename}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2 rounded-xl bg-slate-100 dark:bg-white/[0.06] hover:bg-slate-200 dark:hover:bg-white/[0.1] text-xs font-medium text-slate-800 dark:text-slate-200 transition-colors"
            >
              <Download className="w-3.5 h-3.5" />
              Download Cloaked HTML
            </a>
            {launchStatus && <p className="text-[11px] text-amber-500">{launchStatus}</p>}
          </div>
        </div>

        {/* blob: URL */}
        <div className="p-5 rounded-2xl bg-white dark:bg-[#11111b] border border-slate-200 dark:border-white/[0.08] space-y-3 flex flex-col justify-between">
          <div>
            <h2 className="text-sm font-semibold text-slate-900 dark:text-white">blob: URL Cloaker</h2>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
              Opens an ephemeral <code className="font-mono">blob:null/</code> container with zero site domain exposed and your active spoofed title and icon.
            </p>
          </div>
          <div className="space-y-2 pt-2">
            <iframe
              ref={blobLauncherRef}
              title="Launch blob: URL Tab"
              sandbox="allow-scripts allow-popups allow-popups-to-escape-sandbox"
              srcDoc={blobLauncherSrcdoc}
              className="w-full h-[38px] rounded-xl border-0 overflow-hidden bg-indigo-600"
            />
            <button
              type="button"
              onClick={handleRegenerateBlob}
              className="w-full px-4 py-2 rounded-xl bg-slate-100 dark:bg-white/[0.06] hover:bg-slate-200 dark:hover:bg-white/[0.1] text-slate-700 dark:text-slate-200 text-xs font-medium transition-colors"
            >
              Regenerate blob: URL
            </button>
            {blobUrl && (
              <div className="flex items-center gap-1.5 p-2 rounded-lg bg-slate-100 dark:bg-black/40 border border-slate-200 dark:border-white/10">
                <code className="flex-1 text-[11px] font-mono truncate text-cyan-600 dark:text-cyan-400">
                  {blobUrl}
                </code>
                <button
                  onClick={() => {
                    navigator.clipboard?.writeText(blobUrl);
                    setCopiedBlob(true);
                  }}
                  className="p-1 text-slate-400 hover:text-white"
                  title="Copy blob URL"
                >
                  {copiedBlob ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
                </button>
              </div>
            )}
            {blobStatus && <p className="text-[11px] text-emerald-500">{blobStatus}</p>}
          </div>
        </div>

        {/* Fetch New URL / URL Masker */}
        <div className="p-5 rounded-2xl bg-white dark:bg-[#11111b] border border-slate-200 dark:border-white/[0.08] space-y-3 flex flex-col justify-between">
          <div>
            <h2 className="text-sm font-semibold text-slate-900 dark:text-white">Fetch New Disguised URL</h2>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
              Instantly fetches a fresh academic URL path and updates your address bar slug via History masking.
            </p>
          </div>
          <div className="space-y-2 pt-2">
            <button
              onClick={handleFetchUrl}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold transition-colors"
            >
              <Globe className="w-3.5 h-3.5" />
              Fetch New URL Now
            </button>
            <form onSubmit={handleApplyCustomSlug} className="flex gap-1.5">
              <input
                type="text"
                value={customSlug}
                onChange={(e) => setCustomSlug(e.target.value)}
                className="flex-1 px-2.5 py-1.5 text-xs font-mono rounded-lg bg-slate-50 dark:bg-black/40 border border-slate-200 dark:border-white/10"
              />
              <button type="submit" className="px-3 py-1.5 rounded-lg bg-slate-200 dark:bg-white/10 text-xs font-semibold">
                Set
              </button>
            </form>
            {fetchedSlug && (
              <div className="text-[11px] font-mono text-emerald-600 dark:text-emerald-400 truncate">
                Active URL path: {fetchedSlug}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Tab Cloak Presets */}
      <div className="p-5 rounded-2xl bg-white dark:bg-[#11111b] border border-slate-200 dark:border-white/[0.08] space-y-4">
        <div>
          <h2 className="text-sm font-semibold text-slate-900 dark:text-white">Tab Disguise Presets</h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Changes the browser tab title, icon, and URL path immediately
          </p>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
          {CLOAK_PRESETS.map((preset) => (
            <button
              key={preset.id}
              onClick={() => onApplyPreset(preset.id)}
              className={`flex items-center gap-2.5 p-3 rounded-xl border text-left transition-colors ${
                settings.activeCloakId === preset.id
                  ? 'bg-cyan-600 text-white border-cyan-500'
                  : 'bg-slate-50 dark:bg-white/[0.03] border-slate-200 dark:border-white/10 hover:border-cyan-500/50'
              }`}
            >
              <img src={preset.favicon} alt="" className="w-5 h-5 rounded shrink-0" />
              <div className="min-w-0">
                <div className="text-xs font-semibold truncate">{preset.name}</div>
                <div className={`text-[11px] truncate ${settings.activeCloakId === preset.id ? 'text-cyan-100' : 'text-slate-500'}`}>
                  {preset.category}
                </div>
              </div>
            </button>
          ))}
        </div>

        {/* Custom Title & Favicon Spoofer */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-3 border-t border-slate-200 dark:border-white/[0.06]">
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Custom Tab Title
            </label>
            <input
              type="text"
              value={settings.customCloakTitle}
              onChange={(e) => onUpdateSettings({ customCloakTitle: e.target.value })}
              placeholder="e.g. Algebra II Study Guide"
              className="w-full px-3 py-2 text-xs rounded-xl bg-slate-50 dark:bg-black/40 border border-slate-200 dark:border-white/10"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Custom Favicon Image URL (optional)
            </label>
            <input
              type="text"
              value={settings.customCloakIcon}
              onChange={(e) => onUpdateSettings({ customCloakIcon: e.target.value })}
              placeholder="https://www.google.com/favicon.ico"
              className="w-full px-3 py-2 text-xs rounded-xl bg-slate-50 dark:bg-black/40 border border-slate-200 dark:border-white/10"
            />
          </div>
        </div>
      </div>

      {/* Panic Decoy, PIN Lock & Emergency Wipe */}
      <div className="grid grid-cols-1 lg:grid-cols-4 gap-4">
        <div className="lg:col-span-2 p-5 rounded-2xl bg-white dark:bg-[#11111b] border border-slate-200 dark:border-white/[0.08] space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-amber-500" />
              Panic Key Sites &amp; Tab Favicon Swap
            </h2>
            <div className="flex items-center gap-2 text-xs">
              <span className="text-slate-500">Hotkey:</span>
              <input
                type="text"
                maxLength={1}
                value={settings.panicKey}
                onChange={(e) => onUpdateSettings({ panicKey: e.target.value || '\\' })}
                className="w-12 px-2 py-1 font-mono text-center rounded-lg bg-slate-50 dark:bg-black/40 border border-slate-200 dark:border-white/10 font-bold"
                title="Panic Hotkey (or double-press Esc)"
              />
            </div>
          </div>

          {/* Site Picker Cards (with live icons + previews) */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            {PANIC_SITE_PRESETS.map((site) => {
              const selected = settings.decoyTemplate === site.id;
              return (
                <button
                  key={site.id}
                  type="button"
                  onClick={() =>
                    onUpdateSettings({
                      decoyTemplate: site.id as DecoyTemplate,
                      panicSiteUrl: site.id === 'custom' ? settings.panicSiteUrl || site.defaultUrl : site.defaultUrl,
                    })
                  }
                  className={`flex items-center gap-2 p-2.5 rounded-xl border text-left transition-colors ${
                    selected
                      ? 'bg-amber-500/15 border-amber-500 text-slate-900 dark:text-white'
                      : 'bg-slate-50 dark:bg-white/[0.03] border-slate-200 dark:border-white/10 hover:border-amber-500/50 text-slate-700 dark:text-slate-300'
                  }`}
                >
                  <img src={site.favicon} alt="" className="w-5 h-5 rounded shrink-0" />
                  <div className="min-w-0">
                    <div className="text-[11px] font-semibold truncate">{site.label}</div>
                    <div className="text-[10px] text-slate-500 truncate">{site.subtitle}</div>
                  </div>
                </button>
              );
            })}
          </div>

          {/* Site URL right next to selector + Favicon Swap */}
          {(() => {
            const panicInfo = getPanicSiteInfo(settings.decoyTemplate, settings.panicSiteUrl);
            return (
              <div className="space-y-2.5 pt-2 border-t border-slate-200 dark:border-white/[0.06] text-xs">
                <div className="flex flex-col sm:flex-row sm:items-center gap-2">
                  <div className="flex items-center gap-2 flex-1 px-2.5 py-1.5 rounded-xl bg-slate-50 dark:bg-black/40 border border-slate-200 dark:border-white/10">
                    <img
                      src={panicInfo.favicon}
                      alt=""
                      className="w-5 h-5 rounded shrink-0"
                    />
                    <input
                      type="text"
                      value={settings.panicSiteUrl || ''}
                      onChange={(e) => onUpdateSettings({ panicSiteUrl: e.target.value })}
                      placeholder="https://www.desmos.com/calculator or https://hcpss.instructure.com"
                      className="flex-1 bg-transparent text-xs font-mono text-slate-900 dark:text-white focus:outline-none"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={onActivatePanic}
                    className="px-3.5 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold whitespace-nowrap shrink-0"
                  >
                    Test Panic Now
                  </button>
                </div>
                <label className="flex items-center justify-between cursor-pointer text-slate-600 dark:text-slate-300">
                  <span>Change tab favicon to this site &amp; open URL next to it on panic</span>
                  <input
                    type="checkbox"
                    checked={settings.panicOpenExternal !== false}
                    onChange={(e) => onUpdateSettings({ panicOpenExternal: e.target.checked })}
                  />
                </label>
              </div>
            );
          })()}
        </div>

        <div className="p-5 rounded-2xl bg-white dark:bg-[#11111b] border border-slate-200 dark:border-white/[0.08] space-y-3">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-2">
            <Lock className="w-4 h-4 text-indigo-500" />
            Session PIN &amp; Anti-Close
          </h2>
          <div className="space-y-3 text-xs">
            <div className="flex gap-2">
              <input
                type="password"
                maxLength={6}
                value={pinDraft}
                onChange={(e) => setPinDraft(e.target.value)}
                placeholder="4-digit PIN (blank = off)"
                className="flex-1 px-3 py-2 rounded-lg bg-slate-50 dark:bg-black/40 border border-slate-200 dark:border-white/10 font-mono"
              />
              <button
                onClick={() => onUpdateSettings({ pinCode: pinDraft.trim() })}
                className="px-3 py-2 rounded-lg bg-indigo-600 text-white font-semibold"
              >
                Save
              </button>
            </div>
            <label className="flex items-center justify-between cursor-pointer pt-1">
              <span className="text-slate-600 dark:text-slate-300">Confirm before closing tab</span>
              <input
                type="checkbox"
                checked={settings.antiClose}
                onChange={(e) => onUpdateSettings({ antiClose: e.target.checked })}
              />
            </label>
          </div>
        </div>

        <div className="p-5 rounded-2xl bg-white dark:bg-[#11111b] border border-slate-200 dark:border-white/[0.08] space-y-3 flex flex-col justify-between">
          <div>
            <h2 className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-2">
              <Trash2 className="w-4 h-4 text-rose-500" />
              Instant Session Wipe
            </h2>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              Permanently erase all browsing history, Stream queues, Movies progress, and custom bookmarks.
            </p>
          </div>
          <button
            onClick={onWipeAllData}
            className="w-full px-4 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-semibold transition-colors"
          >
            Wipe All Local Session Data
          </button>
        </div>
      </div>
    </div>
  );
};
