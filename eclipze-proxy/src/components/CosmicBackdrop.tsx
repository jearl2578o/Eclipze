import React from 'react';
import { BackdropStyle, ThemeSkin } from '../types/proxy';

interface CosmicBackdropProps {
  backdrop: BackdropStyle;
  skin: ThemeSkin;
  darkMode: boolean;
}

const SKIN_GLOWS: Record<ThemeSkin, string> = {
  'cosmic-violet': 'from-violet-600/18 via-indigo-600/10 to-transparent',
  obsidian: 'from-zinc-500/12 via-zinc-700/8 to-transparent',
  'midnight-indigo': 'from-indigo-600/20 via-blue-600/10 to-transparent',
  'lunar-slate': 'from-sky-500/16 via-slate-600/10 to-transparent',
  'cherri-rose': 'from-pink-600/18 via-rose-500/10 to-transparent',
  'emerald-night': 'from-emerald-600/16 via-teal-600/10 to-transparent',
  crimson: 'from-rose-600/22 via-[#fa1e4e]/14 to-transparent',
};

const STARS = [
  { top: '8%', left: '12%', size: 2, opacity: 0.55 },
  { top: '14%', left: '78%', size: 2, opacity: 0.45 },
  { top: '22%', left: '34%', size: 1.5, opacity: 0.4 },
  { top: '28%', left: '91%', size: 2.5, opacity: 0.5 },
  { top: '36%', left: '18%', size: 1.5, opacity: 0.35 },
  { top: '42%', left: '64%', size: 2, opacity: 0.5 },
  { top: '53%', left: '84%', size: 1.5, opacity: 0.35 },
  { top: '61%', left: '26%', size: 2, opacity: 0.45 },
  { top: '68%', left: '49%', size: 1.5, opacity: 0.3 },
  { top: '75%', left: '73%', size: 2.5, opacity: 0.45 },
  { top: '82%', left: '14%', size: 2, opacity: 0.4 },
  { top: '88%', left: '58%', size: 1.5, opacity: 0.35 },
  { top: '19%', left: '52%', size: 1.5, opacity: 0.3 },
  { top: '47%', left: '7%', size: 2, opacity: 0.4 },
  { top: '91%', left: '90%', size: 2, opacity: 0.45 },
];

export const CosmicBackdrop: React.FC<CosmicBackdropProps> = ({ backdrop, skin, darkMode }) => {
  if (backdrop === 'clean') return null;

  return (
    <div className="pointer-events-none fixed inset-0 overflow-hidden z-0" aria-hidden="true">
      {darkMode && (
        <div
          className={`absolute -top-40 left-1/2 -translate-x-1/2 w-[900px] h-[520px] rounded-full bg-gradient-to-b ${SKIN_GLOWS[skin] || SKIN_GLOWS['cosmic-violet']} blur-3xl transition-colors duration-500`}
          style={{
            backgroundImage:
              'radial-gradient(ellipse at 50% 25%, rgba(var(--eclipze-accent-rgb), 0.26) 0%, rgba(var(--eclipze-accent-rgb), 0.09) 45%, transparent 75%)',
          }}
        />
      )}

      {backdrop === 'stars' && (
        <div className="absolute inset-0">
          {STARS.map((s, idx) => (
            <span
              key={idx}
              className="absolute rounded-full bg-slate-400 dark:bg-white animate-drift-slow"
              style={{
                top: s.top,
                left: s.left,
                width: `${s.size}px`,
                height: `${s.size}px`,
                opacity: darkMode ? s.opacity : s.opacity * 0.25,
              }}
            />
          ))}
        </div>
      )}

      {backdrop === 'waves' && (
        <svg
          className="absolute bottom-0 left-0 w-full h-64 text-slate-300/40 dark:text-white/[0.03]"
          viewBox="0 0 1440 320"
          preserveAspectRatio="none"
        >
          <path
            fill="currentColor"
            d="M0,192L60,186.7C120,181,240,171,360,181.3C480,192,600,224,720,224C840,224,960,192,1080,170.7C1200,149,1320,139,1380,133.3L1440,128L1440,320L1380,320C1320,320,1200,320,1080,320C960,320,840,320,720,320C600,320,480,320,360,320C240,320,120,320,60,320L0,320Z"
          />
          <path
            fill="currentColor"
            opacity="0.6"
            d="M0,256L80,240C160,224,320,192,480,197.3C640,203,800,245,960,256C1120,267,1280,245,1360,234.7L1440,224L1440,320L1360,320C1280,320,1120,320,960,320C800,320,640,320,480,320C320,320,160,320,80,320L0,320Z"
          />
        </svg>
      )}

      {backdrop === 'grid' && (
        <div
          className="absolute inset-0 opacity-[0.06] dark:opacity-[0.04]"
          style={{
            backgroundImage:
              'linear-gradient(to right, currentColor 1px, transparent 1px), linear-gradient(to bottom, currentColor 1px, transparent 1px)',
            backgroundSize: '48px 48px',
          }}
        />
      )}
    </div>
  );
};
