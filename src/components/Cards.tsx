import type { CardKind } from '../lib/cards'
import { CARD_META } from '../lib/cards'
import type { DrawnCard } from '../lib/game-types'

/* ------------------------------------------------------------------ *
 * Card artwork — styled to match mockup 2 (image_c14a47.jpg) & mockup 3
 * ------------------------------------------------------------------ */

const TONE: Record<string, { face: string; border: string; label: string; glyph: string }> = {
  gold: { face: 'linear-gradient(180deg,#fff6d8,#ffe08a 45%,#f0b71f)', border: '#c8860d', label: '#7a4a00', glyph: '#e8a713' },
  pink: { face: 'linear-gradient(180deg,#ffe1f1,#ffa9d6 48%,#f0568c)', border: '#c1245f', label: '#7a0f38', glyph: '#f0568c' },
  green: { face: 'linear-gradient(180deg,#dcfce7,#86efac 45%,#22c55e)', border: '#15803d', label: '#08461f', glyph: '#22c55e' },
  purple: { face: 'linear-gradient(180deg,#ede4ff,#c4b5fd 45%,#8b5cf6)', border: '#5b21b6', label: '#2e1065', glyph: '#7c3aed' },
  blue: { face: 'linear-gradient(180deg,#e0efff,#93c5fd 45%,#3b82f6)', border: '#1d4ed8', label: '#10265c', glyph: '#3b82f6' },
  red: { face: 'linear-gradient(180deg,#ffe4e6,#fb7185 45%,#e11d48)', border: '#9f1239', label: '#5c0a20', glyph: '#e11d48' },
  redDark: { face: 'linear-gradient(180deg,#ffd9b0,#ff8a3d 42%,#c81e1e)', border: '#7f1010', label: '#4a0606', glyph: '#c81e1e' },
}

function StackBack({ className = '' }: { className?: string }) {
  return (
    <div className={`relative ${className}`}>
      <div className="absolute inset-0 translate-y-2.5 rounded-xl border-2 border-[#e8bc54]/80 bg-gradient-to-b from-[#492a8d] to-[#261257]" />
      <div className="absolute inset-0 translate-y-1.5 rounded-xl border-2 border-[#f3cb6c]/90 bg-gradient-to-b from-[#5531a6] to-[#2d1666]" />
      <div
        className="relative flex h-full w-full items-center justify-center rounded-xl border-[2.5px] border-[#ffea96] shadow-[0_6px_16px_rgba(0,0,0,0.55)]"
        style={{ background: 'linear-gradient(145deg, #4b388c 0%, #2b1d61 100%)' }}
      >
        <span
          className="font-display text-[32px] font-extrabold leading-none text-[#ffea75]"
          style={{ textShadow: '0 2px 6px rgba(0,0,0,0.6)' }}
        >
          ?
        </span>
      </div>
    </div>
  )
}

/** Tilted golden-edged card deck stack from mockup 2 (image_c14a47.jpg). */
export function DeckStack({ className = '', remaining }: { className?: string; remaining?: number }) {
  return (
    <div className="flex flex-col items-center gap-2">
      <div className="relative py-2">
        <StackBack className={`h-[64px] w-[86px] -rotate-[12deg] skew-x-[10deg] ${className}`} />
      </div>
      {typeof remaining === 'number' ? (
        <span className="rounded-full border border-[#c99df2]/45 bg-[#2a175e]/90 px-3 py-0.5 text-[11.5px] font-extrabold text-[#fff2cc]">
          Bộ bài: {remaining} thẻ còn lại
        </span>
      ) : null}
    </div>
  )
}

/** One card face, sized by its parent. */
export function CardFace({ card, size = 'md' }: { card: DrawnCard; size?: 'sm' | 'md' | 'lg' }) {
  const tone = TONE[card.tone] ?? TONE.gold
  const meta = CARD_META[card.kind as CardKind]
  const isPoint = card.kind === 'points'

  return (
    <div
      className="card-face"
      style={{
        background: tone.face,
        borderColor: tone.border,
        boxShadow: '0 8px 16px -8px rgba(0,0,0,.8), inset 0 2px 0 rgba(255,255,255,.6)',
      }}
    >
      <span
        className="pointer-events-none absolute inset-0 rounded-2xl opacity-70"
        style={{ background: 'linear-gradient(135deg, rgba(255,255,255,.55) 0%, transparent 42%)' }}
      />
      <div className="relative flex w-full flex-1 flex-col items-center justify-center">
        {isPoint ? (
          <div className="relative grid place-items-center">
            <span
              className="font-display text-[56px] font-extrabold leading-none tracking-tighter"
              style={{ color: tone.label, WebkitTextStroke: '4px #fff6d8', paintOrder: 'stroke fill' }}
            >
              {card.value ?? meta?.short ?? '?'}
            </span>
          </div>
        ) : (
          <span className={size === 'sm' ? 'text-[26px]' : 'text-[38px]'}>
            {card.kind === 'trapZero' ? '💥' : card.kind === 'trapHalf' ? '💣' : card.emoji}
          </span>
        )}
        <span
          className="mt-1 px-1 font-display text-[10.5px] font-extrabold uppercase leading-tight"
          style={{ color: tone.label }}
        >
          {isPoint ? 'Điểm 1-9' : meta?.short}
        </span>
      </div>
    </div>
  )
}

