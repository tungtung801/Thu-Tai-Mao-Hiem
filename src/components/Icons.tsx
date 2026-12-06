import type { SVGProps } from 'react'

type IconProps = SVGProps<SVGSVGElement> & { size?: number }

const base = (size: number) => ({
  width: size,
  height: size,
  viewBox: '0 0 24 24',
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 2.2,
  strokeLinecap: 'round' as const,
  strokeLinejoin: 'round' as const,
})

export const ArrowRight = ({ size = 22, ...p }: IconProps) => (
  <svg {...base(size)} {...p}>
    <circle cx="12" cy="12" r="9" strokeWidth="1.9" />
    <path d="M8 12h8M13 9l3 3-3 3" />
  </svg>
)

export const ArrowLeft = ({ size = 22, ...p }: IconProps) => (
  <svg {...base(size)} {...p}>
    <path d="M19 12H5M10 7l-5 5 5 5" strokeWidth="2.6" />
  </svg>
)

export const Close = ({ size = 20, ...p }: IconProps) => (
  <svg {...base(size)} {...p}>
    <path d="M6 6l12 12M18 6 6 18" strokeWidth="3" />
  </svg>
)

export const Check = ({ size = 20, ...p }: IconProps) => (
  <svg {...base(size)} {...p}>
    <path d="M4 12.5 9.5 18 20 6.5" strokeWidth="3.2" />
  </svg>
)

export const Home = ({ size = 22, ...p }: IconProps) => (
  <svg {...base(size)} {...p}>
    <path d="M3.5 10.5 12 3.5l8.5 7" />
    <path d="M5.5 9.5V20h13V9.5" />
    <path d="M10 20v-5h4v5" />
  </svg>
)

export const Bell = ({ size = 22, ...p }: IconProps) => (
  <svg {...base(size)} {...p}>
    <path d="M6 9a6 6 0 1 1 12 0c0 4 1.5 5.5 1.5 5.5h-15S6 13 6 9Z" />
    <path d="M10 18.5a2 2 0 0 0 4 0" />
  </svg>
)

export const Trophy = ({ size = 20, ...p }: IconProps) => (
  <svg {...base(size)} {...p}>
    <path d="M8 4h8v5a4 4 0 0 1-8 0V4Z" />
    <path d="M8 5H5v2a3 3 0 0 0 3 3M16 5h3v2a3 3 0 0 1-3 3" />
    <path d="M12 13v4M8.5 20h7l-.7-2.5h-5.6L8.5 20Z" />
  </svg>
)

export const Shield = ({ size = 20, ...p }: IconProps) => (
  <svg viewBox="0 0 24 24" width={size} height={size} fill="currentColor" {...p}>
    <path d="M12 2 4 5.5v6c0 5 3.4 8.8 8 10.5 4.6-1.7 8-5.5 8-10.5v-6L12 2Z" />
    <path d="M12 7.5v9" stroke="rgba(0,0,0,0.28)" strokeWidth="1.4" strokeLinecap="round" />
  </svg>
)

export const Dice = ({ size = 20, ...p }: IconProps) => (
  <svg viewBox="0 0 24 24" width={size} height={size} fill="none" stroke="currentColor" strokeWidth="2" {...p}>
    <rect x="3" y="3" width="18" height="18" rx="4" />
    <circle cx="8.5" cy="8.5" r="1.4" fill="currentColor" stroke="none" />
    <circle cx="15.5" cy="8.5" r="1.4" fill="currentColor" stroke="none" />
    <circle cx="12" cy="12" r="1.4" fill="currentColor" stroke="none" />
    <circle cx="8.5" cy="15.5" r="1.4" fill="currentColor" stroke="none" />
    <circle cx="15.5" cy="15.5" r="1.4" fill="currentColor" stroke="none" />
  </svg>
)

export const Bolt = ({ size = 20, ...p }: IconProps) => (
  <svg viewBox="0 0 24 24" width={size} height={size} fill="currentColor" {...p}>
    <path d="M13.5 2 4 14h6l-1.5 8L20 10h-6.5l1.5-8Z" />
  </svg>
)

