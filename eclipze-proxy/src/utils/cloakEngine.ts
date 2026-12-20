import { CloakPreset } from '../types/proxy';

function svgDataUrl(svg: string): string {
  return `data:image/svg+xml,${encodeURIComponent(svg)}`;
}

// Authentic brand-accurate SVG icons for every tab disguise preset
export function buildEclipzeFavicon(accentHex = '#7c3aed', accent2Hex = '#a855f7'): string {
  const c1 = /^#[0-9a-f]{3,8}$/i.test(accentHex) ? accentHex : '#7c3aed';
  const c2 = /^#[0-9a-f]{3,8}$/i.test(accent2Hex) ? accent2Hex : '#a855f7';
  return svgDataUrl(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><defs><linearGradient id="g" x1="12" y1="12" x2="52" y2="52" gradientUnits="userSpaceOnUse"><stop offset="0%" stop-color="${c1}"/><stop offset="100%" stop-color="${c2}"/></linearGradient></defs><rect width="64" height="64" rx="16" fill="#090910"/><circle cx="32" cy="32" r="21" fill="${c1}" fill-opacity="0.22"/><circle cx="32" cy="32" r="18.5" fill="none" stroke="url(#g)" stroke-width="3"/><circle cx="32" cy="32" r="15" fill="#090910"/><path d="M19.2 21.5A16 16 0 0 1 44.8 21.5A14 14 0 0 0 19.2 21.5Z" fill="url(#g)"/><circle cx="32" cy="13" r="2" fill="#ffffff"/></svg>`
  );
}

const ECLIPSE_FAVICON = buildEclipzeFavicon();

const CLASSROOM_FAVICON = svgDataUrl(
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect x="4" y="8" width="56" height="48" rx="6" fill="#fbbc04"/><rect x="9" y="13" width="46" height="38" rx="3" fill="#0f9d58"/><circle cx="32" cy="28" r="6" fill="#ffffff"/><path d="M21 43c0-5 5-8 11-8s11 3 11 8" fill="#ffffff"/><rect x="37" y="47" width="12" height="4" rx="1" fill="#ffffff"/></svg>`
);

const DRIVE_FAVICON = svgDataUrl(
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><polygon points="22,10 42,10 58,38 48,54 28,22" fill="#ffba00"/><polygon points="22,10 6,38 16,54 32,26" fill="#00ac47"/><polygon points="16,54 48,54 58,38 26,38" fill="#2684fc"/></svg>`
);

const DOCS_FAVICON = svgDataUrl(
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><path d="M14 6h24l14 14v38a4 4 0 0 1-4 4H14a4 4 0 0 1-4-4V10a4 4 0 0 1 4-4z" fill="#2684fc"/><polygon points="38,6 52,20 38,20" fill="#0055cc"/><rect x="18" y="28" width="28" height="4" rx="2" fill="#fff"/><rect x="18" y="37" width="28" height="4" rx="2" fill="#fff"/><rect x="18" y="46" width="18" height="4" rx="2" fill="#fff"/></svg>`
);

const CANVAS_FAVICON = svgDataUrl(
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">${[0, 45, 90, 135, 180, 225, 270, 315]
    .map(
      (deg) =>
        `<g transform="rotate(${deg} 32 32)"><circle cx="32" cy="11" r="4.6" fill="#E03E26"/><circle cx="32" cy="20.5" r="2.2" fill="#E03E26"/></g>`
    )
    .join('')}${[22.5, 67.5, 112.5, 157.5, 202.5, 247.5, 292.5, 337.5]
    .map((deg) => `<g transform="rotate(${deg} 32 32)"><circle cx="32" cy="15.5" r="2.1" fill="#E03E26"/></g>`)
    .join('')}</svg>`
);

const KHAN_FAVICON = svgDataUrl(
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><polygon points="32,4 56,18 56,46 32,60 8,46 8,18" fill="#14bf96"/><circle cx="32" cy="22" r="5" fill="#0a2a66"/><path d="M19 30c4 9 9 13 13 18 4-5 9-9 13-18-5 2-9 5-13 9-4-4-8-7-13-9z" fill="#0a2a66"/></svg>`
);

const DESMOS_FAVICON = svgDataUrl(
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" rx="14" fill="#15803d"/><path d="M12 46c10-28 20-28 40 0" stroke="#ffffff" stroke-width="5" fill="none" stroke-linecap="round"/><path d="M14 20h36" stroke="#86efac" stroke-width="3" stroke-dasharray="4 4"/></svg>`
);