/** Mini legend card matching the 2x2 grid in mockup 2 (image_c14a47.jpg). */
export function LegendCard({ kind, caption }: { kind: CardKind; caption: string }) {
  const badgeStyle =
    kind === 'points'
      ? 'border-[#ffdf7a] bg-gradient-to-b from-[#d68c24] to-[#a8620c] text-[#fff6cc]'
      : kind === 'double'
        ? 'border-[#8df0a8] bg-gradient-to-b from-[#34ad54] to-[#1d7d38] text-white'
        : kind === 'shield'
          ? 'border-[#bae6fd] bg-gradient-to-b from-[#0284c7] to-[#0c4a6e] text-[#e0f2fe]'
          : kind === 'halve'
            ? 'border-[#f5d0fe] bg-gradient-to-b from-[#c026d3] to-[#701a75] text-[#fae8ff]'
            : kind === 'trapHalf'
              ? 'border-[#f5a97f] bg-gradient-to-b from-[#b05b32] to-[#7c3518] text-[#ffebd6]'
          : 'border-[#ff968a] bg-gradient-to-b from-[#a83128] to-[#6e1612] text-[#ffeceb]'

  return (
    <div className="flex flex-col items-center">
      <div
        className="relative flex h-[74px] w-[62px] flex-col items-center justify-center overflow-hidden rounded-[10px] border-2 border-[#f2cb6d] shadow-[0_6px_12px_rgba(0,0,0,0.45)]"
        style={{
          background:
            kind === 'trapZero'
              ? 'radial-gradient(circle at 50% 62%, #ff9933 0%, #c72c1c 48%, #28164d 85%)'
              : 'linear-gradient(180deg, #35297a 0%, #201654 100%)',
        }}
      >
        {kind === 'points' ? (
          <>
            <span className="absolute left-1.5 top-1 text-[9px] font-extrabold text-[#ffe891]">1</span>
            <span className="absolute right-1.5 top-1 text-[9px] font-extrabold text-[#ffe891]">3</span>
            <span className="font-display text-[32px] font-extrabold leading-none text-[#ffea66] drop-shadow-[0_2px_4px_rgba(0,0,0,0.6)]">
              5
            </span>
            <span className="absolute bottom-1 left-1.5 text-[9px] font-extrabold text-[#ffe891]">9</span>
            <span className="absolute bottom-1 right-1.5 text-[9px] font-extrabold text-[#ffe891]">9</span>
          </>
        ) : kind === 'double' ? (
          <span className="text-[32px] drop-shadow-[0_0_10px_rgba(255,224,80,0.85)]">⭐</span>
        ) : kind === 'trapHalf' ? (
          <>
            <span className="absolute left-1.5 top-1 text-[9px] font-extrabold text-[#ffcf70]">2</span>
            <span className="absolute right-1.5 top-1 text-[9px] font-extrabold text-[#ffcf70]">4</span>
            <span className="font-display text-[28px] font-extrabold leading-none text-[#ffd95a]">-1..5</span>
          </>
        ) : (
          <span className="text-[30px] drop-shadow-[0_0_10px_rgba(255,120,40,0.9)]">💣</span>
        )}
      </div>

      <span
        className={`-mt-2 z-10 whitespace-nowrap rounded-full border px-2 py-[1px] text-[9.5px] font-extrabold shadow ${badgeStyle}`}
      >
        {caption}
      </span>
    </div>
  )
}

/** Card back shown while the next card is still hidden. */
export function FaceDownCard({ label = 'Úp thẻ' }: { label?: string }) {
  return (
    <div className="flex flex-col items-center gap-1">
      <StackBack className="h-[104px] w-[80px]" />
      <span className="font-display text-[11px] font-bold text-white/60">{label}</span>
    </div>
  )
}