export const Copy = ({ size = 18, ...p }: IconProps) => (
  <svg {...base(size)} {...p}>
    <rect x="9" y="9" width="11" height="11" rx="2.5" />
    <path d="M15 6.5V5a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h1.5" />
  </svg>
)

export const Users = ({ size = 18, ...p }: IconProps) => (
  <svg {...base(size)} {...p}>
    <circle cx="9" cy="8" r="3.4" />
    <path d="M2.5 20a6.5 6.5 0 0 1 13 0" />
    <path d="M16.5 5.2a3.4 3.4 0 0 1 0 6.6M17.5 14.2A5.5 5.5 0 0 1 22 19.5" />
  </svg>
)

export const Clock = ({ size = 20, ...p }: IconProps) => (
  <svg {...base(size)} {...p}>
    <circle cx="12" cy="12" r="9" />
    <path d="M12 7.5V12l3.2 2" />
  </svg>
)

export const Download = ({ size = 18, ...p }: IconProps) => (
  <svg {...base(size)} {...p}>
    <path d="M12 3.5v11M7.5 10l4.5 4.5L16.5 10" />
    <path d="M4 17.5v1A2.5 2.5 0 0 0 6.5 21h11a2.5 2.5 0 0 0 2.5-2.5v-1" />
  </svg>
)

export const Upload = ({ size = 18, ...p }: IconProps) => (
  <svg {...base(size)} {...p}>
    <path d="M12 15.5v-11M7.5 9 12 4.5 16.5 9" />
    <path d="M4 17.5v1A2.5 2.5 0 0 0 6.5 21h11a2.5 2.5 0 0 0 2.5-2.5v-1" />
  </svg>
)

export const Play = ({ size = 20, ...p }: IconProps) => (
  <svg viewBox="0 0 24 24" width={size} height={size} fill="currentColor" {...p}>
    <path d="M8 5.5 19 12 8 18.5v-13Z" />
  </svg>
)

export const Pause = ({ size = 20, ...p }: IconProps) => (
  <svg viewBox="0 0 24 24" width={size} height={size} fill="currentColor" {...p}>
    <rect x="7" y="5" width="3.6" height="14" rx="1.4" />
    <rect x="13.4" y="5" width="3.6" height="14" rx="1.4" />
  </svg>
)

export const Eye = ({ size = 20, ...p }: IconProps) => (
  <svg {...base(size)} {...p}>
    <path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12Z" />
    <circle cx="12" cy="12" r="3" />
  </svg>
)

export const Paw = ({ size = 20, ...p }: IconProps) => (
  <svg viewBox="0 0 24 24" width={size} height={size} fill="currentColor" {...p}>
    <ellipse cx="7" cy="8" rx="2.3" ry="3" />
    <ellipse cx="12" cy="6.4" rx="2.3" ry="3.2" />
    <ellipse cx="17" cy="8" rx="2.3" ry="3" />
    <path d="M12 11c3.3 0 6 2.3 6 4.7C18 18.4 15.3 20 12 20s-6-1.6-6-4.3C6 13.3 8.7 11 12 11Z" />
  </svg>
)

export const Star = ({ size = 20, ...p }: IconProps) => (
  <svg viewBox="0 0 24 24" width={size} height={size} fill="currentColor" {...p}>
    <path d="M12 2l2.9 6.6 7.1.6-5.4 4.7 1.7 6.9L12 17.2 5.7 20.8l1.7-6.9L2 9.2l7.1-.6L12 2Z" />
  </svg>
)

export const Cards = ({ size = 20, ...p }: IconProps) => (
  <svg viewBox="0 0 24 24" width={size} height={size} fill="none" stroke="currentColor" strokeWidth="2" {...p}>
    <rect x="3" y="4" width="12" height="16" rx="2.4" transform="rotate(-8 9 12)" />
    <rect x="9" y="3.4" width="12" height="16" rx="2.4" transform="rotate(6 15 11.4)" fill="currentColor" fillOpacity="0.18" />
  </svg>
)

export const Code = ({ size = 22, ...p }: IconProps) => (
  <svg viewBox="0 0 24 24" width={size} height={size} fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" {...p}>
    <path d="M8.5 8 4.6 12l3.9 4M15.5 8l3.9 4-3.9 4M13.4 5.5l-2.8 13" />
  </svg>
)