const DELTAMATH_FAVICON = svgDataUrl(
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" rx="14" fill="#1e293b"/><polygon points="32,12 52,50 12,50" fill="none" stroke="#38bdf8" stroke-width="5" stroke-linejoin="round"/></svg>`
);

const IXL_FAVICON = svgDataUrl(
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" rx="12" fill="#52a617"/><text x="50%" y="56%" dominant-baseline="middle" text-anchor="middle" font-family="Arial,sans-serif" font-weight="900" font-size="26" fill="#ffffff">IXL</text></svg>`
);

const WIKI_FAVICON = svgDataUrl(
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><circle cx="32" cy="32" r="28" fill="#f8fafc" stroke="#cbd5e1" stroke-width="2"/><text x="50%" y="55%" dominant-baseline="middle" text-anchor="middle" font-family="Georgia,serif" font-weight="700" font-size="32" fill="#0f172a">W</text></svg>`
);

const SHEETS_FAVICON = svgDataUrl(
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><path d="M14 6h24l14 14v38a4 4 0 0 1-4 4H14a4 4 0 0 1-4-4V10a4 4 0 0 1 4-4z" fill="#0f9d58"/><polygon points="38,6 52,20 38,20" fill="#0b7a43"/><rect x="18" y="28" width="28" height="22" rx="2" fill="none" stroke="#fff" stroke-width="3"/><line x1="18" y1="36" x2="46" y2="36" stroke="#fff" stroke-width="2.5"/><line x1="30" y1="28" x2="30" y2="50" stroke="#fff" stroke-width="2.5"/></svg>`
);

export const CLOAK_PRESETS: CloakPreset[] = [
  { id: 'none', name: 'Eclipze Default', title: 'Eclipze Proxy', favicon: ECLIPSE_FAVICON, path: '/', category: 'Default' },
  { id: 'classroom', name: 'Google Classroom', title: 'Classes', favicon: CLASSROOM_FAVICON, path: '/classroom/u/0/h', category: 'School' },
  { id: 'drive', name: 'Google Drive', title: 'My Drive - Google Drive', favicon: DRIVE_FAVICON, path: '/drive/my-drive', category: 'Productivity' },
  { id: 'docs', name: 'Google Docs', title: 'Research Essay Draft - Google Docs', favicon: DOCS_FAVICON, path: '/document/d/research-draft', category: 'Productivity' },
  { id: 'canvas', name: 'Canvas LMS', title: 'Dashboard — Canvas', favicon: CANVAS_FAVICON, path: '/courses/dashboard', category: 'School' },
  { id: 'khan', name: 'Khan Academy', title: 'Dashboard | Khan Academy', favicon: KHAN_FAVICON, path: '/profile/me/courses', category: 'School' },
  { id: 'desmos', name: 'Desmos Graphing', title: 'Desmos | Graphing Calculator', favicon: DESMOS_FAVICON, path: '/calculator', category: 'Math' },
  { id: 'deltamath', name: 'DeltaMath', title: 'DeltaMath Student', favicon: DELTAMATH_FAVICON, path: '/app/student', category: 'Math' },
  { id: 'ixl', name: 'IXL Learning', title: 'IXL | Math, Language Arts, Science', favicon: IXL_FAVICON, path: '/math/algebra-2', category: 'School' },
  { id: 'wikipedia', name: 'Wikipedia', title: 'Wikipedia, the free encyclopedia', favicon: WIKI_FAVICON, path: '/wiki/Main_Page', category: 'Reference' },
];

export interface PanicSiteMeta {
  id: 'desmos' | 'docs' | 'classroom' | 'canvas' | 'khan' | 'sheets' | 'custom';
  label: string;
  tabTitle: string;
  defaultUrl: string;
  favicon: string;
  accent: string;
  subtitle: string;
}

