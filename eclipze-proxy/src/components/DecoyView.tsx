import React, { useEffect, useRef, useState } from 'react';
import { DecoyTemplate } from '../types/proxy';
import { getPanicSiteInfo } from '../utils/cloakEngine';

interface DecoyViewProps {
  template: DecoyTemplate;
  customSiteUrl?: string;
  onExitDecoy: () => void;
}

export const DecoyView: React.FC<DecoyViewProps> = ({ template, customSiteUrl, onExitDecoy }) => {
  const siteInfo = getPanicSiteInfo(template, customSiteUrl);

  if (template === 'docs') return <DocsDecoy siteUrl={siteInfo.url} onExitDecoy={onExitDecoy} />;
  if (template === 'classroom') return <ClassroomDecoy siteUrl={siteInfo.url} onExitDecoy={onExitDecoy} />;
  if (template === 'canvas') return <CanvasDecoy siteUrl={siteInfo.url} onExitDecoy={onExitDecoy} />;
  if (template === 'khan') return <KhanDecoy siteUrl={siteInfo.url} onExitDecoy={onExitDecoy} />;
  if (template === 'sheets') return <SheetsDecoy siteUrl={siteInfo.url} onExitDecoy={onExitDecoy} />;
  if (template === 'custom') {
    return (
      <CustomSiteDecoy
        siteUrl={siteInfo.url}
        title={siteInfo.title}
        favicon={siteInfo.favicon}
        onExitDecoy={onExitDecoy}
      />
    );
  }
  return <DesmosDecoy siteUrl={siteInfo.url} onExitDecoy={onExitDecoy} />;
};

const PanicCornerActions: React.FC<{
  siteUrl: string;
  onExitDecoy: () => void;
  dark?: boolean;
}> = ({ siteUrl, onExitDecoy, dark }) => (
  <div className="flex items-center gap-2">
    {siteUrl && (
      <a
        href={siteUrl}
        target="_blank"
        rel="noopener noreferrer"
        className={`text-[11px] px-2.5 py-1 rounded-md border transition-colors ${
          dark
            ? 'border-white/15 text-slate-300 hover:text-white hover:bg-white/10'
            : 'border-slate-300 text-slate-600 hover:text-slate-900 hover:bg-slate-100'
        }`}
      >
        Open Site ↗
      </a>
    )}
    <button
      onClick={onExitDecoy}
      className={`text-[11px] px-2.5 py-1 rounded-md transition-colors ${
        dark
          ? 'text-slate-400 hover:text-white hover:bg-white/10'
          : 'text-slate-500 hover:text-slate-900 hover:bg-slate-100'
      }`}
    >
      Restore
    </button>
  </div>
);

