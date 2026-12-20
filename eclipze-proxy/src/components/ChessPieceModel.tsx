import React, { useEffect, useState } from 'react';

export type ChessPieceStyleId = 'neo' | 'wood' | 'alpha';

const VALID_PIECE_CODES = new Set([
  'wp',
  'wn',
  'wb',
  'wr',
  'wq',
  'wk',
  'bp',
  'bn',
  'bb',
  'br',
  'bq',
  'bk',
]);

const FallbackPieceSvg: React.FC<{
  code: string;
  className?: string;
  pieceStyle?: ChessPieceStyleId;
}> = ({ code, className = 'w-full h-full', pieceStyle = 'neo' }) => {
  const isWhite = code[0] === 'w';
  const palette =
    pieceStyle === 'wood'
      ? {
          fill: isWhite ? '#f5deb3' : '#5c3317',
          stroke: '#2a1506',
          detail: isWhite ? '#3b1f0b' : '#e6c89e',
          hi: isWhite ? '#fff5dc' : '#8b5a2b',
        }
      : pieceStyle === 'alpha'
      ? {
          fill: isWhite ? '#ffffff' : '#18181b',
          stroke: isWhite ? '#18181b' : '#09090b',
          detail: isWhite ? '#18181b' : '#e4e4e7',
          hi: isWhite ? '#f4f4f5' : '#3f3f46',
        }
      : {
          fill: isWhite ? '#f8f8f5' : '#413e3b',
          stroke: '#1c1a18',
          detail: isWhite ? '#1c1a18' : '#d6d3d1',
          hi: isWhite ? '#ffffff' : '#57534e',
        };

  const { fill, stroke, detail, hi } = palette;
  const type = code[1];

  switch (type) {
    case 'p':
      return (
        <svg viewBox="0 0 45 45" className={className}>
          <path
            d="M22.5 9c-2.2 0-4 1.8-4 4 0 1.4.7 2.6 1.8 3.3-2.5 1.1-4.1 3.5-4.1 6.3 0 1.9.8 3.6 2 4.9-3.1 1.3-5.2 4.3-5.2 7.8v2.2h19v-2.2c0-3.5-2.1-6.5-5.2-7.8 1.2-1.3 2-3 2-4.9 0-2.8-1.6-5.2-4.1-6.3 1.1-.7 1.8-1.9 1.8-3.3 0-2.2-1.8-4-4-4z"
            fill={fill}
            stroke={stroke}
            strokeWidth="2"
            strokeLinejoin="round"
          />
          <rect x="11.5" y="36" width="22" height="4" rx="1.5" fill={fill} stroke={stroke} strokeWidth="2" />
          <path d="M20.5 12c0-.9.7-1.6 1.6-1.6" stroke={hi} strokeWidth="1.2" fill="none" strokeLinecap="round" />
        </svg>
      );
    case 'r':
      return (
        <svg viewBox="0 0 45 45" className={className}>
          <g fill={fill} stroke={stroke} strokeWidth="2" strokeLinejoin="round" strokeLinecap="round">
            <path d="M9 39h27v-3H9v3zM12 36v-4h21v4H12zM11 14V9h4v2h5V9h5v2h5V9h4v5" />
            <path d="M34 14l-3 3H14l-3-3" />
            <path d="M31 17v12.5H14V17" />
            <path d="M31 29.5l1.5 2.5h-20l1.5-2.5" />
          </g>
        </svg>
      );
    case 'n':
      return (
        <svg viewBox="0 0 45 45" className={className}>
          <g fill={fill} stroke={stroke} strokeWidth="2" strokeLinejoin="round" strokeLinecap="round">
            <path d="M22 10c10.5 1 16.5 8 16 29H15c0-9 10-6.5 8-21" />
            <path d="M24 18c.38 2.91-5.55 7.37-8 9-3 2-2.82 4.34-5 4-1.04-.94 1.41-3.04 0-3-1 0 .19 1.23-1 2-1 0-4 1-4-4 0-2 6-12 6-12s1.89-1.9 2-3.5c-.73-.99-.5-2-.5-3 1-1 3 2.5 3 2.5h2s.78-1.99 2.5-3c1 0 1 3 1 3" />
            <circle cx="15" cy="15.5" r="1.2" fill={detail} stroke="none" />
            <rect x="11" y="37" width="25" height="3.5" rx="1.5" />
          </g>
        </svg>
      );
    case 'b':
      return (
        <svg viewBox="0 0 45 45" className={className}>
          <g fill={fill} stroke={stroke} strokeWidth="2" strokeLinejoin="round" strokeLinecap="round">
            <path d="M9 36c3.39-.97 10.11.43 13.5-2 3.39 2.43 10.11 1.03 13.5 2 0 0 1.65.54 3 2-.68.97-1.65.99-3 .5-3.39-.97-10.11.46-13.5-1-3.39 1.46-10.11.03-13.5 1-1.35.49-2.32.47-3-.5 1.35-1.94 3-2 3-2z" />
            <path d="M15 32c2.5 2.5 12.5 2.5 15 0 .5-1.5 0-2 0-2 0-2.5-2.5-4-2.5-4 5.5-1.5 6-11.5-5-15.5-11 4-10.5 14-5 15.5 0 0-2.5 1.5-2.5 4 0 0-.5.5 0 2z" />
            <circle cx="22.5" cy="8" r="2.5" />
            <path d="M17.5 26h10M15 30h15M22.5 15.5v5M20 18h5" stroke={detail} strokeWidth="1.6" />
          </g>
        </svg>
      );
    case 'q':
      return (
        <svg viewBox="0 0 45 45" className={className}>
          <g fill={fill} stroke={stroke} strokeWidth="2" strokeLinejoin="round" strokeLinecap="round">
            <circle cx="6" cy="12" r="2.4" />
            <circle cx="14" cy="9" r="2.4" />
            <circle cx="22.5" cy="8" r="2.4" />
            <circle cx="31" cy="9" r="2.4" />
            <circle cx="39" cy="12" r="2.4" />
            <path d="M9 26c8.5-1.5 21-1.5 27 0l2.5-12.5L31 25l-.3-14.1-5.2 13.6-3-14.5-3 14.5-5.2-13.6L14 25 6.5 13.5 9 26z" />
            <path d="M9 26c0 2 1.5 2 2.5 4 1 1.5 1 1 .5 3.5-1.5 1-1.5 2.5-1.5 2.5-1.5 1.5.5 2.5.5 2.5 6.5 1 16.5 1 23 0 0 0 1.5-1 0-2.5 0 0 .5-1.5-1-2.5-.5-2.5-.5-2 .5-3.5 1-2 2.5-2 2.5-4-8.5-1.5-18.5-1.5-27 0z" />
          </g>
        </svg>
      );
    case 'k':
      return (
        <svg viewBox="0 0 45 45" className={className}>
          <g fill={fill} stroke={stroke} strokeWidth="2" strokeLinejoin="round" strokeLinecap="round">
            <path d="M22.5 11.63V6M20 8h5" />
            <path d="M22.5 25s4.5-7.5 3-10.5c0 0-1-2.5-3-2.5s-3 2.5-3 2.5c-1.5 3 3 10.5 3 10.5" />
            <path d="M11.5 37c5.5 3.5 15.5 3.5 21 0v-7s9-4.5 6-10.5c-4-6.5-13.5-3.5-16 4V27v-3.5c-3.5-7.5-13-10.5-16-4-3 6 5 10 5 10V37z" />
            <path d="M11.5 30c5.5-3 15.5-3 21 0M11.5 33.5c5.5-3 15.5-3 21 0M11.5 37c5.5-3 15.5-3 21 0" stroke={detail} strokeWidth="1.4" />
          </g>
        </svg>
      );
    default:
      return null;
  }
};