export const PANIC_SITE_PRESETS: PanicSiteMeta[] = [
  {
    id: 'desmos',
    label: 'Desmos Graphing Calculator',
    tabTitle: 'Desmos | Graphing Calculator',
    defaultUrl: 'https://www.desmos.com/calculator',
    favicon: DESMOS_FAVICON,
    accent: '#15803d',
    subtitle: 'Interactive graphing workspace',
  },
  {
    id: 'docs',
    label: 'Google Docs',
    tabTitle: 'AP World History Essay - Google Docs',
    defaultUrl: 'https://docs.google.com/document/u/0/',
    favicon: DOCS_FAVICON,
    accent: '#2684fc',
    subtitle: 'Essay editor & Drive toolbar',
  },
  {
    id: 'classroom',
    label: 'Google Classroom',
    tabTitle: 'Home - Classroom',
    defaultUrl: 'https://classroom.google.com/',
    favicon: CLASSROOM_FAVICON,
    accent: '#0f9d58',
    subtitle: 'Enrolled classes & due work',
  },
  {
    id: 'canvas',
    label: 'Canvas LMS',
    tabTitle: 'Dashboard — Canvas',
    defaultUrl: 'https://hcpss.instructure.com/',
    favicon: CANVAS_FAVICON,
    accent: '#E03E26',
    subtitle: 'Course cards & To Do sidebar',
  },
  {
    id: 'khan',
    label: 'Khan Academy',
    tabTitle: 'AP Calculus AB | Khan Academy',
    defaultUrl: 'https://www.khanacademy.org/',
    favicon: KHAN_FAVICON,
    accent: '#14bf96',
    subtitle: 'Practice problem & mastery',
  },
  {
    id: 'sheets',
    label: 'Google Sheets',
    tabTitle: 'Physics Lab 3 - Google Sheets',
    defaultUrl: 'https://docs.google.com/spreadsheets/u/0/',
    favicon: SHEETS_FAVICON,
    accent: '#0f9d58',
    subtitle: 'Lab data grid & formulas',
  },
  {
    id: 'custom',
    label: 'Custom Site URL',
    tabTitle: 'Study Portal',
    defaultUrl: 'https://hcpss.me',
    favicon: ECLIPSE_FAVICON,
    accent: '#06b6d4',
    subtitle: 'Use any site favicon & URL',
  },
];

export function normalizePanicUrl(rawUrl: string): string {
  const trimmed = (rawUrl || '').trim();
  if (!trimmed) return '';
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  if (/^[a-z0-9-]+(\.[a-z0-9-]+)+/i.test(trimmed)) return `https://${trimmed}`;
  return '';
}

export function resolveSiteFavicon(rawUrl: string, fallbackIcon = ECLIPSE_FAVICON): string {
  const normalized = normalizePanicUrl(rawUrl);
  if (!normalized) return fallbackIcon;
  try {
    const parsed = new URL(normalized);
    const faviconSrc = `https://www.google.com/s2/favicons?domain=${encodeURIComponent(parsed.hostname)}&sz=64`;
    return `/api/asset?url=${encodeURIComponent(faviconSrc)}`;
  } catch {
    return fallbackIcon;
  }
}

export function getPanicSiteInfo(template: string, customUrl?: string): {
  title: string;
  url: string;
  favicon: string;
} {
  const preset = PANIC_SITE_PRESETS.find((p) => p.id === template) || PANIC_SITE_PRESETS[0];
  const normalizedCustom = normalizePanicUrl(customUrl || '');
  const effectiveUrl = normalizedCustom || preset.defaultUrl;
  if (template === 'custom' && normalizedCustom) {
    let hostTitle = preset.tabTitle;
    try {
      hostTitle = new URL(normalizedCustom).hostname.replace(/^www\./, '');
    } catch {}
    return {
      title: hostTitle,
      url: effectiveUrl,
      favicon: resolveSiteFavicon(normalizedCustom, preset.favicon),
    };
  }
  const favicon =
    normalizedCustom && normalizedCustom !== preset.defaultUrl
      ? resolveSiteFavicon(normalizedCustom, preset.favicon)
      : preset.favicon;
  return {
    title: preset.tabTitle,
    url: effectiveUrl,
    favicon,
  };
}

export function applyDocumentCloak(title: string, faviconUrl: string) {
  if (typeof document === 'undefined') return;
  document.title = title || 'Eclipze Proxy';
  let link = document.querySelector<HTMLLinkElement>('link[rel*="icon"]');
  if (!link) {
    link = document.createElement('link');
    link.rel = 'icon';
    document.head.appendChild(link);
  }
  if (faviconUrl) link.href = faviconUrl;
}

export function applyUrlMask(slug: string) {
  if (typeof window === 'undefined') return;
  try {
    const cleanSlug = slug.startsWith('/') ? slug : `/${slug}`;
    window.history.replaceState(null, '', cleanSlug);
  } catch {}
}