const DesmosDecoy: React.FC<{ siteUrl: string; onExitDecoy: () => void }> = ({ siteUrl, onExitDecoy }) => {
  const [amp, setAmp] = useState('2');
  const [freq, setFreq] = useState('1.5');
  const [quad, setQuad] = useState('0.08');
  const [zoom, setZoom] = useState(40);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const ctx = canvasRef.current?.getContext('2d');
    if (!ctx) return;
    const w = 1040;
    const h = 620;
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, w, h);

    const step = zoom * 2;
    const minor = step / 4;

    ctx.strokeStyle = '#eceff3';
    ctx.lineWidth = 1;
    for (let x = (w / 2) % minor; x <= w; x += minor) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, h);
      ctx.stroke();
    }
    for (let y = (h / 2) % minor; y <= h; y += minor) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
      ctx.stroke();
    }

    ctx.strokeStyle = '#c8cdd5';
    ctx.lineWidth = 1;
    for (let x = (w / 2) % step; x <= w; x += step) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, h);
      ctx.stroke();
    }
    for (let y = (h / 2) % step; y <= h; y += step) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
      ctx.stroke();
    }

    ctx.strokeStyle = '#1f2937';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(w / 2, 0);
    ctx.lineTo(w / 2, h);
    ctx.moveTo(0, h / 2);
    ctx.lineTo(w, h / 2);
    ctx.stroke();

    ctx.fillStyle = '#374151';
    ctx.font = '11px Arial, sans-serif';
    for (let i = -8; i <= 8; i++) {
      if (i === 0) continue;
      const gx = w / 2 + i * step;
      const gy = h / 2 + i * step;
      if (gx > 15 && gx < w - 15) ctx.fillText(String(i * 2), gx - 5, h / 2 + 14);
      if (gy > 15 && gy < h - 15) ctx.fillText(String(-i * 2), w / 2 + 6, gy + 4);
    }
    ctx.fillText('0', w / 2 - 11, h / 2 + 14);

    const a = Number(amp) || 2;
    const f = Number(freq) || 1.5;
    const c = Number(quad) || 0.08;

    ctx.strokeStyle = '#2d70b3';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    for (let px = 0; px < w; px++) {
      const x = (px - w / 2) / zoom;
      const y = a * Math.sin(f * x);
      const py = h / 2 - y * zoom;
      if (px === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.stroke();

    ctx.strokeStyle = '#c74440';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    for (let px = 0; px < w; px++) {
      const x = (px - w / 2) / zoom;
      const y = c * x * x - 2;
      const py = h / 2 - y * zoom;
      if (px === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.stroke();

    ctx.strokeStyle = '#388c46';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    for (let px = 0; px < w; px++) {
      const x = (px - w / 2) / zoom;
      const y = 0.5 * x + 1;
      const py = h / 2 - y * zoom;
      if (px === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.stroke();
  }, [amp, freq, quad, zoom]);

  return (
    <div className="fixed inset-0 z-[100] bg-white text-slate-900 flex flex-col font-sans">
      <header className="flex items-center justify-between px-4 h-12 bg-[#333333] text-white text-sm shrink-0">
        <div className="flex items-center gap-4">
          <div className="flex items-center gap-2 font-bold tracking-tight">
            <span className="w-6 h-6 rounded bg-[#14934f] text-white text-xs flex items-center justify-center font-serif">
              d
            </span>
            <span className="text-[17px] font-semibold tracking-tight">desmos</span>
          </div>
          <div className="flex items-center gap-2 border-l border-white/15 pl-4 text-xs">
            <span className="font-medium text-white">Untitled Graph</span>
            <span className="px-2 py-0.5 rounded bg-[#14934f] text-[11px] font-semibold">Save</span>
          </div>
        </div>
        <div className="flex items-center gap-4">
          <span className="hidden sm:inline text-xs text-slate-300">Graphing Calculator</span>
          <PanicCornerActions siteUrl={siteUrl} onExitDecoy={onExitDecoy} dark />
        </div>
      </header>
      <div className="flex-1 flex overflow-hidden">
        <aside className="w-[340px] border-r border-slate-300 bg-[#f6f6f6] flex flex-col shrink-0">
          <div className="h-10 px-3 bg-[#ededed] border-b border-slate-300 flex items-center justify-between text-slate-600 text-xs">
            <span className="font-bold text-base leading-none">+</span>
            <span>fx Expressions</span>
            <span className="font-mono text-[11px]">≪</span>
          </div>
          <div className="divide-y divide-slate-200">
            <div className="p-3 bg-white flex items-start gap-2.5">
              <div className="w-7 text-[11px] font-semibold text-slate-400 pt-0.5">1</div>
              <span className="w-5 h-5 rounded-full bg-[#2d70b3] mt-0.5 shrink-0 border-2 border-[#2d70b3]/30" />
              <div className="flex-1 space-y-2 text-xs">
                <div className="font-serif italic text-sm text-slate-800">
                  y = {amp} sin({freq}x)
                </div>
                <label className="flex items-center justify-between text-slate-500">
                  <span>a = {amp}</span>
                  <input type="range" min="-5" max="5" step="0.2" value={amp} onChange={(e) => setAmp(e.target.value)} />
                </label>
                <label className="flex items-center justify-between text-slate-500">
                  <span>b = {freq}</span>
                  <input type="range" min="0.5" max="4" step="0.1" value={freq} onChange={(e) => setFreq(e.target.value)} />
                </label>
              </div>
            </div>
            <div className="p-3 bg-white flex items-start gap-2.5">
              <div className="w-7 text-[11px] font-semibold text-slate-400 pt-0.5">2</div>
              <span className="w-5 h-5 rounded-full bg-[#c74440] mt-0.5 shrink-0" />
              <div className="flex-1 space-y-2 text-xs">
                <div className="font-serif italic text-sm text-slate-800">y = {quad}x² − 2</div>
                <label className="flex items-center justify-between text-slate-500">
                  <span>c = {quad}</span>
                  <input type="range" min="-0.5" max="0.5" step="0.02" value={quad} onChange={(e) => setQuad(e.target.value)} />
                </label>
              </div>
            </div>
            <div className="p-3 bg-white flex items-start gap-2.5">
              <div className="w-7 text-[11px] font-semibold text-slate-400 pt-0.5">3</div>
              <span className="w-5 h-5 rounded-full bg-[#388c46] mt-0.5 shrink-0" />
              <div className="font-serif italic text-sm text-slate-800">y = 0.5x + 1</div>
            </div>
          </div>
        </aside>
        <main className="relative flex-1 bg-white overflow-hidden flex items-center justify-center">
          <canvas ref={canvasRef} width={1040} height={620} className="w-full h-full object-contain" />
          <div className="absolute top-3 right-3 flex flex-col bg-white border border-slate-300 rounded shadow-sm divide-y divide-slate-200 text-slate-700">
            <button onClick={() => setZoom((z) => Math.min(80, z + 6))} className="w-8 h-8 font-bold hover:bg-slate-100">
              +
            </button>
            <button onClick={() => setZoom((z) => Math.max(20, z - 6))} className="w-8 h-8 font-bold hover:bg-slate-100">
              −
            </button>
            <button onClick={() => setZoom(40)} className="w-8 h-8 text-xs hover:bg-slate-100">
              ⌂
            </button>
          </div>
        </main>
      </div>
    </div>
  );
};

const DocsDecoy: React.FC<{ siteUrl: string; onExitDecoy: () => void }> = ({ siteUrl, onExitDecoy }) => {
  const [title, setTitle] = useState('AP World History — Industrialization Essay Draft');
  const [docBody, setDocBody] = useState(
    'Thesis Statement\nThe First Industrial Revolution transformed agrarian economies into mechanized manufacturing hubs through innovations in steam power, textile production, and iron smelting.\n\nI. Mechanization & Factory Organization\nPrior to 1760, cottage industries distributed textile weaving across rural households. The invention of the spinning jenny and water frame centralized labor inside urban factories along fast-flowing rivers.\n\nII. Steam Transportation Networks\nJames Watt’s improved condensing steam engine liberated factories from geographic river constraints and directly enabled locomotive rail lines and steamships to shrink regional supply chain lead times.'
  );
  const words = docBody.trim().split(/\s+/).filter(Boolean).length;
  return (
    <div className="fixed inset-0 z-[100] bg-[#f9fbfd] text-slate-900 flex flex-col font-sans">
      <header className="px-4 py-2 bg-[#f9fbfd] border-b border-slate-200 space-y-2 shrink-0">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded bg-[#2684fc] text-white font-bold flex items-center justify-center text-base shadow-xs">
              ≡
            </div>
            <div>
              <div className="flex items-center gap-2">
                <input
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  className="text-[17px] font-normal text-slate-800 bg-transparent outline-none focus:bg-white focus:ring-1 focus:ring-blue-500 rounded px-1.5 min-w-[320px]"
                />
                <span className="text-xs text-slate-400">☆</span>
              </div>
              <div className="text-[13px] text-slate-700 flex gap-3 px-1.5">
                {['File', 'Edit', 'View', 'Insert', 'Format', 'Tools', 'Extensions', 'Help'].map((m) => (
                  <span key={m} className="hover:bg-slate-200/70 px-1 rounded cursor-default">
                    {m}
                  </span>
                ))}
              </div>
            </div>
          </div>
          <div className="flex items-center gap-3">
            <span className="text-xs text-slate-500">{words} words · Saved to Drive</span>
            <span className="px-4 py-1.5 rounded-full bg-[#c2e7ff] text-[#001d35] text-xs font-semibold">Share</span>
            <PanicCornerActions siteUrl={siteUrl} onExitDecoy={onExitDecoy} />
          </div>
        </div>
        <div className="flex items-center gap-3 px-4 py-1.5 rounded-full bg-[#edf2fa] text-xs text-slate-700 font-medium">
          <span>↶</span>
          <span>↷</span>
          <span>🖨</span>
          <span className="text-slate-300">|</span>
          <span>100%</span>
          <span className="text-slate-300">|</span>
          <span>Normal text</span>
          <span className="text-slate-300">|</span>
          <span>Times New Roman</span>
          <span className="text-slate-300">|</span>
          <span>12</span>
          <span className="text-slate-300">|</span>
          <span className="font-bold">B</span>
          <span className="italic">I</span>
          <span className="underline">U</span>
          <span className="font-bold text-slate-800 underline decoration-2 decoration-slate-800">A</span>
        </div>
      </header>
      <main className="flex-1 overflow-auto py-8 px-4 bg-[#f9fbfd]">
        <div className="max-w-[816px] mx-auto bg-white border border-slate-300/90 shadow-sm min-h-[900px] px-16 py-14">
          <textarea
            value={docBody}
            onChange={(e) => setDocBody(e.target.value)}
            className="w-full h-[760px] resize-none focus:outline-none text-[15px] leading-7 font-serif text-slate-900"
          />
        </div>
      </main>
    </div>
  );
};

const ClassroomDecoy: React.FC<{ siteUrl: string; onExitDecoy: () => void }> = ({ siteUrl, onExitDecoy }) => {
  const courses = [
    { name: 'AP Calculus BC', section: 'Period 2 · Room 214', teacher: 'Dr. Rivera', init: 'R', color: '#1967d2', due: 'Unit 5 Taylor Series Problem Set — Due Friday' },
    { name: 'AP Physics C: Mechanics', section: 'Period 3 · Lab 108', teacher: 'Mr. Chen', init: 'C', color: '#137333', due: 'Lab 4 Rotational Inertia Writeup — Due Thu' },
    { name: 'World Literature Honors', section: 'Period 5 · Room 302', teacher: 'Ms. Morales', init: 'M', color: '#8430ce', due: 'Comparative Essay Peer Review — Due Mon' },
    { name: 'AP Computer Science A', section: 'Period 6 · Room 119', teacher: 'Mr. Patel', init: 'P', color: '#c5221f', due: 'Merge Sort Recursion Lab — Submitted' },
  ];
  return (
    <div className="fixed inset-0 z-[100] bg-white text-slate-900 flex flex-col font-sans">
      <header className="flex items-center justify-between px-6 h-16 border-b border-slate-200 shrink-0">
        <div className="flex items-center gap-4">
          <span className="text-xl text-slate-600">☰</span>
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-7 rounded bg-[#0f9d58] border-2 border-[#fbbc04] text-white text-xs font-bold flex items-center justify-center">
              ●
            </div>
            <span className="text-[21px] font-normal text-[#5f6368]">Classroom</span>
          </div>
        </div>
        <div className="flex items-center gap-4">
          <span className="text-xl text-slate-600">+</span>
          <span className="text-slate-600 text-sm">⋮⋮⋮</span>
          <PanicCornerActions siteUrl={siteUrl} onExitDecoy={onExitDecoy} />
        </div>
      </header>
      <div className="flex-1 flex overflow-hidden">
        <aside className="hidden md:flex w-64 border-r border-slate-200 flex-col py-3 text-sm text-[#3c4043] shrink-0">
          <div className="px-5 py-2.5 bg-[#e8f0fe] text-[#1967d2] font-medium rounded-r-full mr-3">Home</div>
          <div className="px-5 py-2.5 hover:bg-slate-100 rounded-r-full mr-3">Calendar</div>
          <div className="my-2 border-t border-slate-200" />
          <div className="px-5 py-1.5 text-xs font-medium text-slate-500 uppercase tracking-wider">Enrolled</div>
          <div className="px-5 py-2 hover:bg-slate-100 rounded-r-full mr-3">To-do</div>
          {courses.map((c) => (
            <div key={c.name} className="px-5 py-2 hover:bg-slate-100 rounded-r-full mr-3 truncate flex items-center gap-2.5">
              <span className="w-5 h-5 rounded-full text-white text-[10px] font-bold flex items-center justify-center shrink-0" style={{ backgroundColor: c.color }}>
                {c.init}
              </span>
              <span className="truncate">{c.name}</span>
            </div>
          ))}
        </aside>
        <main className="flex-1 overflow-auto p-6 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5 content-start">
          {courses.map((c) => (
            <div key={c.name} className="rounded-xl border border-slate-300/80 overflow-hidden bg-white hover:shadow-md transition-shadow flex flex-col">
              <div className="relative h-24 p-4 text-white flex flex-col justify-between" style={{ backgroundColor: c.color }}>
                <div>
                  <div className="font-medium text-lg leading-tight truncate">{c.name}</div>
                  <div className="text-xs opacity-90 mt-0.5">{c.section}</div>
                </div>
                <div className="text-xs opacity-95">{c.teacher}</div>
                <div
                  className="absolute -bottom-7 right-4 w-14 h-14 rounded-full border-2 border-white flex items-center justify-center text-white font-semibold text-xl shadow"
                  style={{ backgroundColor: c.color }}
                >
                  {c.init}
                </div>
              </div>
              <div className="p-4 pt-5 text-xs text-slate-600 flex-1 space-y-1.5 min-h-[115px]">
                <div className="font-semibold text-slate-500">Due soon</div>
                <p className="leading-relaxed text-slate-800">{c.due}</p>
              </div>
              <div className="px-4 py-2.5 border-t border-slate-200 text-slate-600 flex justify-end gap-4 text-sm">
                <span>📋</span>
                <span>📁</span>
              </div>
            </div>
          ))}
        </main>
      </div>
    </div>
  );
};

const CanvasDecoy: React.FC<{ siteUrl: string; onExitDecoy: () => void }> = ({ siteUrl, onExitDecoy }) => {
  const courses = [
    { code: 'MATH 241 · 2026-27', title: 'Multivariable Calculus', color: '#0374B5', todo: 'Quiz 6: Triple Integrals (Due Fri)' },
    { code: 'CHEM 104 · 2026-27', title: 'AP Chemistry II', color: '#2D8A56', todo: 'Titration Lab Data Sheet' },
    { code: 'HIST 210 · 2026-27', title: 'Modern World History', color: '#B54708', todo: 'Document Analysis #7' },
    { code: 'CS 310 · 2026-27', title: 'AP Computer Science', color: '#6E44FF', todo: 'Graph Traversal Lab' },
  ];
  return (
    <div className="fixed inset-0 z-[100] bg-white text-slate-800 flex font-sans">
      <nav className="w-[84px] bg-[#2d3b45] text-white flex flex-col items-center py-3 gap-4 shrink-0 text-[11px]">
        <div className="w-11 h-11 rounded-full bg-[#e63946] flex items-center justify-center font-bold text-lg">✳</div>
        <span className="text-slate-300">Account</span>
        <span className="font-semibold bg-white text-[#2d3b45] w-full text-center py-2.5">Dashboard</span>
        <span className="text-slate-300">Courses</span>
        <span className="text-slate-300">Calendar</span>
        <span className="text-slate-300">Inbox</span>
        <span className="text-slate-300">History</span>
      </nav>
      <div className="flex-1 flex flex-col overflow-auto">
        <header className="px-7 py-4 border-b border-slate-200 flex items-center justify-between">
          <h1 className="text-[26px] font-light text-slate-800">Dashboard</h1>
          <PanicCornerActions siteUrl={siteUrl} onExitDecoy={onExitDecoy} />
        </header>
        <div className="p-7 grid grid-cols-1 lg:grid-cols-4 gap-7 max-w-7xl">
          <div className="lg:col-span-3 grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-5">
            {courses.map((c) => (
              <div key={c.code} className="rounded-md border border-slate-300/80 shadow-sm overflow-hidden bg-white">
                <div className="h-32 relative" style={{ backgroundColor: c.color }}>
                  <span className="absolute top-2.5 right-3 text-white/90 text-sm">⋮</span>
                </div>
                <div className="p-4 space-y-1">
                  <div className="text-sm font-semibold text-[#0374B5] truncate">{c.title}</div>
                  <div className="text-xs text-slate-500">{c.code}</div>
                  <div className="pt-3 flex items-center gap-4 text-xs text-slate-500">
                    <span>📢</span>
                    <span>📝</span>
                    <span>💬</span>
                    <span>📁</span>
                  </div>
                </div>
              </div>
            ))}
          </div>
          <aside className="space-y-3">
            <div className="text-sm font-semibold border-b border-slate-200 pb-2 text-slate-800">To Do</div>
            {courses.map((c) => (
              <div key={c.code} className="text-xs space-y-0.5 py-1.5 border-b border-slate-100">
                <div className="font-semibold text-[#0374B5]">{c.todo}</div>
                <div className="text-slate-500">{c.title} · 100 points</div>
              </div>
            ))}
          </aside>
        </div>
      </div>
    </div>
  );
};

const KhanDecoy: React.FC<{ siteUrl: string; onExitDecoy: () => void }> = ({ siteUrl, onExitDecoy }) => {
  const [selectedOpt, setSelectedOpt] = useState<number | null>(null);
  return (
    <div className="fixed inset-0 z-[100] bg-[#f7f8fa] text-[#21242c] flex flex-col font-sans">
      <header className="px-6 h-14 bg-white border-b border-slate-200 flex items-center justify-between shrink-0">
        <div className="flex items-center gap-5">
          <span className="text-sm font-bold text-[#1865f2]">Explore ▾</span>
          <div className="hidden sm:flex items-center px-3 py-1.5 rounded bg-[#f0f1f2] text-xs text-slate-500 w-44">
            Search
          </div>
        </div>
        <div className="flex items-center gap-2 font-bold text-lg text-[#0a2a66]">
          <span className="w-6 h-6 rounded-md bg-[#14bf96] text-[#0a2a66] flex items-center justify-center text-xs">✦</span>
          Khan Academy
        </div>
        <PanicCornerActions siteUrl={siteUrl} onExitDecoy={onExitDecoy} />
      </header>
      <main className="max-w-4xl mx-auto w-full p-8 space-y-6">
        <div className="text-xs font-semibold text-[#1865f2]">AP®/College Calculus AB &gt; Unit 3: Chain Rule</div>
        <div className="rounded-xl bg-white border border-slate-200 p-8 space-y-5 shadow-sm">
          <div className="text-xs font-bold uppercase tracking-wider text-slate-500">Practice · 4 questions</div>
          <h2 className="text-xl font-bold">Find the derivative of f(x) = (3x² + 1)⁴ using the chain rule.</h2>
          <div className="space-y-2.5 pt-2">
            {[
              '4(3x² + 1)³ · 6x = 24x(3x² + 1)³',
              '4(6x)³',
              '12x(3x² + 1)⁴',
              '4(3x² + 1)³',
            ].map((opt, idx) => (
              <button
                key={opt}
                onClick={() => setSelectedOpt(idx)}
                className={`w-full text-left px-4 py-3.5 rounded-lg border text-sm font-mono transition-colors ${
                  selectedOpt === idx
                    ? idx === 0
                      ? 'border-emerald-600 bg-emerald-50 text-emerald-900'
                      : 'border-rose-500 bg-rose-50 text-rose-900'
                    : 'border-slate-300 hover:border-[#1865f2]'
                }`}
              >
                {opt}
              </button>
            ))}
          </div>
          <div className="flex justify-end pt-2 border-t border-slate-100">
            <span className="px-5 py-2 rounded bg-[#1865f2] text-white text-xs font-bold">Check</span>
          </div>
        </div>
      </main>
    </div>
  );
};

const SheetsDecoy: React.FC<{ siteUrl: string; onExitDecoy: () => void }> = ({ siteUrl, onExitDecoy }) => {
  const rows = [
    ['Trial #', 'Mass (g)', 'Velocity (m/s)', 'Momentum (kg·m/s)', 'Kinetic Energy (J)'],
    ['1', '125.0', '4.20', '0.525', '1.10'],
    ['2', '125.0', '6.10', '0.763', '2.33'],
    ['3', '250.0', '3.85', '0.963', '1.85'],
    ['4', '250.0', '5.40', '1.350', '3.65'],
    ['Average', '=AVERAGE(B2:B5)', '=AVERAGE(C2:C5)', '=AVERAGE(D2:D5)', '=AVERAGE(E2:E5)'],
  ];
  return (
    <div className="fixed inset-0 z-[100] bg-white text-slate-900 flex flex-col font-sans">
      <header className="px-4 py-2 bg-[#f9fbfd] border-b border-slate-300 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 rounded bg-[#0f9d58] text-white font-bold flex items-center justify-center text-sm">⊞</div>
          <div>
            <div className="text-[16px] font-normal text-slate-800">Physics Lab 3 — Conservation of Momentum Data</div>
            <div className="text-[12px] text-slate-600 flex gap-3">
              <span>File</span><span>Edit</span><span>View</span><span>Insert</span><span>Format</span><span>Data</span><span>Tools</span>
            </div>
          </div>
        </div>
        <PanicCornerActions siteUrl={siteUrl} onExitDecoy={onExitDecoy} />
      </header>
      <div className="px-4 py-1.5 bg-[#edf2fa] border-b border-slate-300 text-xs font-mono text-slate-700 flex items-center gap-3">
        <span className="px-2 py-0.5 bg-white border border-slate-300 rounded font-sans font-semibold">D2</span>
        <span>fx</span>
        <span className="text-slate-900">=(B2/1000)*C2</span>
      </div>
      <div className="flex-1 overflow-auto">
        <table className="w-full border-collapse text-xs">
          <thead>
            <tr className="bg-slate-100 text-slate-600">
              <th className="w-10 border border-slate-300 py-1.5" />
              {['A', 'B', 'C', 'D', 'E', 'F'].map((col) => (
                <th key={col} className="border border-slate-300 py-1.5 font-medium">
                  {col}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((r, ri) => (
              <tr key={ri}>
                <td className="bg-slate-100 border border-slate-300 text-center text-slate-500 font-mono">{ri + 1}</td>
                {r.map((cell, ci) => (
                  <td
                    key={ci}
                    className={`border border-slate-300 px-3 py-2 ${
                      ri === 0
                        ? 'font-semibold bg-slate-50'
                        : ci > 0
                        ? 'font-mono text-right'
                        : ''
                    } ${ri === 1 && ci === 3 ? 'outline outline-2 outline-[#1a73e8] bg-blue-50/40' : ''}`}
                  >
                    {cell}
                  </td>
                ))}
                <td className="border border-slate-300 px-3 py-2" />
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <footer className="px-4 py-1.5 bg-[#f9fbfd] border-t border-slate-300 text-xs text-slate-600 flex items-center gap-4">
        <span className="px-3 py-1 bg-white border border-slate-300 rounded font-semibold text-[#0f9d58]">Sheet1</span>
        <span>Calculations</span>
      </footer>
    </div>
  );
};

const CustomSiteDecoy: React.FC<{
  siteUrl: string;
  title: string;
  favicon: string;
  onExitDecoy: () => void;
}> = ({ siteUrl, title, favicon, onExitDecoy }) => {
  const proxiedUrl = siteUrl ? `/api/proxy?url=${encodeURIComponent(siteUrl)}` : '';
  return (
    <div className="fixed inset-0 z-[100] bg-white text-slate-900 flex flex-col font-sans">
      <header className="h-11 px-4 bg-[#f1f3f4] border-b border-slate-300 flex items-center justify-between gap-3 shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          {favicon && <img src={favicon} alt="" className="w-4 h-4 rounded shrink-0" />}
          <span className="text-xs font-semibold text-slate-800 truncate">{title}</span>
          <span className="text-[11px] font-mono text-slate-500 truncate hidden sm:inline">{siteUrl}</span>
        </div>
        <PanicCornerActions siteUrl={siteUrl} onExitDecoy={onExitDecoy} />
      </header>
      <div className="relative flex-1 bg-white">
        {proxiedUrl ? (
          <iframe
            src={proxiedUrl}
            title={title}
            className="w-full h-full border-0"
            allow="autoplay; fullscreen; clipboard-read; clipboard-write"
          />
        ) : (
          <div className="h-full flex flex-col items-center justify-center gap-3 text-center p-6">
            {favicon && <img src={favicon} alt="" className="w-12 h-12 rounded-xl" />}
            <div className="text-sm font-semibold">{title}</div>
            <p className="text-xs text-slate-500">Enter a Panic Site URL in Cloak Studio to load it here.</p>
          </div>
        )}
      </div>
    </div>
  );
};
