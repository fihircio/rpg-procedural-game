import React, { useState } from 'react';
import {
  BESTIARY_ENTRIES,
  BestiaryEntry,
  BestiaryMap,
  countDiscoveredFauna,
} from '../game/bestiary';
import { EnemyKind } from '../game/types';

interface BestiaryModalProps {
  bestiary: BestiaryMap;
  initialKind?: EnemyKind;
  onClose: () => void;
}

const FaunaPortrait: React.FC<{ kind: EnemyKind; discovered: boolean }> = ({
  kind,
  discovered,
}) => {
  const silhouetteFill = '#0f2019';
  const outline = '#060d0a';

  return (
    <svg
      viewBox="0 0 120 120"
      className="w-24 h-24 shrink-0 rounded-lg bg-[#09140f] border border-[#244334]"
      aria-hidden="true"
    >
      <circle cx="60" cy="60" r="44" fill="rgba(134, 239, 172, 0.05)" />
      {kind === 'stalker' && (
        <g transform="translate(60, 62) rotate(-18)">
          <path
            d="M-16 -4 L-44 4 L-16 4 Z"
            fill={discovered ? '#b45309' : silhouetteFill}
            stroke={outline}
            strokeWidth="2.5"
          />
          <ellipse
            cx="0"
            cy="0"
            rx="22"
            ry="13"
            fill={discovered ? '#d97706' : silhouetteFill}
            stroke={outline}
            strokeWidth="2.5"
          />
          <path
            d="M12 -9 L30 0 L12 9 Z"
            fill={discovered ? '#fef08a' : silhouetteFill}
            stroke={outline}
            strokeWidth="2.5"
          />
          {discovered && (
            <>
              <circle cx="17" cy="-3.5" r="2.2" fill="#ef4444" />
              <circle cx="17" cy="3.5" r="2.2" fill="#ef4444" />
            </>
          )}
        </g>
      )}

      {kind === 'brute' && (
        <g transform="translate(58, 60)">
          <ellipse
            cx="0"
            cy="0"
            rx="28"
            ry="25"
            fill={discovered ? '#475569' : silhouetteFill}
            stroke={outline}
            strokeWidth="2.8"
          />
          <ellipse
            cx="4"
            cy="-21"
            rx="12"
            ry="8"
            transform="rotate(16 4 -21)"
            fill={discovered ? '#94a3b8' : silhouetteFill}
            stroke={outline}
            strokeWidth="2.4"
          />
          <ellipse
            cx="4"
            cy="21"
            rx="12"
            ry="8"
            transform="rotate(-16 4 21)"
            fill={discovered ? '#94a3b8' : silhouetteFill}
            stroke={outline}
            strokeWidth="2.4"
          />
          <rect
            x="16"
            y="8"
            width="22"
            height="12"
            rx="2"
            fill={discovered ? '#cbd5e1' : silhouetteFill}
            stroke={outline}
            strokeWidth="2.4"
          />
          {discovered && <rect x="13" y="-9" width="6" height="18" fill="#ef4444" />}
        </g>
      )}

      {kind === 'spitter' && (
        <g transform="translate(58, 60)">
          <ellipse
            cx="-2"
            cy="0"
            rx="24"
            ry="19"
            fill={discovered ? '#6b21a8' : silhouetteFill}
            stroke={outline}
            strokeWidth="2.6"
          />
          <circle
            cx="-7"
            cy="-9"
            r="7.5"
            fill={discovered ? '#a3e635' : silhouetteFill}
            stroke={outline}
            strokeWidth="2.2"
          />
          <circle
            cx="-7"
            cy="9"
            r="7.5"
            fill={discovered ? '#a3e635' : silhouetteFill}
            stroke={outline}
            strokeWidth="2.2"
          />
          <circle
            cx="15"
            cy="0"
            r="6.5"
            fill={discovered ? '#d9f99d' : silhouetteFill}
            stroke={outline}
            strokeWidth="2.2"
          />
        </g>
      )}

      {kind === 'vine' && (
        <g transform="translate(60, 60)">
          <polygon
            points="32,0 11,11 16,28 -4,14 -24,26 -14,2 -30,-12 -8,-14 0,-32 10,-12"
            fill={discovered ? '#166534' : silhouetteFill}
            stroke={outline}
            strokeWidth="2.6"
          />
          <circle
            cx="0"
            cy="0"
            r="9"
            fill={discovered ? '#f43f5e' : '#182f25'}
            stroke={outline}
            strokeWidth="2"
          />
        </g>
      )}

      {kind === 'hunter' && (
        <g transform="translate(58, 60)">
          {discovered && (
            <polygon points="10,-4 48,-24 48,20 10,4" fill="rgba(253, 224, 71, 0.2)" />
          )}
          <rect
            x="-18"
            y="-18"
            width="28"
            height="36"
            rx="8"
            fill={discovered ? '#1e3a5f' : silhouetteFill}
            stroke={outline}
            strokeWidth="2.6"
          />
          <circle
            cx="4"
            cy="0"
            r="12"
            fill={discovered ? '#334155' : silhouetteFill}
            stroke={outline}
            strokeWidth="2.4"
          />
          <rect
            x="10"
            y="4"
            width="24"
            height="6"
            rx="2"
            fill={discovered ? '#94a3b8' : silhouetteFill}
            stroke={outline}
            strokeWidth="2"
          />
          {discovered && <rect x="11" y="-6" width="5" height="12" rx="1.5" fill="#38bdf8" />}
        </g>
      )}

      {kind === 'boss' && (
        <g transform="translate(60, 60)">
          <path
            d="M-34 -18 L-10 -8 L-12 -32 L6 -16 L24 -30 L18 -8 L36 0 L18 8 L24 30 L6 16 L-12 32 L-10 8 L-34 18 L-22 0 Z"
            fill={discovered ? '#4c0519' : silhouetteFill}
            stroke={outline}
            strokeWidth="2.8"
          />
          <ellipse
            cx="0"
            cy="0"
            rx="22"
            ry="18"
            fill={discovered ? '#881337' : silhouetteFill}
            stroke={outline}
            strokeWidth="2.4"
          />
          {discovered && (
            <>
              <circle cx="14" cy="-6" r="3" fill="#fde047" />
              <circle cx="14" cy="6" r="3" fill="#fde047" />
              <circle cx="-6" cy="0" r="5" fill="#fb7185" />
            </>
          )}
        </g>
      )}

      {kind === 'ultra' && (
        <g transform="translate(60, 60)">
          {/* crown of horns */}
          <path
            d="M-46 -8 L-30 -20 L-36 -44 L-14 -28 L-4 -50 L8 -28 L28 -46 L26 -20 L46 -8 L30 2 L44 12 L26 22 L34 46 L10 28 L0 50 L-10 28 L-34 46 L-26 22 L-44 12 L-30 2 Z"
            fill={discovered ? '#2a0b12' : silhouetteFill}
            stroke={outline}
            strokeWidth="2.8"
          />
          {/* inner carapace */}
          <path
            d="M-30 -4 L-14 -22 L10 -24 L28 -8 L32 8 L14 22 L-10 24 L-28 10 Z"
            fill={discovered ? '#4c0519' : silhouetteFill}
            stroke={outline}
            strokeWidth="2.4"
          />
          {discovered && (
            <>
              {/* hot vent cracks + magenta maw */}
              <path d="M-24 -2 L-12 -6 L-16 2 L-4 0" fill="none" stroke="#f43f5e" strokeWidth="2" strokeLinecap="round" />
              <path d="M4 12 L14 8 L10 16 L22 14" fill="none" stroke="#fb7185" strokeWidth="1.8" strokeLinecap="round" />
              <ellipse cx="12" cy="0" rx="7" ry="9" fill="#e11d48" stroke="#fda4af" strokeWidth="1.4" />
              <ellipse cx="13" cy="0" rx="2.6" ry="4.2" fill="#fde68a" />
              {/* pale white-hot eyes */}
              <circle cx="24" cy="-9" r="3.1" fill="#f8fafc" />
              <circle cx="24" cy="9" r="3.1" fill="#f8fafc" />
              <circle cx="25.2" cy="-9" r="1.2" fill="#f43f5e" />
              <circle cx="25.2" cy="9" r="1.2" fill="#f43f5e" />
            </>
          )}
        </g>
      )}

      {kind === 'cave_stalker' && (
        <g transform="translate(60, 60) rotate(-14)">
          <path
            d="M-30 -6 L-12 -14 L12 -10 L34 0 L12 10 L-12 14 L-30 6 Z"
            fill={discovered ? '#1e293b' : silhouetteFill}
            stroke={outline}
            strokeWidth="2.5"
          />
          <path
            d="M8 -16 L24 -24 L18 -8 M8 16 L24 24 L18 8"
            fill="none"
            stroke={discovered ? '#67e8f9' : silhouetteFill}
            strokeWidth="3"
            strokeLinecap="round"
          />
          {discovered && (
            <>
              <circle cx="14" cy="-5" r="2.2" fill="#22d3ee" />
              <circle cx="14" cy="5" r="2.2" fill="#22d3ee" />
              <path d="M-14 0 L8 0" stroke="#38bdf8" strokeWidth="1.6" strokeDasharray="3 2" />
            </>
          )}
        </g>
      )}

      {kind === 'crystal_beetle' && (
        <g transform="translate(60, 60)">
          <ellipse
            cx="0"
            cy="2"
            rx="25"
            ry="20"
            fill={discovered ? '#312e81' : silhouetteFill}
            stroke={outline}
            strokeWidth="2.6"
          />
          <polygon
            points="-12,-14 -4,-34 5,-14"
            fill={discovered ? '#c084fc' : silhouetteFill}
            stroke={outline}
            strokeWidth="2"
          />
          <polygon
            points="4,-12 14,-28 19,-8"
            fill={discovered ? '#38bdf8' : silhouetteFill}
            stroke={outline}
            strokeWidth="2"
          />
          <polygon
            points="-18,-6 -8,-22 -2,-6"
            fill={discovered ? '#a855f7' : silhouetteFill}
            stroke={outline}
            strokeWidth="2"
          />
          {discovered && (
            <>
              <circle cx="18" cy="-4" r="2.2" fill="#e879f9" />
              <circle cx="18" cy="6" r="2.2" fill="#e879f9" />
            </>
          )}
        </g>
      )}

      {kind === 'sky_skimmer' && (
        <g transform="translate(60, 60) rotate(-12)">
          <path
            d="M-8 0 L-34 -26 L4 -10 L34 0 L4 10 L-34 26 Z"
            fill={discovered ? '#0284c7' : silhouetteFill}
            stroke={outline}
            strokeWidth="2.5"
          />
          <ellipse
            cx="4"
            cy="0"
            rx="20"
            ry="7"
            fill={discovered ? '#bae6fd' : silhouetteFill}
            stroke={outline}
            strokeWidth="2.2"
          />
          {discovered && (
            <>
              <circle cx="17" cy="-2.8" r="2" fill="#fde047" />
              <circle cx="17" cy="2.8" r="2" fill="#fde047" />
            </>
          )}
        </g>
      )}

      {kind === 'crag_raptor' && (
        <g transform="translate(60, 62)">
          <path
            d="M-36 -18 L-10 -6 L-24 22 L0 10 L24 22 L10 -6 L36 -18 L12 -14 L0 -32 L-12 -14 Z"
            fill={discovered ? '#b45309' : silhouetteFill}
            stroke={outline}
            strokeWidth="2.4"
          />
          <ellipse
            cx="0"
            cy="-2"
            rx="12"
            ry="15"
            fill={discovered ? '#475569' : silhouetteFill}
            stroke={outline}
            strokeWidth="2.2"
          />
          <polygon
            points="-4,-18 4,-18 0,-28"
            fill={discovered ? '#fde047' : silhouetteFill}
            stroke={outline}
            strokeWidth="2"
          />
          {discovered && (
            <>
              <circle cx="-4" cy="-12" r="2" fill="#38bdf8" />
              <circle cx="4" cy="-12" r="2" fill="#38bdf8" />
            </>
          )}
        </g>
      )}

      {kind === 'dodo' && (
        <g transform="translate(58, 62)">
          {/* tail tuft */}
          <path
            d="M-30 2 L-45 -9 L-38 2 L-47 8 L-31 9 Z"
            fill={discovered ? '#94a3b8' : silhouetteFill}
            stroke={outline}
            strokeWidth="2.2"
            strokeLinejoin="round"
          />
          {/* legs + feet */}
          <rect x="-8" y="22" width="4.5" height="12" rx="1.6" fill={discovered ? '#e8a33d' : silhouetteFill} />
          <rect x="7" y="22" width="4.5" height="12" rx="1.6" fill={discovered ? '#e8a33d' : silhouetteFill} />
          <path
            d="M-11 34 L-2 34 M7 34 L16 34"
            stroke={discovered ? '#e8a33d' : silhouetteFill}
            strokeWidth="3.4"
            strokeLinecap="round"
          />
          {/* plump body */}
          <ellipse
            cx="-4"
            cy="8"
            rx="25"
            ry="21"
            fill={discovered ? '#64748b' : silhouetteFill}
            stroke={outline}
            strokeWidth="2.6"
          />
          {discovered && (
            <>
              <ellipse cx="2" cy="14" rx="15" ry="11" fill="#e9e1cf" />
              <path
                d="M-24 0 Q-6 -4 4 10 Q-10 14 -22 6 Z"
                fill="#94a3b8"
                stroke={outline}
                strokeWidth="1.8"
              />
            </>
          )}
          {/* head + crest */}
          <circle
            cx="16"
            cy="-16"
            r="11.5"
            fill={discovered ? '#7c8aa0' : silhouetteFill}
            stroke={outline}
            strokeWidth="2.4"
          />
          <path
            d="M10 -25 L7 -34 L14 -29 L15 -37 L19 -27"
            fill={discovered ? '#94a3b8' : silhouetteFill}
            stroke={outline}
            strokeWidth="1.8"
            strokeLinejoin="round"
          />
          {/* big hooked beak */}
          <path
            d="M24 -21 Q40 -24 47 -15 Q52 -6 42 -1 Q44 -9 35 -12 L25 -12 Z"
            fill={discovered ? '#e6d3a8' : silhouetteFill}
            stroke={outline}
            strokeWidth="2.2"
            strokeLinejoin="round"
          />
          {discovered && (
            <>
              <circle cx="43" cy="-5" r="2.6" fill="#8a7350" />
              <circle cx="20" cy="-18" r="3.4" fill="#fbbf24" />
              <circle cx="21" cy="-18" r="1.7" fill="#0b1210" />
              <circle cx="21.8" cy="-19" r="0.8" fill="#fff" />
            </>
          )}
        </g>
      )}

      {kind === 'researcher' && (
        <g transform="translate(58, 62)">
          {/* head */}
          <circle
            cx="0"
            cy="-32"
            r="12.5"
            fill={discovered ? '#e8b98f' : silhouetteFill}
            stroke={outline}
            strokeWidth="2.4"
          />
          {discovered && (
            <>
              <path
                d="M-12 -36 Q-10 -47 0 -47 Q11 -47 12 -36 Q6 -42 0 -41 Q-6 -42 -12 -36 Z"
                fill="#4b4640"
                stroke={outline}
                strokeWidth="1.8"
              />
              <circle cx="-5" cy="-32" r="3.6" fill="rgba(103,232,249,0.35)" stroke="#1f2937" strokeWidth="1.8" />
              <circle cx="5" cy="-32" r="3.6" fill="rgba(103,232,249,0.35)" stroke="#1f2937" strokeWidth="1.8" />
              <line x1="-1.4" y1="-32" x2="1.4" y2="-32" stroke="#1f2937" strokeWidth="1.6" />
              <path d="M-2.5 -24 Q0 -26 2.5 -24" stroke="#7c5a44" strokeWidth="1.6" fill="none" strokeLinecap="round" />
            </>
          )}
          {/* lab coat */}
          <path
            d="M-14 -18 L-19 30 L19 30 L14 -18 Q0 -23 -14 -18 Z"
            fill={discovered ? '#e7e5e0' : silhouetteFill}
            stroke={outline}
            strokeWidth="2.6"
            strokeLinejoin="round"
          />
          {discovered && (
            <>
              <path d="M-5 -19 L0 -2 L5 -19 Z" fill="#7b8b95" />
              <path d="M-6 -19 L-11 -4 L-3 -2 Z" fill="#cfcbc3" />
              <path d="M6 -19 L11 -4 L3 -2 Z" fill="#cfcbc3" />
              <rect x="-1.5" y="-3" width="3" height="12" fill="#0f766e" />
              <rect x="8" y="8" width="6" height="7" rx="1.2" fill="#fbbf24" stroke={outline} strokeWidth="1.4" />
              <circle cx="0" cy="16" r="1.3" fill="#9aa5ad" />
              <circle cx="0" cy="22" r="1.3" fill="#9aa5ad" />
            </>
          )}
          {/* arms: left down, right raised with datapad */}
          <path
            d="M-17 -12 Q-24 4 -20 18"
            stroke={discovered ? '#dcd8d0' : silhouetteFill}
            strokeWidth="7.5"
            fill="none"
            strokeLinecap="round"
          />
          <path
            d="M17 -12 Q24 -2 22 10"
            stroke={discovered ? '#dcd8d0' : silhouetteFill}
            strokeWidth="7.5"
            fill="none"
            strokeLinecap="round"
          />
          {discovered && (
            <>
              <rect
                x="15"
                y="-2"
                width="15"
                height="19"
                rx="2"
                fill="#1f2937"
                stroke={outline}
                strokeWidth="2"
                transform="rotate(9 22 8)"
              />
              <rect x="18" y="2" width="9" height="8" rx="1" fill="#67e8f9" transform="rotate(9 22 8)" />
            </>
          )}
        </g>
      )}

      {kind === 'camper' && (
        <g transform="translate(58, 64)">
          {/* backpack */}
          <rect x="-27" y="-18" width="18" height="34" rx="5" fill={discovered ? '#6b4a2b' : silhouetteFill} stroke={outline} strokeWidth="2.2" />
          {/* teal hoodie */}
          <path d="M-15 -18 L-19 34 L19 34 L15 -18 Q0 -24 -15 -18 Z" fill={discovered ? '#2f6f6a' : silhouetteFill} stroke={outline} strokeWidth="2.6" strokeLinejoin="round" />
          <path d="M-11 -17 Q0 -8 11 -17 L8 -10 Q0 -4 -8 -10 Z" fill={discovered ? '#3f8a83' : silhouetteFill} stroke={outline} strokeWidth="1.8" />
          {/* head + mustard beanie */}
          <circle cx="0" cy="-32" r="12" fill={discovered ? '#e8b98f' : silhouetteFill} stroke={outline} strokeWidth="2.4" />
          <path d="M-12 -36 Q-11 -49 0 -49 Q11 -49 12 -36 Q0 -42 -12 -36 Z" fill={discovered ? '#f2b035' : silhouetteFill} stroke={outline} strokeWidth="2.2" />
          <rect x="-12" y="-38" width="24" height="5" rx="2.5" fill={discovered ? '#d99a22' : silhouetteFill} stroke={outline} strokeWidth="1.8" />
          {discovered && (
            <>
              <circle cx="-4.5" cy="-31" r="1.8" fill="#1b2430" />
              <circle cx="4.5" cy="-31" r="1.8" fill="#1b2430" />
              <path d="M-3 -25 Q0 -22.5 3 -25" stroke="#7c5a44" strokeWidth="1.6" fill="none" strokeLinecap="round" />
              <rect x="-9" y="9" width="18" height="6" rx="2" fill="#f2b035" opacity="0.92" />
              <path d="M11 5 L23 -6" stroke="#b45309" strokeWidth="2" strokeLinecap="round" />
              <circle cx="24" cy="-7" r="3.4" fill="#fde68a" stroke={outline} strokeWidth="1.4" />
            </>
          )}
        </g>
      )}

      {kind === 'vlogger' && (
        <g transform="translate(54, 64)">
          {/* rose hoodie */}
          <path d="M-14 -18 L-18 34 L18 34 L14 -18 Q0 -24 -14 -18 Z" fill={discovered ? '#f472b6' : silhouetteFill} stroke={outline} strokeWidth="2.6" strokeLinejoin="round" />
          <path d="M-10 -16 L-12 12" stroke={discovered ? '#831843' : silhouetteFill} strokeWidth="3.5" strokeLinecap="round" />
          {/* head + cap */}
          <circle cx="0" cy="-32" r="12" fill={discovered ? '#e8b98f' : silhouetteFill} stroke={outline} strokeWidth="2.4" />
          <path d="M-12 -36 Q-9 -48 2 -47 Q12 -46 12 -36 Z" fill={discovered ? '#1f2937' : silhouetteFill} stroke={outline} strokeWidth="2.2" />
          <path d="M7 -37 Q20 -36 24 -31 Q16 -31 8 -32 Z" fill={discovered ? '#374151' : silhouetteFill} stroke={outline} strokeWidth="1.8" />
          {discovered && (
            <>
              <circle cx="-4" cy="-31" r="1.8" fill="#1b2430" />
              <circle cx="5" cy="-31" r="1.8" fill="#1b2430" />
              <path d="M-3 -25 Q0 -22 4 -25" stroke="#7c5a44" strokeWidth="1.6" fill="none" strokeLinecap="round" />
              <rect x="-26" y="6" width="11" height="18" rx="2" fill="#374151" stroke={outline} strokeWidth="1.6" transform="rotate(-8 -20 15)" />
              <rect x="-24" y="9" width="7" height="6" rx="1" fill="#fde68a" transform="rotate(-8 -20 12)" />
            </>
          )}
          {/* raised arm with selfie stick + phone */}
          <path d="M14 -12 Q26 -16 32 -24" stroke={discovered ? '#f9a8d4' : silhouetteFill} strokeWidth="7" fill="none" strokeLinecap="round" />
          <line x1="32" y1="-24" x2="40" y2="-44" stroke={discovered ? '#111827' : silhouetteFill} strokeWidth="3" strokeLinecap="round" />
          <rect x="31" y="-58" width="19" height="28" rx="3.5" fill={discovered ? '#111827' : silhouetteFill} stroke={outline} strokeWidth="2.2" transform="rotate(14 40 -44)" />
          {discovered && (
            <>
              <rect x="34" y="-54" width="13" height="20" rx="1.6" fill="#bae6fd" transform="rotate(14 40 -44)" />
              <circle cx="37" cy="-51" r="2.2" fill="#ef4444" />
              <path d="M36 -40 L44 -40" stroke="#0284c7" strokeWidth="1.6" transform="rotate(14 40 -44)" />
            </>
          )}
        </g>
      )}

      {kind === 'adventurer' && (
        <g transform="translate(58, 64)">
          {/* backpack */}
          <rect x="-29" y="-14" width="16" height="30" rx="4" fill={discovered ? '#4d5a2a' : silhouetteFill} stroke={outline} strokeWidth="2.2" />
          {/* khaki vest */}
          <path d="M-16 -18 L-20 34 L20 34 L16 -18 Q0 -25 -16 -18 Z" fill={discovered ? '#8a7a4a' : silhouetteFill} stroke={outline} strokeWidth="2.6" strokeLinejoin="round" />
          <path d="M-6 -18 L-9 6 L-2 8 Z" fill={discovered ? '#4d5a2a' : silhouetteFill} />
          {/* head + wide-brim hat */}
          <circle cx="0" cy="-32" r="12" fill={discovered ? '#d9a67a' : silhouetteFill} stroke={outline} strokeWidth="2.4" />
          <path d="M-26 -38 Q0 -44 26 -38 Q20 -33 12 -34 L-12 -34 Q-20 -33 -26 -38 Z" fill={discovered ? '#6b5a32' : silhouetteFill} stroke={outline} strokeWidth="2.4" strokeLinejoin="round" />
          <path d="M-12 -38 Q-10 -50 0 -50 Q10 -50 12 -38 Z" fill={discovered ? '#7c6a3c' : silhouetteFill} stroke={outline} strokeWidth="2.2" />
          {discovered && (
            <>
              <rect x="-13" y="-40" width="26" height="4" rx="2" fill="#4d3b1d" />
              <circle cx="-4.5" cy="-31" r="1.8" fill="#1b2430" />
              <circle cx="4.5" cy="-31" r="1.8" fill="#1b2430" />
              <path d="M-3 -25 Q0 -22.5 3 -25" stroke="#7c5a44" strokeWidth="1.6" fill="none" strokeLinecap="round" />
              <path d="M-7 -12 L-15 8" stroke="#3f6212" strokeWidth="4" strokeLinecap="round" />
              <circle cx="-16" cy="11" r="3.2" fill="#1f2937" stroke={outline} strokeWidth="1.4" />
            </>
          )}
          {/* rifle across the body */}
          <path d="M-22 22 L26 -14" stroke={discovered ? '#3f3f46' : silhouetteFill} strokeWidth="4.6" strokeLinecap="round" />
          <path d="M-28 26 L-18 18" stroke={discovered ? '#7c4a1e' : silhouetteFill} strokeWidth="7" strokeLinecap="round" />
          {discovered && (
            <>
              <rect x="18" y="-14" width="14" height="4" rx="1.5" fill="#18181b" transform="rotate(-35 18 -14)" />
              <circle cx="32" cy="-20" r="2" fill="#fbbf24" />
            </>
          )}
          {/* arms */}
          <path d="M-15 -12 Q-22 4 -12 16" stroke={discovered ? '#9b8a56' : silhouetteFill} strokeWidth="7" fill="none" strokeLinecap="round" />
          <path d="M15 -12 Q22 0 12 12" stroke={discovered ? '#9b8a56' : silhouetteFill} strokeWidth="7" fill="none" strokeLinecap="round" />
        </g>
      )}

      {!discovered && (
        <text
          x="60"
          y="67"
          textAnchor="middle"
          fill="#4b755c"
          fontFamily="'JetBrains Mono', monospace"
          fontWeight="700"
          fontSize="24"
        >
          ?
        </text>
      )}
    </svg>
  );
};