export const School = ({ size = 22, ...p }: IconProps) => (
  <svg viewBox="0 0 24 24" width={size} height={size} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" {...p}>
    <path d="M3 9.5 12 4l9 5.5" />
    <rect x="5" y="9.5" width="14" height="10.5" rx="1.5" />
    <path d="M9.5 20v-5h5v5" />
    <path d="M12 4V1.8" />
  </svg>
)

export const Coin = ({ size = 18, ...p }: IconProps) => (
  <svg viewBox="0 0 24 24" width={size} height={size} fill="none" {...p}>
    <circle cx="12" cy="12" r="9.2" fill="#f5c02b" stroke="#c8860d" strokeWidth="2" />
    <path d="M12 1v22M8 7h6.2a2.8 2.8 0 0 1 0 5.6H9.8a2.8 2.8 0 0 0 0 5.6H16" stroke="#8a5a00" strokeWidth="1.7" strokeLinecap="round" />
  </svg>
)

export const User = ({ size = 18, ...p }: IconProps) => (
  <svg viewBox="0 0 24 24" width={size} height={size} fill="currentColor" {...p}>
    <circle cx="12" cy="7.6" r="4.1" />
    <path d="M4 20.5a8 8 0 0 1 16 0Z" />
  </svg>
)

export const Trash = ({ size = 18, ...p }: IconProps) => (
  <svg {...base(size)} {...p}>
    <path d="M4 7h16M9.5 7V4.5h5V7M6.5 7l1 13h9l1-13" />
  </svg>
)

export const Refresh = ({ size = 18, ...p }: IconProps) => (
  <svg {...base(size)} {...p}>
    <path d="M20 12a8 8 0 1 1-2.7-6" />
    <path d="M20 4v5h-5" />
  </svg>
)

export const Sparkle = ({ size = 18, ...p }: IconProps) => (
  <svg viewBox="0 0 24 24" width={size} height={size} fill="currentColor" {...p}>
    <path d="M12 1c1.1 6.4 4.5 9.9 11 11-6.5 1.1-9.9 4.6-11 11-1.1-6.4-4.5-9.9-11-11C7.5 10.9 10.9 7.4 12 1Z" />
  </svg>
)

export const Lock = ({ size = 18, ...p }: IconProps) => (
  <svg viewBox="0 0 24 24" width={size} height={size} fill="currentColor" {...p}>
    <path d="M6.5 10V8a5.5 5.5 0 0 1 11 0v2h.5a2 2 0 0 1 2 2v7a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2v-7a2 2 0 0 1 2-2h.5Zm2.6 0h5.8V8a2.9 2.9 0 0 0-5.8 0v2Z" />
  </svg>
)

export const Bomb = ({ size = 18, ...p }: IconProps) => (
  <svg viewBox="0 0 24 24" width={size} height={size} fill="currentColor" {...p}>
    <circle cx="10.5" cy="15" r="7" />
    <path d="M15.5 9.5 18 7l-1.2-2.4 2.6.7.5-2.8L22 4.6" stroke="currentColor" strokeWidth="1.8" fill="none" strokeLinecap="round" />
    <circle cx="8" cy="13" r="1.6" fill="rgba(255,255,255,0.55)" />
  </svg>
)

export const Gift = ({ size = 18, ...p }: IconProps) => (
  <svg viewBox="0 0 24 24" width={size} height={size} fill="currentColor" {...p}>
    <path d="M3 9.5h18V13H3zM4.5 13h15v8h-15zM12 9.5V21" />
    <path d="M12 9.5C9.5 9.5 7 8.8 7 6.6A2.6 2.6 0 0 1 12 5.4a2.6 2.6 0 0 1 5 1.2c0 2.2-2.5 2.9-5 2.9Z" />
  </svg>
)

export const X = ({ size = 20, ...p }: IconProps) => (
  <svg {...base(size)} {...p}>
    <path d="M6 6l12 12M18 6L6 18" />
  </svg>
)

export const Plus = ({ size = 20, ...p }: IconProps) => (
  <svg {...base(size)} {...p}>
    <path d="M12 5v14M5 12h14" />
  </svg>
)
