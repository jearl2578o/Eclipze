import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  RotateCw,
  Home,
  Star,
  Lock,
  BookOpen,
  Code2,
  Columns2,
  Maximize2,
  Minimize2,
  ZoomIn,
  ZoomOut,
  Download,
  History,
  Trash2,
  X,
  Globe,
  Search,
  ExternalLink,
  Eraser,
  Activity,
  Volume2,
  Square,
  Link2,
  Shield,
  ShieldOff,
  Server,
  FolderDown,
  MoreHorizontal,
} from 'lucide-react';
import { SEARCH_ENGINES } from '../data/catalog';
import {
  BookmarkItem,
  BrowserTab,
  DownloadRecord,
  HistoryEntry,
  ProxyNodeId,
  ProxySettings,
  SearchEngineId,
  TransportMode,
} from '../types/proxy';
import {
  buildProxyRequestUrl,
  formatStealthDisplayUrl,
  isBareHostOrUrl,
  normalizeInputToUrl,
} from '../utils/uvCodec';

interface BrowserViewProps {
  tab: BrowserTab;
  settings: ProxySettings;
  bookmarks: BookmarkItem[];
  history: HistoryEntry[];
  onNavigateTab: (tabId: string, url: string) => void;
  onSearchTab: (tabId: string, query: string, engine?: SearchEngineId) => void;
  onBackTab: (tabId: string) => void;
  onForwardTab: (tabId: string) => void;
  onUpdateTab: (tabId: string, patch: Partial<BrowserTab>) => void;
  onChangeSearchEngine: (engine: SearchEngineId) => void;
  onChangeProxyNode?: (node: ProxyNodeId) => void;
  onToggleSearchMode: (mode: 'clean-search' | 'live-frame') => void;
  onToggleBookmark: (title: string, url: string) => void;
  onClearHistory: () => void;
  onRemoveHostHistory?: (host: string) => void;
  onOpenInNewTab?: (url: string) => void;
  downloadsCount?: number;
  onOpenDownloads?: () => void;
  onRecordDownload?: (record: DownloadRecord) => void;
  onGoHome: () => void;
  onNotify?: (msg: string) => void;
}

interface SearchResultItem {
  title: string;
  url: string;
  snippet: string;
  host: string;
}

interface ReaderPayload {
  title: string;
  url: string;
  host: string;
  paragraphs: string[];
}

interface SourcePayload {
  status: number;
  statusText: string;
  finalUrl: string;
  elapsedMs: number;
  headers: Record<string, string>;
  source: string;
}

const START_SITES = [
  { name: 'Google', url: 'https://www.google.com' },
  { name: 'DuckDuckGo', url: 'https://html.duckduckgo.com/html/' },
  { name: 'Roblox', url: 'https://www.roblox.com/' },
  { name: 'YouTube', url: 'https://www.youtube.com/' },
  { name: 'Wikipedia', url: 'https://en.wikipedia.org/wiki/Main_Page' },
  { name: 'GitHub', url: 'https://github.com/explore' },
  { name: 'Discord', url: 'https://discord.com/app' },
  { name: 'Xbox Cloud', url: 'https://play.xbox.com/' },
  { name: 'GeForce NOW', url: 'https://play.geforcenow.com/mall/' },
  { name: 'Bloxd.io', url: 'https://bloxd.io/' },
];

function looksLikeDomainOrUrl(input: string): boolean {
  return isBareHostOrUrl(input);
}