export function buildCloakedWrapperHtml(targetUrl: string, title: string, favicon: string): string {
  const esc = (v: string) =>
    v.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const safeUrlRaw = /^https?:\/\//i.test(targetUrl) || targetUrl.startsWith('/') ? targetUrl : '/';
  const safeIconRaw =
    /^https?:\/\//i.test(favicon) || /^data:image\/(svg\+xml|png|jpeg|webp|x-icon|gif)[;,]/i.test(favicon)
      ? favicon
      : '';
  const safeTitle = esc(title || 'Study Portal');
  const safeUrl = esc(safeUrlRaw);
  const safeIcon = esc(safeIconRaw);
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0, viewport-fit=cover" />
  <title>${safeTitle}</title>
  ${safeIcon ? `<link rel="icon" href="${safeIcon}" />` : ''}
  <style>
    html, body { margin: 0; padding: 0; width: 100%; height: 100%; overflow: hidden; background: #07070c; font-family: system-ui, sans-serif; color: #cbd5e1; }
    iframe { position: fixed; inset: 0; width: 100vw; height: 100dvh; border: 0; display: block; background: #07070c; z-index: 2; }
    .fallback { position: fixed; inset: 0; z-index: 1; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 12px; text-align: center; padding: 24px; }
    .fallback a { color: #38bdf8; font-weight: 600; text-decoration: none; border: 1px solid rgba(56,189,248,.4); padding: 10px 18px; border-radius: 10px; }
  </style>
</head>
<body>
  <div class="fallback">
    <div>Loading ${safeTitle}...</div>
    <a href="${safeUrl}" rel="noopener">Open directly if frame is blocked</a>
  </div>
  <iframe src="${safeUrl}" allowfullscreen allow="autoplay; fullscreen; clipboard-read; clipboard-write; encrypted-media; picture-in-picture"></iframe>
</body>
</html>`;
}

export function createBlobCloakUrl(targetUrl: string, title: string, favicon: string): string {
  const html = buildCloakedWrapperHtml(targetUrl, title, favicon);
  const blob = new Blob([html], { type: 'text/html' });
  return URL.createObjectURL(blob);
}

/**
 * Generates an opaque-origin `blob:null/<uuid>` URL via a persistent sandboxed iframe
 * so the resulting blob URL never exposes the host origin (e.g. `ais-dev`).
 */
export function createStealthBlobUrl(targetUrl: string, title: string, favicon: string): Promise<string> {
  const html = buildCloakedWrapperHtml(targetUrl, title, favicon);
  if (typeof document === 'undefined') {
    return Promise.resolve(createBlobCloakUrl(targetUrl, title, favicon));
  }
  return new Promise((resolve) => {
    const iframe = document.createElement('iframe');
    iframe.setAttribute('sandbox', 'allow-scripts');
    iframe.style.display = 'none';
    const requestId = Math.random().toString(36).slice(2);
    let settled = false;

    const cleanup = () => {
      window.removeEventListener('message', onMsg);
      if (iframe.parentNode) iframe.parentNode.removeChild(iframe);
    };

    const timer = window.setTimeout(() => {
      if (!settled) {
        settled = true;
        cleanup();
        resolve(`data:text/html;charset=utf-8,${encodeURIComponent(html)}`);
      }
    }, 1500);

    const onMsg = (ev: MessageEvent) => {
      if (ev.source !== iframe.contentWindow) return;
      const data = ev.data as { id?: string; url?: string } | null;
      if (data?.id === requestId && typeof data.url === 'string') {
        settled = true;
        window.clearTimeout(timer);
        cleanup();
        resolve(data.url);
      }
    };

    window.addEventListener('message', onMsg);
    const payloadJson = JSON.stringify(html).replace(/</g, '\\u003c');
    iframe.srcdoc = `<!doctype html><html><body><script>
      try {
        var b = new Blob([${payloadJson}], { type: 'text/html' });
        var u = URL.createObjectURL(b);
        parent.postMessage({ id: ${JSON.stringify(requestId)}, url: u }, '*');
      } catch (e) {}
    </script></body></html>`;
    document.body.appendChild(iframe);
  });
}

export function buildCloakDownloadEndpoint(targetUrl: string, title: string, favicon: string): string {
  const params = new URLSearchParams();
  params.set('target', targetUrl);
  params.set('title', title || 'Classes');
  if (favicon && favicon.length < 3500) {
    params.set('icon', favicon);
  }
  return `/api/cloak/download?${params.toString()}`;
}

export function downloadCloakHtmlFile(targetUrl: string, title: string, favicon: string) {
  const filename = `${(title || 'study-portal').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'study-portal'}.html`;
  try {
    const endpoint = buildCloakDownloadEndpoint(targetUrl, title, favicon);
    const a = document.createElement('a');
    a.href = endpoint;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  } catch {
    const html = buildCloakedWrapperHtml(targetUrl, title, favicon);
    const blob = new Blob([html], { type: 'text/html' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 1500);
  }
}