export const BestiaryModal: React.FC<BestiaryModalProps> = ({
  bestiary,
  initialKind,
  onClose,
}) => {
  const firstDiscovered = BESTIARY_ENTRIES.find((e) => bestiary[e.kind]?.discovered)?.kind;
  const [selectedKind, setSelectedKind] = useState<EnemyKind>(
    initialKind ?? firstDiscovered ?? 'stalker'
  );

  const selectedEntry: BestiaryEntry =
    BESTIARY_ENTRIES.find((e) => e.kind === selectedKind) ?? BESTIARY_ENTRIES[0];
  const selectedProg = bestiary[selectedEntry.kind];
  const discoveredCount = countDiscoveredFauna(bestiary);

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center p-4 md:p-8 bg-[#040a07]/80 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="bestiary-heading"
    >
      <div className="w-full max-w-3xl max-h-[calc(100vh-2rem)] md:max-h-[calc(100vh-4rem)] overflow-y-auto rounded-xl bg-[#0c1813] border border-[#86efac]/25 p-6 md:p-7 shadow-[0_24px_64px_rgba(0,0,0,0.75)]">
        {/* Header */}
        <div className="flex items-center justify-between gap-4 pb-4 border-b border-[#223e30]">
          <div>
            <h2
              id="bestiary-heading"
              className="font-display text-2xl md:text-3xl font-extrabold text-[#f0fdf4] tracking-tight"
            >
              Jungle Bestiary
            </h2>
            <p className="text-xs text-[#8bb59b] font-mono-tabular mt-0.5">
              {discoveredCount} / {BESTIARY_ENTRIES.length} Fauna Catalogued · Press B or Esc to Close
            </p>
          </div>
          <button
            type="button"
            onClick={(e) => {
              e.currentTarget.blur();
              onClose();
            }}
            className="px-4 py-2 rounded-lg bg-[#142920] hover:bg-[#1d3a2d] text-[#e2f5ea] border border-[#2d5742] text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap"
          >
            Close
          </button>
        </div>

        {/* 2-Column Selector + Detail Panel */}
        <div className="grid grid-cols-1 md:grid-cols-[240px_1fr] gap-5 pt-5">
          {/* Left Fauna List */}
          <div className="flex flex-col gap-2 md:max-h-[calc(100vh-16rem)] md:overflow-y-auto md:pr-1" role="tablist" aria-label="Jungle fauna entries">
            {BESTIARY_ENTRIES.map((entry) => {
              const prog = bestiary[entry.kind];
              const isSelected = entry.kind === selectedEntry.kind;
              return (
                <button
                  key={entry.kind}
                  type="button"
                  role="tab"
                  aria-selected={isSelected}
                  onClick={() => setSelectedKind(entry.kind)}
                  className={`w-full text-left px-3.5 py-2.5 rounded-lg border transition-colors cursor-pointer ${
                    isSelected
                      ? 'bg-[#152e23] border-[#67e8f9]/60 text-[#f0fdf4]'
                      : 'bg-[#0f1f18] hover:bg-[#13271e] border-[#203c2e] text-[#b5d6c2]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-sm truncate">
                      {prog.discovered ? entry.name : 'Uncharted Fauna'}
                    </span>
                    <span className="font-mono-tabular text-[11px] text-[#7ca68e] shrink-0">
                      {prog.discovered ? `${prog.kills} slain` : 'Locked'}
                    </span>
                  </div>
                  <div className="text-xs text-[#7ca68e] mt-0.5 truncate">
                    {prog.discovered ? entry.classification : 'Encounter in the wilds'}
                  </div>
                </button>
              );
            })}
          </div>

          {/* Right Entry Detail */}
          <div className="rounded-lg bg-[#0f1f18] border border-[#223e30] p-5 flex flex-col justify-between gap-4">
            {selectedProg.discovered ? (
              <>
                <div className="flex items-start gap-4">
                  <FaunaPortrait kind={selectedEntry.kind} discovered={true} />
                  <div className="min-w-0">
                    <h3 className="font-display text-xl font-bold text-[#f0fdf4]">
                      {selectedEntry.name}
                    </h3>
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-[#9ec2ad] mt-1">
                      <span>{selectedEntry.classification}</span>
                      <span aria-hidden="true">·</span>
                      <span>Threat: {selectedEntry.threatTier}</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono-tabular text-[#67e8f9]">
                        {selectedProg.kills} Slain
                      </span>
                    </div>
                    <div className="text-xs text-[#7ca68e] mt-1.5">
                      Habitat: {selectedEntry.habitat}
                    </div>
                  </div>
                </div>

                <div className="space-y-3.5 text-sm leading-relaxed">
                  <div>
                    <div className="text-xs font-semibold uppercase tracking-wider text-[#8bb59b] mb-1">
                      Field Lore
                    </div>
                    <p className="text-[#d2e7da]">{selectedEntry.lore}</p>
                  </div>

                  <div className="rounded-lg bg-[#132920] border border-[#2a4f3d] p-3.5">
                    <div className="text-xs font-semibold uppercase tracking-wider text-[#bef264] mb-1">
                      Tactical Weakness
                    </div>
                    <p className="text-[#eef5f0] font-medium mb-2">{selectedEntry.weakness}</p>
                    <p className="text-xs text-[#a8cbb6]">{selectedEntry.tactics}</p>
                  </div>
                </div>
              </>
            ) : (
              <div className="flex flex-col items-center justify-center text-center py-8 px-4 gap-4">
                <FaunaPortrait kind={selectedEntry.kind} discovered={false} />
                <div>
                  <h3 className="font-display text-lg font-bold text-[#c6dfd0]">
                    Uncharted Jungle Fauna
                  </h3>
                  <p className="text-sm text-[#82a891] max-w-sm mt-1">
                    Explore further from the clearing and survive rising threat levels to encounter
                    this species and record its weaknesses.
                  </p>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
