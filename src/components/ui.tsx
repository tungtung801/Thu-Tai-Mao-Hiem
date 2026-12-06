import { useEffect, type ReactNode } from 'react'
import * as I from './Icons'
import { mascots } from '../assets/mascots'

/* ================================================================== *
 * Brand bits
 * ================================================================== */

export function CatAvatar({
  size = 40,
  className = '',
  framed = false,
}: {
  size?: number
  className?: string
  /** `framed` keeps a soft circular badge — only used inline in body copy */
  framed?: boolean
}) {
  return (
    <img
      src={mascots.logo}
      alt="Thử Tài Mạo Hiểm"
      width={size}
      height={size}
      loading="eager"
      className={`shrink-0 select-none object-contain ${framed ? 'rounded-full border-[3px] border-gold-300 bg-cream-100 p-[2px]' : ''} ${className}`}
      style={{ width: size, height: 'auto' }}
      draggable={false}
    />
  )
}

/** Top bar from the mockups: logo left, slot for center content, icons right. */
export function TopBar({
  center,
  right,
  brand: _brand = 'full',
}: {
  center?: ReactNode
  right?: ReactNode
  /** "full" or "compact" = logo + name */
  brand?: 'full' | 'compact'
}) {
  return (
    <header className="relative z-30 flex items-center gap-2 px-2 py-2 sm:gap-3 sm:px-5 sm:py-2.5">
      <div className="flex min-w-0 shrink-0 items-center gap-2">
        <CatAvatar size={44} className="animate-floaty-slow drop-shadow-[0_5px_10px_rgba(0,0,0,0.45)]" />
        <div className="truncate font-display text-[15px] font-extrabold leading-tight text-white sm:text-[19px]">
          Thử Tài Mạo Hiểm

        </div>
      </div>
      <div className="flex min-w-0 flex-1 items-center justify-center gap-2">{center}</div>
      <div className="flex shrink-0 items-center gap-2">{right}</div>
    </header>
  )
}

export function IconButton({
  children,
  label,
  onClick,
  className = '',
}: {
  children: ReactNode
  label: string
  onClick?: () => void
  className?: string
}) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onClick={onClick}
      className={`grid h-9 w-9 place-items-center rounded-xl border-2 border-white/25 bg-white/10 text-white/85 transition hover:-translate-y-0.5 hover:bg-white/20 sm:h-10 sm:w-10 ${className}`}
    >
      {children}
    </button>
  )
}

/** Full-screen starfield wrapper. Every page uses it so the style matches. */
export function Screen({ children, className = '' }: { children: ReactNode; className?: string }) {
  return (
    <div className={`game-bg twinkle-layer relative min-h-screen w-full overflow-x-hidden ${className}`}>
      <div className="relative z-10 flex min-h-screen w-full flex-col">{children}</div>
    </div>
  )
}

/* ================================================================== *
 * Panels
 * ================================================================== */

export function GoldPanel({
  title,
  icon,
  right,
  children,
  className = '',
  bodyClassName = '',
  dense = false,
}: {
  title?: ReactNode
  icon?: ReactNode
  right?: ReactNode
  children: ReactNode
  className?: string
  bodyClassName?: string
  dense?: boolean
}) {
  return (
    <section className={`panel-cream ${className}`}>
      {title ? (
        <div className="panel-header">
          <h2 className="panel-title text-[19px] sm:text-[24px]">{title}</h2>
          {icon ? <span className="text-[20px] text-[#8a5a00]">{icon}</span> : null}
          {right ? <div className="absolute right-2 top-1/2 -translate-y-1/2">{right}</div> : null}
        </div>
      ) : null}
      <div className={`${dense ? 'px-2.5 py-2' : 'px-3 py-3 sm:px-4 sm:py-3.5'} ${bodyClassName}`}>{children}</div>
    </section>
  )
}

export function DarkPanel({
  title,
  icon,
  right,
  children,
  className = '',
  bodyClassName = '',
}: {
  title?: ReactNode
  icon?: ReactNode
  right?: ReactNode
  children: ReactNode
  className?: string
  bodyClassName?: string
}) {
  return (
    <section className={`panel-dark ${className}`}>
      {title ? (
        <div className="flex items-center gap-2 border-b-2 border-gold-300/40 px-3 py-2">
          {icon ? <span className="text-gold-300">{icon}</span> : null}
          <h2 className="panel-title text-[16px] leading-none">{title}</h2>
          {right ? <div className="ml-auto">{right}</div> : null}
        </div>
      ) : null}
      <div className={`px-3 py-2.5 ${bodyClassName}`}>{children}</div>
    </section>
  )
}

/* ================================================================== *
 * Buttons
 * ================================================================== */

export type BtnVariant =
  | 'orange'
  | 'green'
  | 'red'
  | 'pink'
  | 'blue'
  | 'purple'
  | 'indigo'
  | 'gold'
  | 'cream'

const VARIANT: Record<BtnVariant, string> = {
  orange: 'btn-orange',
  green: 'btn-green',
  red: 'btn-red',
  pink: 'btn-pink',
  blue: 'btn-blue',
  purple: 'btn-purple',
  indigo: 'btn-indigo',
  gold: 'btn-gold',
  cream: 'btn-cream',
}