export const ChessComNeoPiece: React.FC<{
  code: string;
  className?: string;
  pieceStyle?: ChessPieceStyleId;
}> = ({ code, className = 'w-full h-full', pieceStyle = 'neo' }) => {
  const normalized = code.toLowerCase();
  const [srcStage, setSrcStage] = useState<'local' | 'cdn' | 'svg'>(
    pieceStyle === 'neo' ? 'local' : 'cdn'
  );

  useEffect(() => {
    setSrcStage(pieceStyle === 'neo' ? 'local' : 'cdn');
  }, [normalized, pieceStyle]);

  if (!VALID_PIECE_CODES.has(normalized)) return null;
  if (srcStage === 'svg') {
    return <FallbackPieceSvg code={normalized} className={className} pieceStyle={pieceStyle} />;
  }

  const cdnStyle = pieceStyle === 'wood' ? 'wood' : pieceStyle === 'alpha' ? 'alpha' : 'neo';
  const src =
    srcStage === 'local'
      ? `/chess-pieces/neo/${normalized}.png`
      : `https://images.chesscomfiles.com/chess-themes/pieces/${cdnStyle}/150/${normalized}.png`;

  return (
    <img
      src={src}
      alt={normalized}
      draggable={false}
      referrerPolicy="no-referrer"
      onError={() => setSrcStage((prev) => (prev === 'local' ? 'cdn' : 'svg'))}
      className={`${className} object-contain select-none pointer-events-none`}
    />
  );
};
