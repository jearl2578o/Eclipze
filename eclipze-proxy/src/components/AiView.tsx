import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Sparkles,
  Send,
  Trash2,
  Copy,
  Check,
  Brain,
  Code2,
  MessageSquare,
  Download,
  RefreshCw,
  FileCode2,
  Eye,
  Monitor,
  Tablet,
  Smartphone,
  Maximize2,
  Minimize2,
  SlidersHorizontal,
  Save,
  FolderOpen,
  Terminal,
  Wrench,
  Columns2,
  Gamepad2,
  Globe,
  BarChart3,
  Plus,
} from 'lucide-react';

interface ChatMessage {
  id: string;
  role: 'user' | 'model';
  text: string;
}

interface SavedProject {
  id: string;
  name: string;
  kind: string;
  html: string;
  updatedAt: number;
}

interface ConsoleEntry {
  level: 'error' | 'warn' | 'log';
  text: string;
}

const STARTER_PROMPTS = [
  'Explain quantum tunneling clearly in 4 bullet points with a simple analogy.',
  'Write a clean TypeScript binary search function with edge cases and tests.',
  'Help me outline a 5-paragraph essay on renewable microgrids.',
  'Give me a complete 7-day beginner workout & mobility routine.',
];

const PROJECT_MODES = [
  { id: 'Web App', label: 'Web App', icon: Globe },
  { id: '2D HTML5 Game', label: '2D Game', icon: Gamepad2 },
  { id: 'Interactive Tool', label: 'Tool', icon: Wrench },
  { id: 'Dashboard UI', label: 'Dashboard', icon: BarChart3 },
];

const CODER_STARTERS = [
  { kind: '2D HTML5 Game', text: 'Build a smooth neon Brick Breaker game with power-ups, score multiplier, lives, and keyboard + mouse controls.' },
  { kind: 'Web App', text: 'Build a sleek responsive portfolio landing page with smooth animations, project cards, and interactive contact form.' },
  { kind: 'Interactive Tool', text: 'Build an interactive Pomodoro focus timer with circular SVG progress ring, task queue, and customizable intervals.' },
  { kind: 'Dashboard UI', text: 'Build an interactive personal budget dashboard with live SVG pie/bar charts and add/delete transactions.' },
];