export const BrowserView: React.FC<BrowserViewProps> = ({
  tab,
  settings,
  bookmarks,
  history,
  onNavigateTab,
  onSearchTab,
  onBackTab,
  onForwardTab,
  onUpdateTab,
  onChangeSearchEngine,
  onChangeProxyNode,
  onToggleSearchMode,
  onToggleBookmark,
  onClearHistory,
  onRemoveHostHistory,
  onOpenInNewTab,
  downloadsCount = 0,
  onOpenDownloads,
  onRecordDownload,
  onGoHome,
  onNotify,
}) => {
  const [addressInput, setAddressInput] = useState(tab.searchQuery || tab.url);
  const [splitInput, setSplitInput] = useState(tab.splitUrl || '');
  const [splitHistory, setSplitHistory] = useState<Array<{ url: string; query?: string }>>(() =>
    tab.splitUrl ? [{ url: tab.splitUrl }] : []
  );
  const [splitHistoryIdx, setSplitHistoryIdx] = useState(() => (tab.splitUrl ? 0 : -1));
  const [splitTransport, setSplitTransport] = useState<TransportMode>(tab.transport === 'reader' ? 'uv-proxy' : tab.transport);
  const [splitReloadNonce, setSplitReloadNonce] = useState(0);
  const [splitSearchResults, setSplitSearchResults] = useState<SearchResultItem[]>([]);
  const [splitSearchLoading, setSplitSearchLoading] = useState(false);
  const [splitReaderData, setSplitReaderData] = useState<ReaderPayload | null>(null);
  const [splitReaderLoading, setSplitReaderLoading] = useState(false);
  const [reloadNonce, setReloadNonce] = useState(0);
  const [showStealthUrl, setShowStealthUrl] = useState(false);
  const [showInspector, setShowInspector] = useState(false);
  const [showHistoryDrawer, setShowHistoryDrawer] = useState(false);
  const [showDiagModal, setShowDiagModal] = useState(false);
  const [diagTarget, setDiagTarget] = useState(tab.url && !tab.url.startsWith('eclipse://') ? tab.url : 'https://en.wikipedia.org');
  const [diagResult, setDiagResult] = useState<{
    reachable: boolean;
    status?: number;
    latencyMs?: number;
    server?: string;
    xFrameOptions?: string;
    csp?: string;
    error?: string;
  } | null>(null);
  const [diagLoading, setDiagLoading] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [iframeLoading, setIframeLoading] = useState(false);
  const [blockedCount, setBlockedCount] = useState(0);
  const [showToolsMenu, setShowToolsMenu] = useState(false);
  const [readerData, setReaderData] = useState<ReaderPayload | null>(null);
  const [readerLoading, setReaderLoading] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [sourceData, setSourceData] = useState<SourcePayload | null>(null);
  const [sourceLoading, setSourceLoading] = useState(false);
  const [searchResults, setSearchResults] = useState<SearchResultItem[]>([]);
  const [searchLoading, setSearchLoading] = useState(false);
  const [proxyNodes, setProxyNodes] = useState<Array<{ id: ProxyNodeId; label: string; region: string; latencyMs: number; healthy: boolean }>>([
    { id: 'auto', label: 'Auto', region: 'Smart Edge', latencyMs: 18, healthy: true },
    { id: 'us-east', label: 'US East', region: 'Virginia', latencyMs: 22, healthy: true },
    { id: 'us-west', label: 'US West', region: 'Oregon', latencyMs: 31, healthy: true },
    { id: 'eu-central', label: 'EU Central', region: 'Frankfurt', latencyMs: 54, healthy: true },
  ]);
  const [siteShieldMap, setSiteShieldMap] = useState<Record<string, boolean>>(() => {
    try {
      const raw = localStorage.getItem('eclipse_site_shield_v1');
      return raw ? JSON.parse(raw) : {};
    } catch {
      return {};
    }
  });
  const containerRef = useRef<HTMLDivElement>(null);
  const mainIframeRef = useRef<HTMLIFrameElement>(null);
  const splitIframeRef = useRef<HTMLIFrameElement>(null);
  const toolsMenuRef = useRef<HTMLDivElement>(null);

  const currentHost = (() => {
    try {
      if (!tab.url || tab.url.startsWith('eclipse://')) return '';
      return new URL(tab.url).hostname.replace(/^www\./i, '').toLowerCase();
    } catch {
      return '';
    }
  })();

  const activeProxyNode: ProxyNodeId = settings.proxyNode || 'auto';
  const siteAdblockEnabled = currentHost && currentHost in siteShieldMap ? siteShieldMap[currentHost] : settings.adblock;

  useEffect(() => {
    try {
      localStorage.setItem('eclipse_site_shield_v1', JSON.stringify(siteShieldMap));
    } catch {}
  }, [siteShieldMap]);

  useEffect(() => {
    fetch('/api/proxy/nodes')
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (Array.isArray(d?.nodes)) setProxyNodes(d.nodes);
      })
      .catch(() => {});
  }, [reloadNonce]);

  const activeSplitEntry = splitHistoryIdx >= 0 ? splitHistory[splitHistoryIdx] : null;
  const activeSplitUrl = activeSplitEntry?.url || '';
  const activeSplitQuery = activeSplitEntry?.query;

  const navigateSplitUrl = (rawUrl: string, query?: string) => {
    const resolved = normalizeInputToUrl(rawUrl, settings.searchEngine, settings.forceHttps);
    if (!resolved) return;
    setSplitHistory((prev) => {
      const next = [...prev.slice(0, splitHistoryIdx + 1), { url: resolved, query }];
      setSplitHistoryIdx(next.length - 1);
      return next;
    });
    setSplitInput(query || resolved);
    onUpdateTab(tab.id, { isSplit: true, splitUrl: resolved });
  };

  const submitSplitBar = (rawInput: string) => {
    const raw = rawInput.trim();
    if (!raw) return;
    if (looksLikeDomainOrUrl(raw)) {
      navigateSplitUrl(raw);
    } else if (settings.browserSearchMode === 'clean-search') {
      navigateSplitUrl(raw, raw);
    } else {
      navigateSplitUrl(raw);
    }
  };

  const resetSplitHome = () => {
    setSplitHistory([]);
    setSplitHistoryIdx(-1);
    setSplitInput('');
    onUpdateTab(tab.id, { splitUrl: '' });
  };

  const runNodeDiagnostics = async (targetUrl?: string) => {
    const urlToTest = (targetUrl || diagTarget || 'https://en.wikipedia.org').trim();
    setShowDiagModal(true);
    setDiagLoading(true);
    try {
      const resp = await fetch(`/api/network/inspect?url=${encodeURIComponent(urlToTest)}`);
      const data = await resp.json();
      setDiagResult(data);
    } catch {
      setDiagResult({ reachable: false, error: 'Node check failed' });
    } finally {
      setDiagLoading(false);
    }
  };

  const handleCleanSiteStorage = async () => {
    try {
      if (currentHost) {
        await fetch('/api/proxy/reset-site', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ host: currentHost }),
        }).catch(() => {});
        try {
          mainIframeRef.current?.contentWindow?.postMessage({ type: 'ECLIPSE_CLEAR_SITE_STORAGE' }, '*');
        } catch {}
        onRemoveHostHistory?.(currentHost);
        setReloadNonce((n) => n + 1);
        onNotify?.(`Cleared cookies, storage & cache for ${currentHost}`);
      } else {
        onClearHistory();
        onNotify?.('Browsing history & cache cleared cleanly.');
      }
    } catch {}
  };

  const toggleCurrentSiteShield = () => {
    if (!currentHost) {
      onNotify?.('Open a website first to customize per-site shield');
      return;
    }
    const nextVal = !siteAdblockEnabled;
    setSiteShieldMap((prev) => ({ ...prev, [currentHost]: nextVal }));
    setReloadNonce((n) => n + 1);
    onNotify?.(`${nextVal ? 'Enabled' : 'Paused'} Ad & Pop-up Shield for ${currentHost}`);
  };

  useEffect(() => {
    setAddressInput(tab.searchQuery || tab.url);
    setBlockedCount(0);
  }, [tab.url, tab.searchQuery, tab.id]);

  // Reset/sync split pane history only when switching tabs
  useEffect(() => {
    if (tab.splitUrl) {
      setSplitHistory([{ url: tab.splitUrl }]);
      setSplitHistoryIdx(0);
      setSplitInput(tab.splitUrl);
    } else {
      setSplitHistory([]);
      setSplitHistoryIdx(-1);
      setSplitInput('');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab.id]);

  // Stop speech synthesis on unmount or page leave
  useEffect(() => () => {
    window.speechSynthesis?.cancel();
  }, []);

  // Clean Search API call (honors SafeSearch setting)
  useEffect(() => {
    if (!tab.searchQuery || settings.browserSearchMode !== 'clean-search') {
      setSearchResults([]);
      return;
    }
    let cancelled = false;
    setSearchLoading(true);
    fetch(
      `/api/search?q=${encodeURIComponent(tab.searchQuery)}&engine=${encodeURIComponent(settings.searchEngine)}&safesearch=${settings.safeSearch ? '1' : '0'}`
    )
      .then((r) => r.json())
      .then((d) => {
        if (!cancelled) setSearchResults(Array.isArray(d.results) ? d.results : []);
      })
      .catch(() => {
        if (!cancelled) setSearchResults([]);
      })
      .finally(() => {
        if (!cancelled) setSearchLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [tab.searchQuery, settings.searchEngine, settings.browserSearchMode, settings.safeSearch, reloadNonce]);

  // Clean Search API call for Split Screen pane
  useEffect(() => {
    if (!tab.isSplit || !activeSplitQuery || settings.browserSearchMode !== 'clean-search') {
      setSplitSearchResults([]);
      return;
    }
    let cancelled = false;
    setSplitSearchLoading(true);
    fetch(
      `/api/search?q=${encodeURIComponent(activeSplitQuery)}&engine=${encodeURIComponent(settings.searchEngine)}&safesearch=${settings.safeSearch ? '1' : '0'}`
    )
      .then((r) => r.json())
      .then((d) => {
        if (!cancelled) setSplitSearchResults(Array.isArray(d.results) ? d.results : []);
      })
      .catch(() => {
        if (!cancelled) setSplitSearchResults([]);
      })
      .finally(() => {
        if (!cancelled) setSplitSearchLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [tab.isSplit, activeSplitQuery, settings.searchEngine, settings.browserSearchMode, settings.safeSearch, splitReloadNonce]);

  // Reader Mode for Split Screen pane
  useEffect(() => {
    if (!tab.isSplit || splitTransport !== 'reader' || !activeSplitUrl || activeSplitQuery) {
      setSplitReaderData(null);
      return;
    }
    let cancelled = false;
    setSplitReaderLoading(true);
    fetch(`/api/reader?url=${encodeURIComponent(activeSplitUrl)}`)
      .then((r) => r.json())
      .then((data) => {
        if (!cancelled) setSplitReaderData(data.error ? null : data);
      })
      .catch(() => {
        if (!cancelled) setSplitReaderData(null);
      })
      .finally(() => {
        if (!cancelled) setSplitReaderLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [tab.isSplit, splitTransport, activeSplitUrl, activeSplitQuery, splitReloadNonce]);

  // Listen for in-iframe navigation & error recovery events
  useEffect(() => {
    const onMessage = (ev: MessageEvent) => {
      if (
        ev.data &&
        ev.data.type === 'ECLIPSE_PROXY_NAV' &&
        typeof ev.data.url === 'string' &&
        /^https?:\/\//i.test(ev.data.url.trim())
      ) {
        if (splitIframeRef.current?.contentWindow && ev.source === splitIframeRef.current.contentWindow) {
          navigateSplitUrl(ev.data.url);
        } else {
          onNavigateTab(tab.id, ev.data.url);
        }
        return;
      }

      if (
        ev.data &&
        ev.data.type === 'ECLIPSE_PROXY_TITLE' &&
        typeof ev.data.title === 'string' &&
        ev.data.title.trim()
      ) {
        if (!splitIframeRef.current?.contentWindow || ev.source !== splitIframeRef.current.contentWindow) {
          onUpdateTab(tab.id, { title: ev.data.title.trim().slice(0, 120) });
        }
        return;
      }

      if (
        ev.data &&
        ev.data.type === 'ECLIPSE_PROXY_URL_SYNC' &&
        typeof ev.data.url === 'string' &&
        /^https?:\/\//i.test(ev.data.url.trim())
      ) {
        if (splitIframeRef.current?.contentWindow && ev.source === splitIframeRef.current.contentWindow) {
          setSplitInput(ev.data.url.trim());
        } else {
          setAddressInput(ev.data.url.trim());
          if (typeof ev.data.title === 'string' && ev.data.title.trim()) {
            onUpdateTab(tab.id, { title: ev.data.title.trim().slice(0, 120) });
          }
        }
        return;
      }

      if (ev.data && ev.data.type === 'ECLIPZE_REDIRECT_BLOCKED') {
        setBlockedCount((c) => c + 1);
        return;
      }

      if (ev.data && ev.data.type === 'ECLIPSE_PROXY_ERROR_ACTION') {
        const action = String(ev.data.action || '');
        const actionUrl = typeof ev.data.url === 'string' && /^https?:\/\//i.test(ev.data.url) ? ev.data.url : tab.url;
        if (action === 'retry') {
          setReloadNonce((n) => n + 1);
          onNotify?.('Retrying proxied connection...');
        } else if (action === 'switch-node') {
          const order: ProxyNodeId[] = ['auto', 'us-east', 'us-west', 'eu-central'];
          const nextNode = order[(order.indexOf(activeProxyNode) + 1) % order.length];
          onChangeProxyNode?.(nextNode);
          setReloadNonce((n) => n + 1);
          onNotify?.(`Switched proxy node to ${nextNode.toUpperCase()}`);
        } else if (action === 'new-tab' && actionUrl) {
          onOpenInNewTab?.(actionUrl);
        }
      }
    };
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab.id, tab.url, activeProxyNode, onNavigateTab, onUpdateTab, onChangeProxyNode, onOpenInNewTab, splitHistoryIdx]);

  // Fetch Reader Mode content whenever transport === 'reader'
  useEffect(() => {
    if (tab.transport !== 'reader' || !tab.url || tab.url.startsWith('eclipse://') || tab.searchQuery) {
      setReaderData(null);
      return;
    }
    let cancelled = false;
    setReaderLoading(true);
    fetch(`/api/reader?url=${encodeURIComponent(tab.url)}`)
      .then((r) => r.json())
      .then((data) => {
        if (!cancelled) setReaderData(data.error ? null : data);
      })
      .catch(() => {
        if (!cancelled) setReaderData(null);
      })
      .finally(() => {
        if (!cancelled) setReaderLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [tab.transport, tab.url, tab.searchQuery, reloadNonce]);

  const handleAddressSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const raw = addressInput.trim();
    if (!raw) return;
    if (tab.transport === 'reader') {
      onUpdateTab(tab.id, {
        transport: settings.defaultTransport === 'reader' ? 'uv-proxy' : settings.defaultTransport,
      });
    }
    if (looksLikeDomainOrUrl(raw)) {
      const resolved = normalizeInputToUrl(raw, settings.searchEngine, settings.forceHttps);
      if (resolved) onNavigateTab(tab.id, resolved);
    } else if (settings.browserSearchMode === 'clean-search') {
      onSearchTab(tab.id, raw, settings.searchEngine);
    } else {
      const resolved = normalizeInputToUrl(raw, settings.searchEngine, settings.forceHttps);
      if (resolved) onNavigateTab(tab.id, resolved);
    }
  };

  const handleEngineSwitch = (nextEng: SearchEngineId) => {
    onChangeSearchEngine(nextEng);
    if (!tab.searchQuery && tab.url && !tab.url.startsWith('eclipse://')) {
      try {
        const u = new URL(tab.url);
        const isSearchPage =
          (u.hostname.includes('google.') && u.pathname.startsWith('/search')) ||
          (u.hostname.includes('bing.') && u.pathname.startsWith('/search')) ||
          (u.hostname.includes('brave.') && u.pathname.startsWith('/search')) ||
          (u.hostname.includes('duckduckgo.') && u.searchParams.has('q')) ||
          (u.hostname.includes('wikipedia.') && u.searchParams.has('search')) ||
          (u.hostname.includes('github.') && u.pathname === '/search');
        const activeQ = isSearchPage ? (u.searchParams.get('q') || u.searchParams.get('search') || '').trim() : '';
        if (activeQ) {
          onNavigateTab(tab.id, normalizeInputToUrl(activeQ, nextEng, settings.forceHttps));
        }
      } catch {}
    }
  };

  const handleInspectSource = () => {
    if (showInspector) {
      setShowInspector(false);
      return;
    }
    setShowInspector(true);
    if (!tab.url || tab.url.startsWith('eclipse://')) return;
    setSourceLoading(true);
    fetch(`/api/source?url=${encodeURIComponent(tab.url)}`)
      .then((r) => r.json())
      .then((d) => setSourceData(d.error ? null : d))
      .catch(() => setSourceData(null))
      .finally(() => setSourceLoading(false));
  };

  const handleDownloadSnapshot = async () => {
    if (!tab.url || tab.url.startsWith('eclipse://')) return;
    try {
      const resp = await fetch(`/api/source?url=${encodeURIComponent(tab.url)}`);
      const json = await resp.json();
      const htmlText = String(json.source || '');
      const filename = `${(currentHost || 'snapshot').replace(/[^a-z0-9.-]/gi, '_')}-${Date.now()}.html`;
      const blob = new Blob([htmlText], { type: 'text/html' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      onRecordDownload?.({
        id: `dl-${Date.now()}`,
        title: tab.title || currentHost || 'HTML Snapshot',
        filename,
        url: tab.url,
        mimeType: 'text/html',
        sizeBytes: blob.size,
        downloadedAt: Date.now(),
        content: htmlText.slice(0, 250000),
      });
      onNotify?.(`Saved ${filename} to Downloads drawer`);
    } catch {}
  };

  const toggleReadAloud = () => {
    if (!readerData) return;
    const synth = window.speechSynthesis;
    if (!synth) return;
    if (isSpeaking) {
      synth.cancel();
      setIsSpeaking(false);
      return;
    }
    const text = `${readerData.title}. ${readerData.paragraphs.join(' ')}`.slice(0, 6000);
    const utt = new SpeechSynthesisUtterance(text);
    utt.onend = () => setIsSpeaking(false);
    utt.onerror = () => setIsSpeaking(false);
    synth.cancel();
    synth.speak(utt);
    setIsSpeaking(true);
  };

  const copyShareProxyUrl = () => {
    if (!baseProxySrc) return;
    const full = `${window.location.origin}${baseProxySrc}`;
    navigator.clipboard?.writeText(full);
    onNotify?.('Copied proxied page link to clipboard');
  };

  const toggleFullscreen = () => {
    if (!document.fullscreenElement && containerRef.current) {
      containerRef.current.requestFullscreen?.().catch(() => {});
      setIsFullscreen(true);
    } else if (document.fullscreenElement) {
      document.exitFullscreen?.().catch(() => {});
      setIsFullscreen(false);
    }
  };

  const isBookmarked = bookmarks.some((b) => b.url === tab.url);
  const canGoBack = tab.historyIndex > 0;
  const canGoForward = tab.historyIndex < tab.history.length - 1;

  const baseProxySrc =
    tab.url && !tab.url.startsWith('eclipse://')
      ? buildProxyRequestUrl(tab.url, tab.transport, {
          adblock: siteAdblockEnabled,
          noJs: settings.noJs,
          userAgent: settings.userAgent,
          node: activeProxyNode,
        })
      : '';

  const activeProxySrc =
    baseProxySrc && tab.transport !== 'direct-frame' ? `${baseProxySrc}&_r=${reloadNonce}` : baseProxySrc;

  const baseSplitProxySrc =
    tab.isSplit && activeSplitUrl && !activeSplitUrl.startsWith('eclipse://')
      ? buildProxyRequestUrl(activeSplitUrl, splitTransport, {
          adblock: settings.adblock,
          noJs: settings.noJs,
          userAgent: settings.userAgent,
          node: activeProxyNode,
        })
      : '';

  const splitProxySrc =
    baseSplitProxySrc && splitTransport !== 'direct-frame'
      ? `${baseSplitProxySrc}&_r=${splitReloadNonce}`
      : baseSplitProxySrc;

  const showingCleanSearch = Boolean(tab.searchQuery && settings.browserSearchMode === 'clean-search');

  useEffect(() => {
    if (!activeProxySrc || tab.transport === 'reader' || showingCleanSearch) {
      setIframeLoading(false);
      return;
    }
    setIframeLoading(true);
    const timeoutId = window.setTimeout(() => setIframeLoading(false), 12000);
    return () => window.clearTimeout(timeoutId);
  }, [activeProxySrc, tab.transport, showingCleanSearch]);

  useEffect(() => {
    if (!showToolsMenu) return;
    const handlePointerDown = (e: MouseEvent) => {
      if (toolsMenuRef.current && !toolsMenuRef.current.contains(e.target as Node)) {
        setShowToolsMenu(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setShowToolsMenu(false);
    };
    window.addEventListener('mousedown', handlePointerDown);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('mousedown', handlePointerDown);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [showToolsMenu]);

  const readerWordCount = readerData
    ? readerData.paragraphs.join(' ').trim().split(/\s+/).filter(Boolean).length
    : 0;
  const readerMinutes = Math.max(1, Math.ceil(readerWordCount / 220));

  return (
    <div ref={containerRef} className="relative z-10 flex flex-col h-[calc(100dvh-var(--eclipse-topbar-h,52px))] bg-slate-50 dark:bg-[#090910]">
      {/* Browser Control Toolbar */}
      <div className="flex flex-wrap items-center gap-2 px-3 py-2 border-b bg-white dark:bg-[#11111b] border-slate-200 dark:border-white/[0.08]">
        <div className="flex items-center gap-1">
          <button
            onClick={() => onBackTab(tab.id)}
            disabled={!canGoBack}
            className="p-2 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/10 disabled:opacity-30 transition-colors"
            title="Back"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          <button
            onClick={() => onForwardTab(tab.id)}
            disabled={!canGoForward}
            className="p-2 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/10 disabled:opacity-30 transition-colors"
            title="Forward"
          >
            <ArrowRight className="w-4 h-4" />
          </button>
          <button
            onClick={() => setReloadNonce((n) => n + 1)}
            className="p-2 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/10 transition-colors"
            title="Reload page"
          >
            <RotateCw className="w-4 h-4" />
          </button>
          <button
            onClick={onGoHome}
            className="p-2 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/10 transition-colors"
            title="Home"
          >
            <Home className="w-4 h-4" />
          </button>
        </div>

        {/* Address Bar */}
        <form onSubmit={handleAddressSubmit} className="flex-1 min-w-[230px] flex items-center gap-2 px-3 py-1 rounded-xl bg-slate-100 dark:bg-black/40 border border-slate-200 dark:border-white/10 focus-within:border-indigo-500">
          <button
            type="button"
            onClick={() => setShowStealthUrl((s) => !s)}
            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold tracking-wide shrink-0 transition-colors ${
              tab.transport === 'direct-frame'
                ? 'bg-amber-500/15 text-amber-600 dark:text-amber-400'
                : 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-400'
            }`}
            title={
              tab.transport === 'direct-frame'
                ? 'Direct Embed active (not routed through proxy server) — switch to UV XOR Proxy for proxying'
                : `Proxied via ${tab.transport === 'b64-proxy' ? 'Base64' : 'UV XOR'} (click to toggle stealth URL)`
            }
          >
            <Lock className="w-3 h-3" />
            <span className="hidden sm:inline">{tab.transport === 'direct-frame' ? 'DIRECT' : 'ECLIPZED'}</span>
          </button>
          <input
            type="text"
            value={showStealthUrl ? formatStealthDisplayUrl(addressInput, tab.transport) : addressInput}
            onChange={(e) => {
              setShowStealthUrl(false);
              setAddressInput(e.target.value);
            }}
            placeholder={`Search ${SEARCH_ENGINES.find((s) => s.id === settings.searchEngine)?.label} or enter URL...`}
            className="flex-1 bg-transparent py-1 text-xs font-mono text-slate-900 dark:text-slate-100 focus:outline-none min-w-0"
          />
          <select
            value={settings.searchEngine}
            onChange={(e) => handleEngineSwitch(e.target.value as SearchEngineId)}
            className="text-[11px] font-medium bg-white dark:bg-white/5 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-white/10 rounded-md px-2 py-1 focus:outline-none"
            aria-label="Browser search engine"
          >
            {SEARCH_ENGINES.map((se) => (
              <option key={se.id} value={se.id} className="bg-white dark:bg-slate-900">
                {se.label}
              </option>
            ))}
          </select>
          <button
            type="button"
            onClick={() => onToggleBookmark(tab.title || tab.url, tab.url)}
            className={`p-1 rounded-md transition-colors ${
              isBookmarked ? 'text-amber-500' : 'text-slate-400 hover:text-slate-700 dark:hover:text-slate-200'
            }`}
            title={isBookmarked ? 'Remove bookmark' : 'Bookmark this page'}
          >
            <Star className="w-3.5 h-3.5" fill={isBookmarked ? 'currentColor' : 'none'} />
          </button>
        </form>

        {/* Toolbar Controls */}
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            onClick={() => onToggleSearchMode(settings.browserSearchMode === 'clean-search' ? 'live-frame' : 'clean-search')}
            className={`px-2.5 py-1.5 rounded-lg text-[11px] font-semibold border transition-colors whitespace-nowrap shrink-0 ${
              settings.browserSearchMode === 'clean-search'
                ? 'bg-emerald-600/15 border-emerald-500/40 text-emerald-600 dark:text-emerald-400'
                : 'bg-slate-100 dark:bg-white/5 border-slate-200 dark:border-white/10 text-slate-600 dark:text-slate-300'
            }`}
            title="Switch between Clean Search results and Live Proxy Frame"
          >
            {settings.browserSearchMode === 'clean-search' ? 'Clean Search' : 'Live Frame'}
          </button>

          <select
            value={tab.transport}
            onChange={(e) => onUpdateTab(tab.id, { transport: e.target.value as TransportMode })}
            className="text-xs font-medium bg-slate-100 dark:bg-white/5 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-white/10 rounded-lg px-2.5 py-1.5 focus:outline-none"
            title="Proxy transport engine"
          >
            <option value="uv-proxy" className="bg-white dark:bg-slate-900">UV XOR Proxy</option>
            <option value="b64-proxy" className="bg-white dark:bg-slate-900">Base64 Proxy</option>
            <option value="reader" className="bg-white dark:bg-slate-900">Reader Mode</option>
            <option value="direct-frame" className="bg-white dark:bg-slate-900">Direct Embed</option>
          </select>

          <div className="inline-flex items-center gap-1 bg-slate-100 dark:bg-white/5 border border-slate-200 dark:border-white/10 rounded-lg px-2 py-1">
            <Server className="w-3.5 h-3.5 text-indigo-500 shrink-0" />
            <select
              value={activeProxyNode}
              onChange={(e) => {
                onChangeProxyNode?.(e.target.value as ProxyNodeId);
                setReloadNonce((n) => n + 1);
              }}
              className="text-xs font-medium bg-transparent text-slate-700 dark:text-slate-200 focus:outline-none tabular-nums"
              title="Proxy Server Node & Auto-Failover"
              aria-label="Proxy server node"
            >
              {proxyNodes.map((n) => (
                <option key={n.id} value={n.id} className="bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100">
                  {n.label} · {n.latencyMs}ms
                </option>
              ))}
            </select>
          </div>

          <button
            type="button"
            onClick={toggleCurrentSiteShield}
            className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-semibold border transition-colors whitespace-nowrap shrink-0 ${
              siteAdblockEnabled
                ? 'bg-emerald-600/15 border-emerald-500/40 text-emerald-600 dark:text-emerald-400'
                : 'bg-slate-100 dark:bg-white/5 border-slate-200 dark:border-white/10 text-slate-500 dark:text-slate-400'
            }`}
            title={
              currentHost
                ? `Ad, Tracker & Pop-up Shield (${currentHost}): ${siteAdblockEnabled ? 'ON' : 'OFF'}`
                : 'Ad, Tracker & Pop-up Shield'
            }
          >
            {siteAdblockEnabled ? <Shield className="w-3.5 h-3.5" /> : <ShieldOff className="w-3.5 h-3.5" />}
            <span className="hidden xl:inline">{siteAdblockEnabled ? 'Shield On' : 'Shield Off'}</span>
            {blockedCount > 0 && (
              <span className="px-1.5 py-0.2 rounded-full bg-emerald-500/20 text-[10px] font-mono tabular-nums">
                {blockedCount}
              </span>
            )}
          </button>

          <button
            onClick={() => onUpdateTab(tab.id, { transport: tab.transport === 'reader' ? 'uv-proxy' : 'reader' })}
            className={`p-2 rounded-lg transition-colors shrink-0 ${
              tab.transport === 'reader' ? 'bg-indigo-600 text-white' : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/10'
            }`}
            title="Reader Mode"
          >
            <BookOpen className="w-4 h-4" />
          </button>

          <button
            onClick={() => onUpdateTab(tab.id, { isSplit: !tab.isSplit })}
            className={`p-2 rounded-lg transition-colors shrink-0 ${
              tab.isSplit ? 'bg-indigo-600 text-white' : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/10'
            }`}
            title="Split-Screen Dual Browser"
          >
            <Columns2 className="w-4 h-4" />
          </button>

          <button
            onClick={() => setShowHistoryDrawer((h) => !h)}
            className={`p-2 rounded-lg transition-colors shrink-0 ${
              showHistoryDrawer ? 'bg-indigo-600 text-white' : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/10'
            }`}
            title="Browsing History"
          >
            <History className="w-4 h-4" />
          </button>

          <div className="relative shrink-0" ref={toolsMenuRef}>
            <button
              type="button"
              onClick={() => setShowToolsMenu((v) => !v)}
              className={`relative inline-flex items-center gap-1 px-2 py-2 rounded-lg transition-colors whitespace-nowrap shrink-0 ${
                showToolsMenu || showInspector
                  ? 'bg-indigo-600 text-white'
                  : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/10'
              }`}
              title="Browser tools, zoom & site actions"
              aria-expanded={showToolsMenu}
            >
              <MoreHorizontal className="w-4 h-4" />
              {downloadsCount > 0 && !showToolsMenu && (
                <span className="absolute top-1.5 right-1.5 w-1.5 h-1.5 rounded-full bg-indigo-500" />
              )}
            </button>

            {showToolsMenu && (
              <div className="absolute right-0 top-full mt-1.5 w-60 rounded-xl bg-white dark:bg-[#131320] border border-slate-200 dark:border-white/10 shadow-xl p-1.5 z-50 space-y-1">
                <div className="flex items-center justify-between px-2.5 py-1.5 rounded-lg bg-slate-50 dark:bg-white/[0.04]">
                  <span className="text-xs font-medium text-slate-600 dark:text-slate-300">Page Zoom</span>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => onUpdateTab(tab.id, { zoom: Math.max(75, tab.zoom - 10) })}
                      className="p-1 rounded-md text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-white/10"
                      title="Zoom out"
                    >
                      <ZoomOut className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onUpdateTab(tab.id, { zoom: 100 })}
                      className="px-1.5 py-0.5 text-xs font-mono tabular-nums text-slate-700 dark:text-slate-200 hover:bg-slate-200/70 dark:hover:bg-white/10 rounded"
                      title="Reset zoom to 100%"
                    >
                      {tab.zoom}%
                    </button>
                    <button
                      type="button"
                      onClick={() => onUpdateTab(tab.id, { zoom: Math.min(150, tab.zoom + 10) })}
                      className="p-1 rounded-md text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-white/10"
                      title="Zoom in"
                    >
                      <ZoomIn className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    setShowToolsMenu(false);
                    runNodeDiagnostics(tab.url && !tab.url.startsWith('eclipse://') ? tab.url : 'https://en.wikipedia.org');
                  }}
                  className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/[0.06] whitespace-nowrap"
                >
                  <Activity className="w-3.5 h-3.5 text-indigo-500 shrink-0" />
                  Node &amp; Framing Diagnostics
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setShowToolsMenu(false);
                    handleInspectSource();
                  }}
                  className="w-full flex items-center justify-between px-2.5 py-2 rounded-lg text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/[0.06] whitespace-nowrap"
                >
                  <span className="inline-flex items-center gap-2.5">
                    <Code2 className="w-3.5 h-3.5 text-indigo-500 shrink-0" />
                    Source &amp; Header Inspector
                  </span>
                  {showInspector && <span className="text-[10px] font-semibold text-indigo-500">ON</span>}
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setShowToolsMenu(false);
                    handleCleanSiteStorage();
                  }}
                  className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/[0.06] whitespace-nowrap"
                >
                  <Eraser className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                  {currentHost ? `Reset Data (${currentHost})` : 'Clear Cache & History'}
                </button>

                {baseProxySrc && (
                  <>
                    <button
                      type="button"
                      onClick={() => {
                        setShowToolsMenu(false);
                        copyShareProxyUrl();
                      }}
                      className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/[0.06] whitespace-nowrap"
                    >
                      <Link2 className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                      Copy Proxied Link
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setShowToolsMenu(false);
                        handleDownloadSnapshot();
                      }}
                      className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/[0.06] whitespace-nowrap"
                    >
                      <Download className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                      Save Offline HTML
                    </button>

                    {tab.url && /^https?:\/\//i.test(tab.url) && (
                      <a
                        href={tab.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={() => setShowToolsMenu(false)}
                        className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/[0.06] whitespace-nowrap"
                      >
                        <ExternalLink className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                        Open Direct Site
                      </a>
                    )}
                  </>
                )}

                {onOpenDownloads && (
                  <button
                    type="button"
                    onClick={() => {
                      setShowToolsMenu(false);
                      onOpenDownloads();
                    }}
                    className="w-full flex items-center justify-between px-2.5 py-2 rounded-lg text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/[0.06] whitespace-nowrap"
                  >
                    <span className="inline-flex items-center gap-2.5">
                      <FolderDown className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                      Downloads &amp; Files
                    </span>
                    {downloadsCount > 0 && (
                      <span className="px-1.5 py-0.5 rounded bg-indigo-600/15 text-indigo-600 dark:text-indigo-400 text-[10px] font-semibold tabular-nums">
                        {downloadsCount}
                      </span>
                    )}
                  </button>
                )}
              </div>
            )}
          </div>

          <button
            onClick={toggleFullscreen}
            className="p-2 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/10 shrink-0"
            title="Toggle Fullscreen"
          >
            {isFullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
          </button>
        </div>
      </div>

      {/* Bookmarks Bar */}
      {settings.showBookmarksBar && bookmarks.length > 0 && (
        <div className="flex items-center gap-2 px-3 py-1.5 bg-slate-50 dark:bg-[#0d0d16] border-b border-slate-200 dark:border-white/[0.06] overflow-x-auto">
          {bookmarks.map((bm) => (
            <button
              key={bm.id}
              onClick={() => onNavigateTab(tab.id, bm.url)}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs text-slate-700 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-white/10 whitespace-nowrap shrink-0 transition-colors"
            >
              <Globe className="w-3 h-3 text-indigo-500" />
              <span className="max-w-[140px] truncate">{bm.title}</span>
            </button>
          ))}
        </div>
      )}

      {/* Main Viewport Area */}
      <div className="relative flex-1 flex overflow-hidden">
        <div className="flex-1 h-full overflow-auto relative bg-white dark:bg-[#090910]">
          {showingCleanSearch ? (
            <div className="max-w-3xl mx-auto px-5 py-8 space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-200 dark:border-white/[0.08]">
                <div className="flex items-center gap-2.5">
                  <Search className="w-4 h-4 text-indigo-500" />
                  <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                    {SEARCH_ENGINES.find((s) => s.id === settings.searchEngine)?.label} results for &ldquo;{tab.searchQuery}&rdquo;
                  </h2>
                </div>
                <button
                  onClick={() => {
                    onToggleSearchMode('live-frame');
                    onNavigateTab(tab.id, normalizeInputToUrl(tab.searchQuery || '', settings.searchEngine, settings.forceHttps));
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-100 dark:bg-white/[0.06] text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-indigo-600 hover:text-white transition-colors"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  Open Raw Frame Instead
                </button>
              </div>

              {searchLoading ? (
                <div className="space-y-3">
                  {Array.from({ length: 5 }).map((_, i) => (
                    <div key={i} className="p-4 rounded-xl bg-slate-100 dark:bg-[#11111b] space-y-2">
                      <div className="h-4 w-2/3 bg-slate-200 dark:bg-white/10 rounded" />
                      <div className="h-3 w-full bg-slate-200 dark:bg-white/10 rounded" />
                    </div>
                  ))}
                </div>
              ) : searchResults.length === 0 ? (
                <div className="p-8 rounded-2xl bg-slate-50 dark:bg-[#11111b] border border-slate-200 dark:border-white/[0.08] text-center space-y-3">
                  <p className="text-sm text-slate-500 dark:text-slate-400">
                    No clean snippets returned for this query. Try another engine above or launch via Live Frame.
                  </p>
                </div>
              ) : (
                <div className="space-y-3">
                  {searchResults.map((res, idx) => (
                    <div
                      key={`${res.url}-${idx}`}
                      className="p-4 rounded-xl bg-white dark:bg-[#11111b] border border-slate-200 dark:border-white/[0.08] hover:border-indigo-500/60 transition-colors"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="text-[11px] font-mono text-emerald-600 dark:text-emerald-400 truncate">{res.host}</div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          {onOpenInNewTab && (
                            <button
                              type="button"
                              onClick={() => onOpenInNewTab(res.url)}
                              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-slate-100 dark:bg-white/[0.06] hover:bg-indigo-600 hover:text-white text-[11px] font-medium text-slate-600 dark:text-slate-300 transition-colors"
                              title="Open in new proxied tab"
                            >
                              <ExternalLink className="w-3 h-3" />
                              New Tab
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => navigateSplitUrl(res.url)}
                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-slate-100 dark:bg-white/[0.06] hover:bg-indigo-600 hover:text-white text-[11px] font-medium text-slate-600 dark:text-slate-300 transition-colors"
                            title="Open in right Split-Screen pane"
                          >
                            <Columns2 className="w-3 h-3" />
                            Split
                          </button>
                        </div>
                      </div>
                      <button
                        onClick={() => onNavigateTab(tab.id, res.url)}
                        className="mt-1 text-left text-base font-semibold text-indigo-600 dark:text-indigo-400 hover:underline block"
                      >
                        {res.title}
                      </button>
                      {res.snippet && <p className="mt-1 text-xs text-slate-600 dark:text-slate-300 leading-relaxed">{res.snippet}</p>}
                    </div>
                  ))}
                </div>
              )}
            </div>
          ) : !tab.url || tab.url.startsWith('eclipse://') ? (
            <div className="h-full flex flex-col items-center justify-center p-8 text-center">
              <Globe className="w-10 h-10 text-indigo-500 mb-3" />
              <h2 className="text-xl font-semibold text-slate-900 dark:text-white">Proxy Browser Ready</h2>
              <p className="mt-1 text-sm text-slate-500 dark:text-slate-400 max-w-md">
                Enter any search query or URL above, choose DuckDuckGo, Brave, Google, or Bing, or jump straight in.
              </p>
              <div className="mt-6 flex flex-wrap justify-center gap-2 max-w-2xl">
                {START_SITES.map((site) => (
                  <button
                    key={site.url}
                    onClick={() => onNavigateTab(tab.id, site.url)}
                    className="px-4 py-2 rounded-xl bg-slate-100 dark:bg-white/[0.05] border border-slate-200 dark:border-white/10 hover:border-indigo-500 text-xs font-medium text-slate-800 dark:text-slate-200 transition-colors whitespace-nowrap shrink-0"
                  >
                    {site.name}
                  </button>
                ))}
              </div>
              {bookmarks.length > 0 && (
                <div className="mt-6 w-full max-w-xl">
                  <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 dark:text-slate-500 mb-2">
                    Saved Bookmarks
                  </div>
                  <div className="flex flex-wrap justify-center gap-2">
                    {bookmarks.slice(0, 8).map((bm) => (
                      <button
                        key={bm.id}
                        type="button"
                        onClick={() => onNavigateTab(tab.id, bm.url)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white dark:bg-[#11111b] border border-slate-200 dark:border-white/[0.08] hover:border-indigo-500 text-xs font-medium text-slate-700 dark:text-slate-200 transition-colors max-w-[200px]"
                      >
                        <Star className="w-3 h-3 text-amber-500 shrink-0" fill="currentColor" />
                        <span className="truncate">{bm.title}</span>
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          ) : tab.transport === 'reader' ? (
            <div className="max-w-3xl mx-auto px-6 py-10">
              {readerLoading ? (
                <div className="space-y-4">
                  <div className="h-8 w-2/3 bg-slate-200 dark:bg-white/10 rounded" />
                  <div className="h-4 w-full bg-slate-200 dark:bg-white/10 rounded" />
                  <div className="h-4 w-5/6 bg-slate-200 dark:bg-white/10 rounded" />
                </div>
              ) : readerData ? (
                <article className="space-y-5">
                  <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-200 dark:border-white/10">
                    <div className="text-xs font-mono text-slate-500 dark:text-slate-400">
                      {readerData.host} · {readerWordCount} words (~{readerMinutes} min read)
                    </div>
                    <button
                      onClick={toggleReadAloud}
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold ${
                        isSpeaking ? 'bg-rose-600 text-white' : 'bg-indigo-600 text-white'
                      }`}
                    >
                      {isSpeaking ? <Square className="w-3 h-3" /> : <Volume2 className="w-3.5 h-3.5" />}
                      {isSpeaking ? 'Stop Reading' : 'Read Aloud'}
                    </button>
                  </div>
                  <h1 className="text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white">{readerData.title}</h1>
                  <div className="space-y-4 text-base leading-relaxed text-slate-700 dark:text-slate-300">
                    {readerData.paragraphs.length > 0 ? (
                      readerData.paragraphs.map((p, idx) => <p key={idx}>{p}</p>)
                    ) : (
                      <p>No long-form article text detected. Switch to UV XOR Proxy for full interactive rendering.</p>
                    )}
                  </div>
                </article>
              ) : (
                <p className="text-sm text-slate-500 dark:text-slate-400">
                  Could not extract Reader Mode for this site. Try UV XOR Proxy mode.
                </p>
              )}
            </div>
          ) : (
            <div className="relative w-full h-full">
              {iframeLoading && (
                <div className="absolute top-0 inset-x-0 h-0.5 bg-indigo-500/20 overflow-hidden z-20 pointer-events-none">
                  <div className="h-full w-1/3 bg-indigo-500 animate-proxy-load" />
                </div>
              )}
              <div
                className="w-full h-full origin-top-left"
                style={{
                  transform: `scale(${tab.zoom / 100})`,
                  width: `${10000 / tab.zoom}%`,
                  height: `${10000 / tab.zoom}%`,
                }}
              >
                <iframe
                  ref={mainIframeRef}
                  key={`${tab.id}-${activeProxySrc}`}
                  src={activeProxySrc}
                  onLoad={() => setIframeLoading(false)}
                  title={tab.title || 'Proxied Viewport'}
                  className="w-full h-full border-0 bg-white"
                  allow="fullscreen; autoplay; gamepad; pointer-lock; clipboard-read; clipboard-write; encrypted-media; microphone"
                  allowFullScreen
                  sandbox="allow-scripts allow-forms allow-same-origin allow-pointer-lock allow-popups allow-popups-to-escape-sandbox allow-modals allow-downloads allow-orientation-lock allow-presentation"
                />
              </div>
            </div>
          )}
        </div>

        {/* Split Screen Secondary Pane */}
        {tab.isSplit && (
          <div className="w-1/2 h-full border-l border-slate-200 dark:border-white/10 flex flex-col bg-white dark:bg-[#090910] min-w-0">
            <div className="flex items-center gap-1.5 px-2.5 py-1.5 bg-slate-100 dark:bg-[#11111b] border-b border-slate-200 dark:border-white/10">
              <button
                type="button"
                disabled={splitHistoryIdx <= 0}
                onClick={() => {
                  const nextIdx = splitHistoryIdx - 1;
                  const entry = splitHistory[nextIdx];
                  if (!entry) return;
                  setSplitHistoryIdx(nextIdx);
                  setSplitInput(entry.query || entry.url);
                  onUpdateTab(tab.id, { splitUrl: entry.url });
                }}
                className="p-1.5 rounded-md text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-white/10 disabled:opacity-30"
                title="Split Back"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                disabled={splitHistoryIdx < 0 || splitHistoryIdx >= splitHistory.length - 1}
                onClick={() => {
                  const nextIdx = splitHistoryIdx + 1;
                  const entry = splitHistory[nextIdx];
                  if (!entry) return;
                  setSplitHistoryIdx(nextIdx);
                  setSplitInput(entry.query || entry.url);
                  onUpdateTab(tab.id, { splitUrl: entry.url });
                }}
                className="p-1.5 rounded-md text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-white/10 disabled:opacity-30"
                title="Split Forward"
              >
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setSplitReloadNonce((n) => n + 1)}
                className="p-1.5 rounded-md text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-white/10"
                title="Reload Split Pane"
              >
                <RotateCw className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={resetSplitHome}
                className="p-1.5 rounded-md text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-white/10"
                title="Split Pane Home"
              >
                <Home className="w-3.5 h-3.5" />
              </button>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  submitSplitBar(splitInput);
                }}
                className="flex-1 flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white dark:bg-black/40 border border-slate-200 dark:border-white/10 focus-within:border-indigo-500 min-w-0"
              >
                <input
                  type="text"
                  value={splitInput}
                  onChange={(e) => setSplitInput(e.target.value)}
                  className="flex-1 bg-transparent text-xs font-mono text-slate-900 dark:text-slate-100 focus:outline-none min-w-0"
                  placeholder="Search or enter any URL..."
                />
                <button type="submit" className="px-2 py-0.5 rounded bg-indigo-600 hover:bg-indigo-500 text-white text-[11px] font-semibold shrink-0">
                  Go
                </button>
              </form>
              <select
                value={splitTransport}
                onChange={(e) => setSplitTransport(e.target.value as TransportMode)}
                className="hidden xl:block text-[11px] font-medium bg-white dark:bg-white/5 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-white/10 rounded-md px-1.5 py-1 focus:outline-none"
                title="Split Pane Transport"
              >
                <option value="uv-proxy" className="bg-white dark:bg-slate-900">UV Proxy</option>
                <option value="b64-proxy" className="bg-white dark:bg-slate-900">Base64</option>
                <option value="reader" className="bg-white dark:bg-slate-900">Reader</option>
                <option value="direct-frame" className="bg-white dark:bg-slate-900">Direct</option>
              </select>
              <button
                type="button"
                onClick={() => onUpdateTab(tab.id, { isSplit: false })}
                className="p-1.5 rounded-md text-slate-400 hover:text-rose-500 hover:bg-slate-200/70 dark:hover:bg-white/10"
                title="Close Split Screen"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>

            {activeSplitQuery && settings.browserSearchMode === 'clean-search' ? (
              <div className="flex-1 overflow-auto p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-200 dark:border-white/10">
                  <div className="flex items-center gap-2 min-w-0">
                    <Search className="w-4 h-4 text-indigo-500 shrink-0" />
                    <span className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                      Results for &ldquo;{activeSplitQuery}&rdquo;
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      const target = normalizeInputToUrl(activeSplitQuery, settings.searchEngine, settings.forceHttps);
                      setSplitHistory((prev) => prev.map((e, idx) => (idx === splitHistoryIdx ? { url: target } : e)));
                    }}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-white/[0.06] text-[11px] font-medium text-slate-700 dark:text-slate-200 hover:bg-indigo-600 hover:text-white transition-colors"
                  >
                    <ExternalLink className="w-3 h-3" />
                    Open Live Frame
                  </button>
                </div>
                {splitSearchLoading ? (
                  <div className="space-y-3">
                    {Array.from({ length: 4 }).map((_, i) => (
                      <div key={i} className="p-3.5 rounded-xl bg-slate-100 dark:bg-[#11111b] space-y-2">
                        <div className="h-3.5 w-2/3 bg-slate-200 dark:bg-white/10 rounded" />
                        <div className="h-3 w-full bg-slate-200 dark:bg-white/10 rounded" />
                      </div>
                    ))}
                  </div>
                ) : splitSearchResults.length === 0 ? (
                  <div className="p-6 rounded-xl bg-slate-50 dark:bg-[#11111b] border border-slate-200 dark:border-white/[0.08] text-center text-xs text-slate-500">
                    No results returned. Try switching to Live Frame above.
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    {splitSearchResults.map((res, idx) => (
                      <div
                        key={`${res.url}-${idx}`}
                        className="p-3.5 rounded-xl bg-white dark:bg-[#11111b] border border-slate-200 dark:border-white/[0.08] hover:border-indigo-500/60 transition-colors"
                      >
                        <div className="text-[10px] font-mono text-emerald-600 dark:text-emerald-400 truncate">{res.host}</div>
                        <button
                          type="button"
                          onClick={() => navigateSplitUrl(res.url)}
                          className="mt-1 text-left text-sm font-semibold text-indigo-600 dark:text-indigo-400 hover:underline block"
                        >
                          {res.title}
                        </button>
                        {res.snippet && <p className="mt-1 text-xs text-slate-600 dark:text-slate-300 leading-relaxed">{res.snippet}</p>}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            ) : !activeSplitUrl ? (
              <div className="flex-1 flex flex-col items-center justify-center p-6 text-center">
                <Columns2 className="w-9 h-9 text-indigo-500 mb-3" />
                <h3 className="text-base font-semibold text-slate-900 dark:text-white">Split Screen Browser Ready</h3>
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 max-w-sm">
                  Search anything or enter any website above to browse side-by-side independently.
                </p>
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    submitSplitBar(splitInput);
                  }}
                  className="mt-5 w-full max-w-md flex gap-2"
                >
                  <input
                    type="text"
                    value={splitInput}
                    onChange={(e) => setSplitInput(e.target.value)}
                    placeholder="Search the web or enter URL (e.g. youtube.com, nba)..."
                    className="flex-1 px-3 py-2 rounded-xl bg-slate-100 dark:bg-black/40 border border-slate-200 dark:border-white/10 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-indigo-500"
                  />
                  <button type="submit" className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold">
                    Browse
                  </button>
                </form>
                <div className="mt-4 flex flex-wrap justify-center gap-2">
                  {[
                    ...START_SITES,
                    ...(tab.url && !tab.url.startsWith('eclipse://') ? [{ name: 'Mirror Left Tab', url: tab.url }] : []),
                  ].map((site) => (
                    <button
                      key={site.name}
                      type="button"
                      onClick={() => navigateSplitUrl(site.url)}
                      className="px-3 py-1.5 rounded-lg bg-slate-100 dark:bg-white/[0.05] border border-slate-200 dark:border-white/10 hover:border-indigo-500 text-xs font-medium text-slate-800 dark:text-slate-200 transition-colors"
                    >
                      {site.name}
                    </button>
                  ))}
                </div>
              </div>
            ) : splitTransport === 'reader' ? (
              <div className="flex-1 overflow-auto p-6">
                {splitReaderLoading ? (
                  <p className="text-xs text-slate-400">Loading Reader Mode...</p>
                ) : splitReaderData ? (
                  <article className="space-y-4">
                    <div className="text-xs font-mono text-slate-500">{splitReaderData.host}</div>
                    <h2 className="text-xl font-bold text-slate-900 dark:text-white">{splitReaderData.title}</h2>
                    <div className="space-y-3 text-sm leading-relaxed text-slate-700 dark:text-slate-300">
                      {splitReaderData.paragraphs.map((p, idx) => (
                        <p key={idx}>{p}</p>
                      ))}
                    </div>
                  </article>
                ) : (
                  <p className="text-xs text-slate-500">Could not extract Reader Mode for this site. Switch split transport to UV Proxy.</p>
                )}
              </div>
            ) : (
              <iframe
                ref={splitIframeRef}
                key={`split-${tab.id}-${splitProxySrc}`}
                src={splitProxySrc}
                title="Split Proxy Pane"
                className="w-full flex-1 border-0 bg-white"
                allow="fullscreen; autoplay; gamepad; pointer-lock; clipboard-read; clipboard-write; encrypted-media; microphone"
                allowFullScreen
                sandbox="allow-scripts allow-forms allow-same-origin allow-pointer-lock allow-popups allow-popups-to-escape-sandbox allow-modals allow-downloads allow-orientation-lock allow-presentation"
              />
            )}
          </div>
        )}

        {/* Source & Header Inspector Drawer */}
        {showInspector && (
          <aside className="w-96 max-w-full h-full border-l border-slate-200 dark:border-white/10 bg-white dark:bg-[#11111b] flex flex-col overflow-hidden">
            <div className="flex items-center justify-between px-4 py-3 border-b border-slate-200 dark:border-white/10">
              <h3 className="text-xs font-semibold text-slate-900 dark:text-white">Source &amp; Header Inspector</h3>
              <button onClick={() => setShowInspector(false)} className="text-slate-400 hover:text-white">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="flex-1 overflow-auto p-4 space-y-4 text-xs">
              {sourceLoading ? (
                <p className="text-slate-400">Fetching headers and source...</p>
              ) : sourceData ? (
                <>
                  <div className="font-mono space-y-1 text-slate-700 dark:text-slate-300">
                    <div>Status: {sourceData.status} {sourceData.statusText}</div>
                    <div>Latency: {sourceData.elapsedMs} ms</div>
                    <div className="break-all text-indigo-500">{sourceData.finalUrl}</div>
                  </div>
                  <div>
                    <div className="font-semibold text-slate-900 dark:text-white mb-1">Response Headers</div>
                    <pre className="p-2.5 rounded-lg bg-slate-100 dark:bg-black/40 text-[11px] overflow-x-auto text-slate-700 dark:text-slate-300">
                      {JSON.stringify(sourceData.headers, null, 2)}
                    </pre>
                  </div>
                  <div>
                    <div className="font-semibold text-slate-900 dark:text-white mb-1">HTML Source</div>
                    <pre className="p-2.5 rounded-lg bg-slate-100 dark:bg-black/40 text-[11px] overflow-x-auto text-slate-700 dark:text-slate-300 whitespace-pre-wrap">
                      {sourceData.source.slice(0, 12000)}
                    </pre>
                  </div>
                </>
              ) : (
                <p className="text-slate-500">Navigate to a web URL first to inspect headers and HTML.</p>
              )}
            </div>
          </aside>
        )}

        {/* History Drawer */}
        {showHistoryDrawer && (
          <aside className="w-80 max-w-full h-full border-l border-slate-200 dark:border-white/10 bg-white dark:bg-[#11111b] flex flex-col overflow-hidden">
            <div className="flex items-center justify-between px-4 py-3 border-b border-slate-200 dark:border-white/10">
              <h3 className="text-xs font-semibold text-slate-900 dark:text-white">Browsing History ({history.length})</h3>
              <div className="flex items-center gap-2">
                <button onClick={onClearHistory} className="p-1 text-slate-400 hover:text-rose-500" title="Clear all history">
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
                <button onClick={() => setShowHistoryDrawer(false)} className="text-slate-400 hover:text-white">
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
            <div className="flex-1 overflow-auto divide-y divide-slate-200 dark:divide-white/[0.06]">
              {history.length === 0 ? (
                <p className="p-4 text-xs text-slate-500">
                  {settings.incognito ? 'Incognito mode active. History is paused.' : 'No browsing history recorded yet.'}
                </p>
              ) : (
                history.map((item) => (
                  <button
                    key={item.id}
                    onClick={() => {
                      onNavigateTab(tab.id, item.url);
                      setShowHistoryDrawer(false);
                    }}
                    className="w-full text-left px-4 py-3 hover:bg-slate-50 dark:hover:bg-white/[0.04] transition-colors"
                  >
                    <div className="text-xs font-medium text-slate-900 dark:text-white truncate">{item.title}</div>
                    <div className="text-[11px] font-mono text-slate-500 truncate mt-0.5">{item.url}</div>
                  </button>
                ))
              )}
            </div>
          </aside>
        )}
      </div>

      {/* Live Node Diagnostics Modal */}
      {showDiagModal && (
        <div className="fixed inset-0 z-50 bg-black/65 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-2xl bg-white dark:bg-[#11111b] border border-slate-200 dark:border-white/10 p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <Activity className="w-4 h-4 text-indigo-500" />
                Node &amp; Framing Diagnostics
              </h3>
              <button onClick={() => setShowDiagModal(false)} className="text-slate-400 hover:text-white">
                <X className="w-4 h-4" />
              </button>
            </div>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                runNodeDiagnostics(diagTarget);
              }}
              className="flex gap-2"
            >
              <input
                type="text"
                value={diagTarget}
                onChange={(e) => setDiagTarget(e.target.value)}
                className="flex-1 px-3 py-1.5 text-xs font-mono rounded-lg bg-slate-50 dark:bg-black/40 border border-slate-200 dark:border-white/10 text-slate-900 dark:text-white"
              />
              <button type="submit" className="px-3 py-1.5 rounded-lg bg-indigo-600 text-white text-xs font-semibold">
                Test
              </button>
            </form>
            {diagLoading ? (
              <p className="text-xs text-slate-400">Probing upstream node headers...</p>
            ) : diagResult ? (
              <div className="p-3 rounded-xl bg-slate-100 dark:bg-black/40 text-xs font-mono space-y-1.5 text-slate-800 dark:text-slate-200">
                <div>Reachable: {diagResult.reachable ? 'YES' : 'NO'}</div>
                {diagResult.status && <div>HTTP Status: {diagResult.status}</div>}
                {diagResult.latencyMs !== undefined && <div>Latency: {diagResult.latencyMs} ms</div>}
                {diagResult.server && <div>Server: {diagResult.server}</div>}
                {diagResult.xFrameOptions && <div>X-Frame-Options: {diagResult.xFrameOptions}</div>}
                {diagResult.csp && <div className="truncate">CSP: {diagResult.csp}</div>}
                {diagResult.error && <div className="text-rose-500">Error: {diagResult.error}</div>}
              </div>
            ) : null}
          </div>
        </div>
      )}
    </div>
  );
};
