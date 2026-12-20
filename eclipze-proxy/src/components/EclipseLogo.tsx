import React, { useId } from 'react';

interface EclipseLogoProps {
  size?: number;
  className?: string;
}

export const EclipseLogo: React.FC<EclipseLogoProps> = ({ size = 40, className = '' }) => {
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const bgId = `eclipzeBg-${uid}`;
  const coronaId = `eclipzeCorona-${uid}`;
  const haloId = `eclipzeHalo-${uid}`;

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={bgId} x1="0" y1="0" x2="64" y2="64" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#101018" />
          <stop offset="100%" stopColor="#06060b" />
        </linearGradient>
        <linearGradient id={coronaId} x1="12" y1="12" x2="52" y2="52" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="var(--eclipze-accent, #7c3aed)" />
          <stop offset="55%" stopColor="var(--eclipze-accent-2, #a855f7)" />
          <stop offset="100%" stopColor="#f8fafc" stopOpacity="0.9" />
        </linearGradient>
        <radialGradient id={haloId} cx="50%" cy="50%" r="50%">
          <stop offset="55%" stopColor="var(--eclipze-accent, #7c3aed)" stopOpacity="0.52" />
          <stop offset="100%" stopColor="var(--eclipze-accent, #7c3aed)" stopOpacity="0" />
        </radialGradient>
      </defs>

      <rect width="64" height="64" rx="16" fill={`url(#${bgId})`} />
      <rect x="1" y="1" width="62" height="62" rx="15" stroke="white" strokeOpacity="0.09" strokeWidth="1" />

      {/* Dynamic theme-reactive luminous corona halo */}
      <circle cx="32" cy="32" r="24" fill={`url(#${haloId})`} />

      {/* Precision outer eclipse ring */}
      <circle cx="32" cy="32" r="19" stroke={`url(#${coronaId})`} strokeWidth="2.6" />

      {/* Dark occulted lunar core */}
      <circle cx="32" cy="32" r="15.5" fill="#090910" />

      {/* Symmetrical solar crescent flare & diamond bead */}
      <path
        d="M19.2 21.5A16 16 0 0 1 44.8 21.5A14 14 0 0 0 19.2 21.5Z"
        fill={`url(#${coronaId})`}
      />
      <circle cx="32" cy="13" r="1.9" fill="#f8fafc" />
    </svg>
  );
};