export function Button({
  children,
  variant = 'orange',
  size = 'md',
  icon,
  iconRight,
  className = '',
  loading = false,
  ...rest
}: React.ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: BtnVariant
  size?: 'sm' | 'md' | 'lg'
  icon?: ReactNode
  iconRight?: ReactNode
  loading?: boolean
}) {
  return (
    <button
      type="button"
      className={`btn ${VARIANT[variant]} ${
        size === 'lg' ? 'btn-lg' : size === 'sm' ? 'btn-sm' : 'btn-md'
      } ${className}`}
      disabled={rest.disabled || loading}
      {...rest}
    >
      {loading ? <span className="h-4 w-4 animate-spin rounded-full border-2 border-white/40 border-t-white" /> : icon}
      <span className="whitespace-pre-line leading-tight">{children}</span>
      {iconRight}
    </button>
  )
}

/* ================================================================== *
 * Feedback
 * ================================================================== */

export function Modal({
  open,
  onClose,
  children,
  className = '',
  dismissable = true,
}: {
  open: boolean
  onClose?: () => void
  children: ReactNode
  className?: string
  dismissable?: boolean
}) {
  if (!open) return null
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5">
      <div
        className="absolute inset-0 animate-fade bg-night-900/85"
        onClick={() => dismissable && onClose?.()}
        aria-hidden="true"
      />
      <div className={`relative z-10 w-full animate-pop ${className}`}>{children}</div>
    </div>
  )
}

function stripToastIcons(input: string): string {
  return input
    .replace(/[\p{Extended_Pictographic}\uFE0F\u200D]/gu, '')
    .replace(/[✓✔✕✖➜➡⬅⬆⬇]/g, '')
    .replace(/\s{2,}/g, ' ')
    .trim()
}

export function Toast({
  text,
  tone = 'gold',
  onClose,
  action,
  duration = 3950,
}: {
  text: string | null
  tone?: 'good' | 'bad' | 'info' | 'gold'
  onClose?: () => void
  action?: ReactNode
  duration?: number
}) {
  useEffect(() => {
    if (!text || !onClose) return
    const timer = window.setTimeout(onClose, duration)
    return () => window.clearTimeout(timer)
  }, [text, tone, onClose, duration])

  if (!text) return null
  const cleanText = stripToastIcons(text)
  if (!cleanText) return null
  const tones: Record<string, string> = {
    good: 'border-emerald-200 bg-gradient-to-b from-emerald-400 to-emerald-600',
    bad: 'border-rose-200 bg-gradient-to-b from-rose-400 to-rose-600',
    gold: 'border-gold-100 bg-gradient-to-b from-gold-300 to-gold-500 text-[#4a2c07]',
    info: 'border-grape-300 bg-gradient-to-b from-grape-500 to-[#4c1d95]',
  }
  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-[86px] z-[70] flex justify-center px-3">
      <div
        className={`pointer-events-auto flex max-w-xl animate-pop items-center gap-2.5 rounded-2xl border-[3px] px-4 py-2.5 font-display text-[15px] font-extrabold shadow-panel ${tones[tone]}`}
      >
        <span className="flex-1">{cleanText}</span>
        {action}
        {onClose ? (
          <button
            type="button"
            onClick={onClose}
            className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-black/20"
            aria-label="Đóng"
          >
            <I.Close size={14} />
          </button>
        ) : null}
      </div>
    </div>
  )
}

export function Banner({
  text,
  tone,
  className = '',
}: {
  text: ReactNode
  tone: 'good' | 'bad' | 'info' | 'gold' | 'warn'
  className?: string
}) {
  const tones: Record<string, string> = {
    good: 'border-emerald-400/80 bg-emerald-500/15 text-emerald-100',
    bad: 'border-rose-400/80 bg-rose-500/20 text-rose-50',
    info: 'border-violet-400/80 bg-violet-500/20 text-violet-50',
    gold: 'border-gold-300/80 bg-gold-300/20 text-gold-100',
    warn: 'border-amber-400/80 bg-amber-500/20 text-amber-50',
  }
  return (
    <div className={`rounded-2xl border-2 px-3 py-2 font-display text-[14px] font-bold leading-snug ${tones[tone]} ${className}`}>
      {text}
    </div>
  )
}

export function BuffChip({ buff, count }: { buff: 'shield' | 'double' | 'extraTurn'; count: number }) {
  if (count <= 0) return null
  const meta = {
    shield: { icon: '🛡️', label: 'Khiên', cls: 'pill-sky' },
    double: { icon: '⭐', label: 'x2', cls: 'pill-gold' },
    extraTurn: { icon: '🔁', label: 'Thêm lượt', cls: 'pill-green' },
  }[buff]
  return (
    <span className={`pill ${meta.cls} whitespace-nowrap`} title={`${meta.label}: ${count}`}>
      <span>{meta.icon}</span>
      {meta.label}
      {count > 1 ? <span className="opacity-80">×{count}</span> : null}
    </span>
  )
}

export function StatChip({ icon, children, className = '' }: { icon: ReactNode; children: ReactNode; className?: string }) {
  return (
    <span className={`stat-pill text-[14px] sm:text-[16px] ${className}`}>
      <span className="text-gold-300">{icon}</span>
      {children}
    </span>
  )
}

export function Spinner({ label }: { label?: string }) {
  return (
    <div className="flex min-h-[60vh] flex-col items-center justify-center gap-4">
      <div className="grid h-16 w-16 animate-spinSlow place-items-center">
        <svg viewBox="0 0 64 64" className="h-16 w-16" fill="none">
          <circle cx="32" cy="32" r="26" stroke="#ffe89b" strokeWidth="5" strokeDasharray="26 14" strokeLinecap="round" />
        </svg>
      </div>
      <p className="font-display text-[18px] font-bold text-gold-200">{label ?? 'Đang tải phòng…'}</p>
    </div>
  )
}