const DEMO_HTML_TEMPLATE = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Eclipze AI Studio</title>
  <style>
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body {
      font-family: system-ui, -apple-system, sans-serif;
      background: radial-gradient(circle at top, #18182b, #09090d);
      color: #f8fafc;
      min-height: 100vh;
      display: grid;
      place-items: center;
      padding: 24px;
    }
    .card {
      max-width: 480px;
      width: 100%;
      background: rgba(255,255,255,0.045);
      border: 1px solid rgba(255,255,255,0.12);
      border-radius: 22px;
      padding: 32px;
      text-align: center;
      box-shadow: 0 24px 60px rgba(0,0,0,0.55);
    }
    h1 { font-size: 1.85rem; margin-bottom: 10px; }
    p { color: #94a3b8; font-size: 0.92rem; margin-bottom: 22px; line-height: 1.5; }
    button {
      background: linear-gradient(135deg, #6366f1, #ec4899);
      border: none;
      color: white;
      padding: 11px 24px;
      border-radius: 12px;
      font-weight: 700;
      cursor: pointer;
      transition: transform 0.15s ease, filter 0.15s ease;
    }
    button:hover { transform: translateY(-2px); filter: brightness(1.08); }
    .count { font-size: 2.5rem; font-weight: 800; margin-top: 18px; color: #38bdf8; }
  </style>
</head>
<body>
  <div class="card">
    <h1>Eclipze AI Studio</h1>
    <p>Build full games, websites, tools, and dashboards with iterative AI prompts, live preview, device framing, console capture, and save slots.</p>
    <button onclick="bump()">Pulse Counter</button>
    <div class="count" id="val">0</div>
  </div>
  <script>
    let n = 0;
    function bump() {
      n++;
      document.getElementById('val').textContent = String(n);
    }
  </script>
</body>
</html>`;

const CONSOLE_BRIDGE_SCRIPT = `<script>(function(){
  function send(level, args){
    try {
      var msg = Array.prototype.slice.call(args).map(function(a){
        if (a && a.message) return a.message;
        try { return typeof a === 'object' ? JSON.stringify(a) : String(a); } catch(e){ return String(a); }
      }).join(' ');
      parent.postMessage({ type: 'ECLIPZE_STUDIO_CONSOLE', level: level, text: msg.slice(0, 400) }, '*');
    } catch(e){}
  }
  window.addEventListener('error', function(e){ send('error', [e.message || 'Runtime error']); });
  window.addEventListener('unhandledrejection', function(e){ send('error', ['Promise rejected: ' + (e.reason && e.reason.message ? e.reason.message : e.reason)]); });
  var oe = console.error, ow = console.warn, ol = console.log;
  console.error = function(){ send('error', arguments); return oe.apply(console, arguments); };
  console.warn = function(){ send('warn', arguments); return ow.apply(console, arguments); };
  console.log = function(){ send('log', arguments); return ol.apply(console, arguments); };
})();</script>`;

function injectConsoleBridge(html: string): string {
  if (/<head[^>]*>/i.test(html)) {
    return html.replace(/<head[^>]*>/i, (m) => `${m}${CONSOLE_BRIDGE_SCRIPT}`);
  }
  return `${CONSOLE_BRIDGE_SCRIPT}${html}`;
}

function extractHtmlBlock(text: string): string | null {
  const fenced = text.match(/```(?:html|htm)?\s*\n([\s\S]*?)```/i);
  if (fenced && fenced[1]) return fenced[1].trim();
  const docIdx = text.search(/<!doctype\s+html|<html[\s>]/i);
  if (docIdx >= 0) return text.slice(docIdx).trim();
  return null;
}

function prettifyLatex(raw: string): string {
  return raw
    .replace(/\$\$([\s\S]*?)\$\$/g, '$1')
    .replace(/\$([^$\n]+)\$/g, '$1')
    .replace(/\\left\s*([()[\]|])/g, '$1')
    .replace(/\\right\s*([()[\]|])/g, '$1')
    .replace(/\\times/g, '×')
    .replace(/\\cdot/g, '·')
    .replace(/\\div/g, '÷')
    .replace(/\\approx/g, '≈')
    .replace(/\\neq/g, '≠')
    .replace(/\\leq/g, '≤')
    .replace(/\\geq/g, '≥')
    .replace(/\\pm/g, '±')
    .replace(/\\infty/g, '∞')
    .replace(/\\pi/g, 'π')
    .replace(/\\frac\{([^{}]+)\}\{([^{}]+)\}/g, '($1 / $2)')
    .replace(/\\sqrt\{([^{}]+)\}/g, '√($1)')
    .replace(/\\sqrt\{([^{}]+)\}/g, '√($1)')
    .replace(/\^\{([^{}]+)\}/g, '^$1')
    .replace(/\\([a-zA-Z]+)/g, '$1');
}

function renderInlineMarkdown(line: string, keyPrefix: string): React.ReactNode[] {
  const cleaned = prettifyLatex(line);
  const tokens = cleaned.split(/(\*\*[^*]+\*\*|`[^`]+`|\*[^*]+\*)/g);
  return tokens.map((tok, i) => {
    const key = `${keyPrefix}-${i}`;
    if (tok.startsWith('**') && tok.endsWith('**') && tok.length > 4) {
      return (
        <strong key={key} className="font-semibold text-slate-950 dark:text-white">
          {tok.slice(2, -2)}
        </strong>
      );
    }
    if (tok.startsWith('`') && tok.endsWith('`') && tok.length > 2) {
      return (
        <code
          key={key}
          className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-white/10 font-mono text-[12px] text-cyan-700 dark:text-cyan-300"
        >
          {tok.slice(1, -1)}
        </code>
      );
    }
    if (tok.startsWith('*') && tok.endsWith('*') && tok.length > 2) {
      return <em key={key}>{tok.slice(1, -1)}</em>;
    }
    return <React.Fragment key={key}>{tok}</React.Fragment>;
  });
}

function MarkdownMessage({ text }: { text: string }) {
  const segments = text.split(/(```[\s\S]*?```)/g);
  return (
    <div className="space-y-2.5 text-sm leading-relaxed">
      {segments.map((seg, idx) => {
        if (seg.startsWith('```') && seg.endsWith('```')) {
          const inner = seg.slice(3, -3).replace(/^\n/, '');
          const firstBreak = inner.indexOf('\n');
          const lang = firstBreak > -1 ? inner.slice(0, firstBreak).trim() : 'code';
          const code = firstBreak > -1 ? inner.slice(firstBreak + 1) : inner;
          return (
            <div
              key={`cb-${idx}`}
              className="rounded-xl overflow-hidden border border-slate-200 dark:border-white/10 bg-slate-950 text-slate-100 my-2"
            >
              <div className="px-3 py-1.5 bg-white/5 border-b border-white/10 flex items-center justify-between text-[11px] font-mono text-slate-400">
                <span>{lang || 'code'}</span>
                <button
                  type="button"
                  onClick={() => navigator.clipboard?.writeText(code)}
                  className="hover:text-white transition-colors"
                >
                  Copy code
                </button>
              </div>
              <pre className="p-3 overflow-x-auto text-xs font-mono leading-relaxed">
                <code>{code}</code>
              </pre>
            </div>
          );
        }

        const lines = seg.split('\n');
        return (
          <div key={`txt-${idx}`} className="space-y-1.5">
            {lines.map((line, lIdx) => {
              const trimmed = line.trim();
              if (!trimmed) return <div key={`sp-${lIdx}`} className="h-1" />;
              if (trimmed.startsWith('### ')) {
                return (
                  <h4 key={`h3-${lIdx}`} className="text-sm font-bold text-slate-900 dark:text-white pt-1">
                    {renderInlineMarkdown(trimmed.slice(4), `${idx}-${lIdx}`)}
                  </h4>
                );
              }
              if (trimmed.startsWith('## ')) {
                return (
                  <h3 key={`h2-${lIdx}`} className="text-base font-bold text-slate-900 dark:text-white pt-1">
                    {renderInlineMarkdown(trimmed.slice(3), `${idx}-${lIdx}`)}
                  </h3>
                );
              }
              if (trimmed.startsWith('- ') || trimmed.startsWith('* ')) {
                return (
                  <div key={`li-${lIdx}`} className="flex items-start gap-2 pl-1">
                    <span className="text-cyan-500 mt-0.5">&bull;</span>
                    <span className="flex-1">{renderInlineMarkdown(trimmed.slice(2), `${idx}-${lIdx}`)}</span>
                  </div>
                );
              }
              const numMatch = trimmed.match(/^(\d+\.)\s+(.*)$/);
              if (numMatch) {
                return (
                  <div key={`ol-${lIdx}`} className="flex items-start gap-2 pl-1">
                    <span className="font-mono text-xs text-cyan-500 font-semibold mt-0.5 shrink-0">{numMatch[1]}</span>
                    <span className="flex-1">{renderInlineMarkdown(numMatch[2], `${idx}-${lIdx}`)}</span>
                  </div>
                );
              }
              return <p key={`p-${lIdx}`}>{renderInlineMarkdown(trimmed, `${idx}-${lIdx}`)}</p>;
            })}
          </div>
        );
      })}
    </div>
  );
}

export const AiView: React.FC<{ userContext?: string }> = ({ userContext }) => {
  const [mode, setMode] = useState<'chat' | 'coder'>('chat');
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState('');
  const [persona, setPersona] = useState<'general' | 'coder' | 'tutor' | 'summarizer'>('general');
  const [thinkingLevel, setThinkingLevel] = useState<'LOW' | 'MEDIUM' | 'HIGH'>('LOW');
  const [systemInstruction, setSystemInstruction] = useState('');
  const [showSettings, setShowSettings] = useState(false);
  const [loading, setLoading] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const endRef = useRef<HTMLDivElement>(null);

  // Full AI Studio Coder Workspace State
  const [coderPrompt, setCoderPrompt] = useState('');
  const [projectType, setProjectType] = useState('Web App');
  const [liveHtml, setLiveHtml] = useState<string>(DEMO_HTML_TEMPLATE);
  const [iterativeMode, setIterativeMode] = useState(true);
  const [autoRun, setAutoRun] = useState(true);
  const [layoutMode, setLayoutMode] = useState<'split' | 'code' | 'preview'>('split');
  const [viewport, setViewport] = useState<'desktop' | 'tablet' | 'mobile'>('desktop');
  const [previewFullscreen, setPreviewFullscreen] = useState(false);
  const [coderBusy, setCoderBusy] = useState(false);
  const [coderErr, setCoderErr] = useState('');
  const [coderStatus, setCoderStatus] = useState('');
  const [previewKey, setPreviewKey] = useState(0);
  const [showProjects, setShowProjects] = useState(false);
  const [projectName, setProjectName] = useState('Untitled Studio Build');
  const [consoleLogs, setConsoleLogs] = useState<ConsoleEntry[]>([]);
  const [showConsole, setShowConsole] = useState(false);

  const [savedProjects, setSavedProjects] = useState<SavedProject[]>(() => {
    try {
      return JSON.parse(localStorage.getItem('eclipze_studio_projects') || '[]');
    } catch {
      return [];
    }
  });

  useEffect(() => {
    localStorage.setItem('eclipze_studio_projects', JSON.stringify(savedProjects));
  }, [savedProjects]);

  useEffect(() => {
    const onMsg = (ev: MessageEvent) => {
      if (ev.data && typeof ev.data === 'object' && ev.data.type === 'ECLIPZE_STUDIO_CONSOLE') {
        const level = ev.data.level === 'error' ? 'error' : ev.data.level === 'warn' ? 'warn' : 'log';
        const text = String(ev.data.text || '');
        if (!text) return;
        setConsoleLogs((prev) => [...prev.slice(-29), { level, text }]);
        if (level === 'error') setShowConsole(true);
      }
    };
    window.addEventListener('message', onMsg);
    return () => window.removeEventListener('message', onMsg);
  }, []);

  const previewDoc = useMemo(() => injectConsoleBridge(liveHtml), [liveHtml]);
  const errorCount = useMemo(() => consoleLogs.filter((l) => l.level === 'error').length, [consoleLogs]);

  const streamEclipzeAi = async (
    historyPayload: Array<{ role: 'user' | 'model'; text: string }>,
    personaOverride: string,
    onDelta: (accumulated: string) => void,
    extra?: { currentCode?: string; projectType?: string }
  ): Promise<string> => {
    const resp = await fetch('/api/ai/chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        persona: personaOverride,
        thinkingLevel,
        systemInstruction: systemInstruction.trim(),
        stream: true,
        appContext: userContext || '',
        messages: historyPayload,
        ...(extra?.currentCode ? { currentCode: extra.currentCode } : {}),
        ...(extra?.projectType ? { projectType: extra.projectType } : {}),
      }),
    });

    const contentType = resp.headers.get('content-type') || '';
    if (!resp.ok) {
      let errMsg = `AI request failed (${resp.status})`;
      try {
        const errJson = (await resp.json()) as { error?: string };
        if (errJson.error) errMsg = errJson.error;
      } catch {}
      throw new Error(errMsg);
    }

    if (contentType.includes('text/event-stream') && resp.body) {
      const reader = resp.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';
      let fullText = '';

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split('\n');
        buffer = lines.pop() || '';
        for (const line of lines) {
          const trimmed = line.trim();
          if (!trimmed.startsWith('data:')) continue;
          const payload = trimmed.slice(5).trim();
          if (payload === '[DONE]') continue;
          let parsed: { delta?: string; error?: string } | null = null;
          try {
            parsed = JSON.parse(payload) as { delta?: string; error?: string };
          } catch {
            continue;
          }
          if (parsed?.error) throw new Error(parsed.error);
          if (parsed?.delta) {
            fullText += parsed.delta;
            onDelta(fullText);
          }
        }
      }

      if (!fullText.trim()) {
        throw new Error('Model returned an empty response.');
      }
      return fullText;
    }

    const data = (await resp.json()) as { reply?: string; error?: string };
    if (data.error) throw new Error(data.error);
    return typeof data.reply === 'string' && data.reply.trim()
      ? data.reply
      : 'Model returned an empty response.';
  };

  const sendMessage = async (promptText: string) => {
    const clean = promptText.trim();
    if (!clean || loading) return;

    const userMsg: ChatMessage = { id: `u-${Date.now()}`, role: 'user', text: clean };
    const modelMsgId = `m-${Date.now() + 1}`;
    const nextHistory = [...messages, userMsg];
    setMessages([...nextHistory, { id: modelMsgId, role: 'model', text: '' }]);
    setInput('');
    setLoading(true);

    const payload = nextHistory.map((m) => ({ role: m.role, text: m.text }));

    try {
      const finalText = await streamEclipzeAi(payload, persona, (partial) => {
        setMessages((prev) =>
          prev.map((m) => (m.id === modelMsgId ? { ...m, text: partial } : m))
        );
      });
      setMessages((prev) =>
        prev.map((m) => (m.id === modelMsgId ? { ...m, text: finalText } : m))
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to reach AI service.';
      setMessages((prev) =>
        prev.map((m) => (m.id === modelMsgId ? { ...m, text: `⚠️ ${msg}` } : m))
      );
    } finally {
      setLoading(false);
      setTimeout(() => endRef.current?.scrollIntoView({ behavior: 'smooth' }), 40);
    }
  };

  const generateLiveApp = async (promptOverride?: string, forceFresh = false) => {
    const clean = (promptOverride ?? coderPrompt).trim();
    if (!clean || coderBusy) return;
    setCoderErr('');
    setCoderStatus('Building live app...');
    setCoderBusy(true);
    setConsoleLogs([]);
    if (!promptOverride) setCoderPrompt('');
    try {
      const shouldIterate = iterativeMode && !forceFresh && liveHtml !== DEMO_HTML_TEMPLATE && liveHtml.length > 80;
      const finalText = await streamEclipzeAi(
        [{ role: 'user', text: clean }],
        'coder_live',
        (partial) => {
          const code = extractHtmlBlock(partial);
          if (code && code.length > 60) {
            setLiveHtml(code);
          }
        },
        {
          currentCode: shouldIterate ? liveHtml : undefined,
          projectType,
        }
      );
      const extracted = extractHtmlBlock(finalText);
      const nextHtml = extracted || finalText;
      setLiveHtml(nextHtml);
      setPreviewKey((k) => k + 1);
      const note = finalText.replace(/```[\s\S]*?```/g, '').trim();
      setCoderStatus(note ? note.slice(0, 180) : 'Build complete and rendered live.');
    } catch (err) {
      setCoderErr(err instanceof Error ? err.message : 'Failed to generate live page.');
      setCoderStatus('');
    } finally {
      setCoderBusy(false);
    }
  };

  const saveCurrentProject = () => {
    const title = projectName.trim() || `Build ${new Date().toLocaleTimeString()}`;
    const entry: SavedProject = {
      id: `proj-${Date.now()}`,
      name: title,
      kind: projectType,
      html: liveHtml,
      updatedAt: Date.now(),
    };
    setSavedProjects((prev) => [entry, ...prev.filter((p) => p.name !== title)].slice(0, 20));
    setCoderStatus(`Saved "${title}" to your Studio projects.`);
  };

  const downloadHtml = () => {
    const blob = new Blob([liveHtml], { type: 'text/html' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${(projectName || 'eclipze-live-app').toLowerCase().replace(/[^a-z0-9-_]+/g, '-')}.html`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const viewportWidthClass =
    viewport === 'mobile' ? 'w-[375px] max-w-full mx-auto' : viewport === 'tablet' ? 'w-[768px] max-w-full mx-auto' : 'w-full';

  return (
    <div className="relative z-10 max-w-7xl mx-auto px-4 sm:px-6 py-4 flex flex-col h-[calc(100dvh-var(--eclipse-topbar-h,52px))] animate-eclipze-fade-in">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-200 dark:border-white/[0.08]">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl eclipze-accent-bg text-white flex items-center justify-center shrink-0">
            <Sparkles className="w-4 h-4" />
          </div>
          <div>
            <h1 className="text-xl font-bold text-slate-900 dark:text-white">Eclipze AI Studio</h1>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Fast streaming chat &amp; full HTML/JS Game &amp; Website Builder
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex p-1 rounded-xl bg-slate-100 dark:bg-white/[0.06] border border-slate-200 dark:border-white/10 text-xs">
            <button
              type="button"
              onClick={() => setMode('chat')}
              className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-lg font-semibold transition-all ${
                mode === 'chat' ? 'eclipze-accent-bg text-white shadow-sm' : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              <MessageSquare className="w-3.5 h-3.5" />
              Chat
            </button>
            <button
              type="button"
              onClick={() => setMode('coder')}
              className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-lg font-semibold transition-all ${
                mode === 'coder' ? 'eclipze-accent-bg text-white shadow-sm' : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              <Code2 className="w-3.5 h-3.5" />
              AI Coder Studio
            </button>
          </div>

          {mode === 'chat' && (
            <select
              value={persona}
              onChange={(e) => setPersona(e.target.value as 'general' | 'coder' | 'tutor' | 'summarizer')}
              className="px-3 py-1.5 rounded-xl bg-white dark:bg-[#11111b] border border-slate-200 dark:border-white/10 text-xs font-medium text-slate-700 dark:text-slate-200"
              aria-label="Eclipze AI mode"
            >
              <option value="general" className="bg-white dark:bg-slate-900">General Assistant</option>
              <option value="coder" className="bg-white dark:bg-slate-900">Code Architect</option>
              <option value="tutor" className="bg-white dark:bg-slate-900">Study Tutor</option>
              <option value="summarizer" className="bg-white dark:bg-slate-900">Research Summarizer</option>
            </select>
          )}

          <div className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-white dark:bg-[#11111b] border border-slate-200 dark:border-white/10 text-xs">
            <Brain className="w-3.5 h-3.5 eclipze-accent-text" />
            <select
              value={thinkingLevel}
              onChange={(e) => setThinkingLevel(e.target.value as 'LOW' | 'MEDIUM' | 'HIGH')}
              className="bg-transparent text-xs font-medium text-slate-700 dark:text-slate-200 focus:outline-none"
              aria-label="Eclipze AI depth"
            >
              <option value="LOW" className="bg-white dark:bg-slate-900">Fast (Low)</option>
              <option value="MEDIUM" className="bg-white dark:bg-slate-900">Balanced (Med)</option>
              <option value="HIGH" className="bg-white dark:bg-slate-900">Deep Reason (High)</option>
            </select>
          </div>

          <button
            type="button"
            onClick={() => setShowSettings((s) => !s)}
            className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl border text-xs font-medium ${
              showSettings || systemInstruction.trim()
                ? 'eclipze-accent-bg border-transparent text-white'
                : 'bg-white dark:bg-white/[0.06] border-slate-200 dark:border-white/10 text-slate-700 dark:text-slate-200'
            }`}
            title="System Instructions"
          >
            <SlidersHorizontal className="w-3.5 h-3.5" />
            System
          </button>

          {mode === 'chat' && messages.length > 0 && (
            <button
              onClick={() => setMessages([])}
              className="p-2 rounded-xl bg-white dark:bg-white/[0.06] border border-slate-200 dark:border-white/10 text-slate-500 hover:text-rose-500"
              title="Clear conversation"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Collapsible System Instruction Drawer (AI Studio style) */}
      {showSettings && (
        <div className="mt-2.5 p-3 rounded-xl bg-white dark:bg-[#11111b] border border-slate-200 dark:border-white/10 space-y-1.5">
          <div className="flex items-center justify-between">
            <label className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              System Instructions (Applies to Chat &amp; AI Coder Studio)
            </label>
            {systemInstruction && (
              <button type="button" onClick={() => setSystemInstruction('')} className="text-[11px] text-rose-400 hover:underline">
                Reset
              </button>
            )}
          </div>
          <textarea
            value={systemInstruction}
            onChange={(e) => setSystemInstruction(e.target.value)}
            rows={2}
            placeholder="e.g. Always explain concepts like a senior engineer, prefer Tailwind dark mode, add keyboard controls to all games..."
            className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-black/40 border border-slate-200 dark:border-white/10 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-[var(--eclipze-accent)] resize-none"
          />
        </div>
      )}

      {mode === 'coder' ? (
        <div className={`flex-1 flex flex-col gap-2.5 pt-3 min-h-0 ${previewFullscreen ? 'fixed inset-0 z-50 bg-[#09090d] p-4' : ''}`}>
          {/* Project Mode + Prompt Composer */}
          {!previewFullscreen && (
            <>
              <div className="flex flex-wrap items-center gap-2">
                <div className="inline-flex p-0.5 rounded-xl bg-slate-100 dark:bg-white/[0.06] border border-slate-200 dark:border-white/10 text-xs">
                  {PROJECT_MODES.map((pm) => {
                    const Icon = pm.icon;
                    return (
                      <button
                        key={pm.id}
                        type="button"
                        onClick={() => setProjectType(pm.id)}
                        className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg font-semibold ${
                          projectType === pm.id ? 'eclipze-accent-bg text-white' : 'text-slate-600 dark:text-slate-300'
                        }`}
                      >
                        <Icon className="w-3 h-3" />
                        {pm.label}
                      </button>
                    );
                  })}
                </div>

                <input
                  type="text"
                  value={projectName}
                  onChange={(e) => setProjectName(e.target.value)}
                  className="px-2.5 py-1.5 rounded-lg bg-white dark:bg-[#11111b] border border-slate-200 dark:border-white/10 text-xs text-slate-900 dark:text-white w-44"
                  placeholder="Project name..."
                />

                <button
                  type="button"
                  onClick={() => setIterativeMode((v) => !v)}
                  className={`px-2.5 py-1.5 rounded-lg border text-xs font-medium ${
                    iterativeMode
                      ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-600 dark:text-emerald-300'
                      : 'bg-white dark:bg-white/[0.05] border-slate-200 dark:border-white/10 text-slate-500'
                  }`}
                  title="Keep modifying current HTML instead of starting from scratch"
                >
                  {iterativeMode ? 'Iterative Edit: ON' : 'Fresh Build'}
                </button>

                <button
                  type="button"
                  onClick={saveCurrentProject}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white dark:bg-white/[0.06] border border-slate-200 dark:border-white/10 text-xs font-medium text-slate-700 dark:text-slate-200"
                >
                  <Save className="w-3.5 h-3.5" />
                  Save
                </button>

                <button
                  type="button"
                  onClick={() => setShowProjects((s) => !s)}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white dark:bg-white/[0.06] border border-slate-200 dark:border-white/10 text-xs font-medium text-slate-700 dark:text-slate-200"
                >
                  <FolderOpen className="w-3.5 h-3.5" />
                  Saved ({savedProjects.length})
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setLiveHtml('<!DOCTYPE html><html><head><meta charset="UTF-8"><style>body{background:#09090d;color:#fff;font-family:system-ui,sans-serif;padding:28px}</style></head><body><h2>Blank Studio Canvas</h2><p>Prompt the AI or edit HTML directly.</p></body></html>');
                    setProjectName('New Project');
                    setConsoleLogs([]);
                    setPreviewKey((k) => k + 1);
                  }}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white dark:bg-white/[0.06] border border-slate-200 dark:border-white/10 text-xs font-medium text-slate-700 dark:text-slate-200"
                >
                  <Plus className="w-3.5 h-3.5" />
                  New
                </button>
              </div>

              {showProjects && (
                <div className="p-2.5 rounded-xl bg-white dark:bg-[#11111b] border border-slate-200 dark:border-white/10 flex flex-wrap gap-2">
                  {savedProjects.length === 0 ? (
                    <span className="text-xs text-slate-400">No saved builds yet — click Save after building something.</span>
                  ) : (
                    savedProjects.map((p) => (
                      <div key={p.id} className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-white/[0.06] text-xs">
                        <button
                          type="button"
                          onClick={() => {
                            setProjectName(p.name);
                            setProjectType(p.kind);
                            setLiveHtml(p.html);
                            setPreviewKey((k) => k + 1);
                            setShowProjects(false);
                          }}
                          className="font-semibold text-slate-900 dark:text-white hover:eclipze-accent-text"
                        >
                          {p.name}
                        </button>
                        <button
                          type="button"
                          onClick={() => setSavedProjects((prev) => prev.filter((x) => x.id !== p.id))}
                          className="text-slate-400 hover:text-rose-500"
                          title="Delete project"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      </div>
                    ))
                  )}
                </div>
              )}

              <div className="flex flex-wrap items-center gap-2">
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    void generateLiveApp();
                  }}
                  className="flex-1 flex items-center gap-2 min-w-[260px]"
                >
                  <input
                    type="text"
                    value={coderPrompt}
                    onChange={(e) => setCoderPrompt(e.target.value)}
                    placeholder={
                      iterativeMode && liveHtml !== DEMO_HTML_TEMPLATE
                        ? 'Ask to add a feature, fix a bug, restyle UI, or tweak gameplay...'
                        : 'Describe any website, 2D game, dashboard, or tool to build live...'
                    }
                    className="flex-1 px-4 py-2 rounded-xl bg-white dark:bg-[#11111b] border border-slate-200 dark:border-white/10 text-xs sm:text-sm text-slate-900 dark:text-white focus:outline-none focus:border-[var(--eclipze-accent)]"
                  />
                  <button
                    type="submit"
                    disabled={coderBusy || !coderPrompt.trim()}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl eclipze-accent-bg text-white text-xs font-semibold disabled:opacity-40 shrink-0"
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    {coderBusy ? 'Building...' : iterativeMode && liveHtml !== DEMO_HTML_TEMPLATE ? 'Update Live' : 'Build Live'}
                  </button>
                </form>

                {/* Layout Switcher */}
                <div className="inline-flex p-0.5 rounded-lg bg-slate-100 dark:bg-white/[0.06] border border-slate-200 dark:border-white/10 text-xs">
                  {([
                    { id: 'code', icon: FileCode2, label: 'Code' },
                    { id: 'split', icon: Columns2, label: 'Split' },
                    { id: 'preview', icon: Eye, label: 'Preview' },
                  ] as const).map((l) => {
                    const Icon = l.icon;
                    return (
                      <button
                        key={l.id}
                        type="button"
                        onClick={() => setLayoutMode(l.id)}
                        className={`p-1.5 rounded-md ${layoutMode === l.id ? 'eclipze-accent-bg text-white' : 'text-slate-500'}`}
                        title={l.label}
                      >
                        <Icon className="w-3.5 h-3.5" />
                      </button>
                    );
                  })}
                </div>

                {/* Device Viewport */}
                <div className="inline-flex p-0.5 rounded-lg bg-slate-100 dark:bg-white/[0.06] border border-slate-200 dark:border-white/10 text-xs">
                  {([
                    { id: 'desktop', icon: Monitor },
                    { id: 'tablet', icon: Tablet },
                    { id: 'mobile', icon: Smartphone },
                  ] as const).map((vp) => {
                    const Icon = vp.icon;
                    return (
                      <button
                        key={vp.id}
                        type="button"
                        onClick={() => setViewport(vp.id)}
                        className={`p-1.5 rounded-md ${viewport === vp.id ? 'bg-slate-900 dark:bg-white text-white dark:text-black' : 'text-slate-500'}`}
                        title={`${vp.id} viewport`}
                      >
                        <Icon className="w-3.5 h-3.5" />
                      </button>
                    );
                  })}
                </div>

                <button type="button" onClick={() => navigator.clipboard?.writeText(liveHtml)} className="p-2 rounded-lg bg-white dark:bg-white/[0.06] border border-slate-200 dark:border-white/10 text-slate-500 hover:text-white" title="Copy HTML">
                  <Copy className="w-3.5 h-3.5" />
                </button>
                <button type="button" onClick={downloadHtml} className="p-2 rounded-lg bg-white dark:bg-white/[0.06] border border-slate-200 dark:border-white/10 text-slate-500 hover:text-white" title="Download .html">
                  <Download className="w-3.5 h-3.5" />
                </button>
              </div>

              <div className="flex flex-wrap gap-1.5">
                {CODER_STARTERS.map((s) => (
                  <button
                    key={s.text}
                    type="button"
                    onClick={() => {
                      setProjectType(s.kind);
                      void generateLiveApp(s.text, true);
                    }}
                    className="px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-white/[0.05] hover:bg-slate-200 dark:hover:bg-white/10 text-[11px] text-slate-600 dark:text-slate-300 truncate max-w-xs"
                  >
                    <span className="font-semibold eclipze-accent-text mr-1">{s.kind}:</span>
                    {s.text}
                  </button>
                ))}
              </div>
            </>
          )}

          {coderErr && (
            <div className="px-3 py-1.5 rounded-xl bg-rose-500/15 border border-rose-500/30 text-xs text-rose-400">
              {coderErr}
            </div>
          )}
          {coderStatus && !coderErr && !previewFullscreen && (
            <div className="px-3 py-1 rounded-lg bg-emerald-500/10 border border-emerald-500/20 text-[11px] text-emerald-600 dark:text-emerald-300 truncate">
              {coderStatus}
            </div>
          )}

          {/* Main Code + Preview Workspace */}
          <div className={`flex-1 grid gap-3 min-h-0 ${previewFullscreen || layoutMode !== 'split' ? 'grid-cols-1' : 'grid-cols-1 lg:grid-cols-2'}`}>
            {!previewFullscreen && layoutMode !== 'preview' && (
              <div className="flex flex-col rounded-2xl overflow-hidden border border-slate-200 dark:border-white/10 bg-[#0d0d16] min-h-0">
                <div className="px-3.5 py-2 border-b border-white/10 flex items-center justify-between text-[11px] font-mono text-slate-400">
                  <span className="inline-flex items-center gap-1.5">
                    <FileCode2 className="w-3.5 h-3.5 eclipze-accent-text" />
                    index.html ({liveHtml.split('\n').length} lines)
                  </span>
                  <div className="flex items-center gap-2">
                    <button type="button" onClick={() => setAutoRun((a) => !a)} className={autoRun ? 'text-emerald-400' : 'text-slate-500'}>
                      Auto-Run: {autoRun ? 'ON' : 'OFF'}
                    </button>
                    <span>{liveHtml.length.toLocaleString()} chars</span>
                  </div>
                </div>
                <textarea
                  value={liveHtml}
                  onChange={(e) => setLiveHtml(e.target.value)}
                  spellCheck={false}
                  className="flex-1 w-full p-3.5 bg-transparent font-mono text-xs text-slate-100 focus:outline-none resize-none leading-relaxed"
                />
              </div>
            )}

            {(previewFullscreen || layoutMode !== 'code') && (
              <div className="flex flex-col rounded-2xl overflow-hidden border border-slate-200 dark:border-white/10 bg-[#13131d] min-h-0">
                <div className="px-3.5 py-2 bg-[#0d0d16] border-b border-white/10 flex items-center justify-between text-[11px] font-mono text-slate-400">
                  <span className="inline-flex items-center gap-1.5">
                    <Eye className="w-3.5 h-3.5 text-emerald-400" />
                    Live Preview ({viewport})
                  </span>
                  <div className="flex items-center gap-2">
                    {coderBusy && <span className="eclipze-accent-text animate-pulse">Streaming...</span>}
                    <button
                      type="button"
                      onClick={() => setShowConsole((c) => !c)}
                      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded ${errorCount > 0 ? 'bg-rose-500/20 text-rose-300' : 'hover:text-white'}`}
                    >
                      <Terminal className="w-3 h-3" />
                      Console{errorCount > 0 ? ` (${errorCount})` : ''}
                    </button>
                    <button type="button" onClick={() => { setConsoleLogs([]); setPreviewKey((k) => k + 1); }} className="hover:text-white" title="Reload Preview">
                      <RefreshCw className="w-3.5 h-3.5" />
                    </button>
                    <button type="button" onClick={() => setPreviewFullscreen((f) => !f)} className="hover:text-white" title="Fullscreen Preview">
                      {previewFullscreen ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
                    </button>
                  </div>
                </div>
                <div className="flex-1 overflow-auto bg-[#0b0b12] flex justify-center min-h-0">
                  <iframe
                    key={previewKey}
                    srcDoc={autoRun ? previewDoc : undefined}
                    title="AI Live HTML Preview"
                    sandbox="allow-scripts"
                    className={`${viewportWidthClass} h-full border-0 bg-white transition-all`}
                  />
                </div>
                {showConsole && (
                  <div className="max-h-28 overflow-y-auto border-t border-white/10 bg-[#07070c] p-2 font-mono text-[11px] space-y-1">
                    <div className="flex items-center justify-between text-slate-400 pb-1 border-b border-white/5">
                      <span>Captured Console ({consoleLogs.length})</span>
                      <div className="flex items-center gap-2">
                        {errorCount > 0 && (
                          <button
                            type="button"
                            onClick={() => {
                              const errs = consoleLogs.filter((l) => l.level === 'error').map((l) => l.text).join('; ');
                              void generateLiveApp(`Fix these runtime error(s) in the current code: ${errs}`);
                            }}
                            className="px-2 py-0.5 rounded bg-rose-600 text-white font-sans font-semibold hover:bg-rose-500"
                          >
                            Fix Error with AI
                          </button>
                        )}
                        <button type="button" onClick={() => setConsoleLogs([])} className="hover:text-white">Clear</button>
                      </div>
                    </div>
                    {consoleLogs.length === 0 ? (
                      <div className="text-slate-500">No runtime errors or logs.</div>
                    ) : (
                      consoleLogs.map((l, idx) => (
                        <div key={idx} className={l.level === 'error' ? 'text-rose-400' : l.level === 'warn' ? 'text-amber-300' : 'text-slate-300'}>
                          [{l.level}] {l.text}
                        </div>
                      ))
                    )}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      ) : (
        <>
          {/* Chat Transcript */}
          <div className="flex-1 overflow-auto py-5 space-y-4">
            {messages.length === 0 ? (
              <div className="h-full flex flex-col items-center justify-center text-center px-4 space-y-5">
                <div className="space-y-2 max-w-md">
                  <h2 className="text-lg font-bold text-slate-900 dark:text-white">Eclipze AI</h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Natural, thorough responses for coding, math, writing, and tutoring — switch to AI Coder Studio to build full interactive games &amp; websites.
                  </p>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 max-w-2xl w-full">
                  {STARTER_PROMPTS.map((p) => (
                    <button
                      key={p}
                      onClick={() => sendMessage(p)}
                      className="text-left p-3.5 rounded-xl bg-white dark:bg-[#11111b] border border-slate-200 dark:border-white/[0.08] hover:border-[var(--eclipze-accent)] text-xs text-slate-700 dark:text-slate-200 transition-colors"
                    >
                      {p}
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              messages.map((m) => (
                <div key={m.id} className={`flex ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}>
                  <div
                    className={`max-w-[85%] rounded-2xl px-4 py-3 text-sm leading-relaxed ${
                      m.role === 'user'
                        ? 'eclipze-accent-bg text-white whitespace-pre-wrap'
                        : 'bg-white dark:bg-[#11111b] border border-slate-200 dark:border-white/[0.08] text-slate-900 dark:text-slate-100'
                    }`}
                  >
                    {m.role === 'model' && (
                      <div className="text-[10px] font-bold uppercase tracking-wider eclipze-accent-text mb-1.5">
                        Eclipze AI
                      </div>
                    )}
                    {m.role === 'model' ? (
                      m.text ? (
                        <MarkdownMessage text={m.text} />
                      ) : (
                        <span className="text-xs text-slate-400 animate-pulse">Thinking...</span>
                      )
                    ) : (
                      m.text
                    )}
                    {m.role === 'model' && m.text && (
                      <div className="mt-2 pt-2 border-t border-slate-100 dark:border-white/[0.06] flex justify-end gap-3">
                        {extractHtmlBlock(m.text) && (
                          <button
                            onClick={() => {
                              const code = extractHtmlBlock(m.text);
                              if (code) {
                                setLiveHtml(code);
                                setMode('coder');
                                setPreviewKey((k) => k + 1);
                              }
                            }}
                            className="inline-flex items-center gap-1 text-[11px] font-semibold eclipze-accent-text hover:underline"
                          >
                            <Eye className="w-3 h-3" />
                            Open in Studio Preview
                          </button>
                        )}
                        <button
                          onClick={() => {
                            navigator.clipboard?.writeText(m.text);
                            setCopiedId(m.id);
                            setTimeout(() => setCopiedId(null), 1500);
                          }}
                          className="inline-flex items-center gap-1 text-[11px] text-slate-400 hover:eclipze-accent-text"
                        >
                          {copiedId === m.id ? <Check className="w-3 h-3 text-emerald-500" /> : <Copy className="w-3 h-3" />}
                          {copiedId === m.id ? 'Copied' : 'Copy'}
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              ))
            )}
            <div ref={endRef} />
          </div>

          {/* Input Composer */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              sendMessage(input);
            }}
            className="pt-3 border-t border-slate-200 dark:border-white/[0.08] flex items-center gap-2"
          >
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Message Eclipze AI..."
              className="flex-1 px-4 py-3 rounded-2xl bg-white dark:bg-[#11111b] border border-slate-200 dark:border-white/10 text-sm text-slate-900 dark:text-white focus:outline-none focus:border-[var(--eclipze-accent)]"
            />
            <button
              type="submit"
              disabled={loading || !input.trim()}
              className="inline-flex items-center gap-1.5 px-5 py-3 rounded-2xl eclipze-accent-bg text-white text-xs font-semibold disabled:opacity-40 transition-all shrink-0"
            >
              <Send className="w-4 h-4" />
              Send
            </button>
          </form>
        </>
      )}
    </div>
  );
};
