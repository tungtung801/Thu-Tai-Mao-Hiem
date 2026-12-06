interface CardActionButtonsProps {
  onDraw: () => void
  onBank: () => void
  disabled?: boolean
  hideDraw?: boolean
  drawLabel?: string
  bankLabel?: string
  className?: string
}

/**
 * Exact 2K-mockup-faithful action buttons ("+ RÚT NỮA" & "✓ CHỐT ĐIỂM")
 * implemented in crisp HTML/CSS/SVG for the Chia đôi and Khiên cards.
 */
export function CardActionButtons({
  onDraw,
  onBank,
  disabled = false,
  hideDraw = false,
  drawLabel = 'RÚT NỮA',
  bankLabel = 'CHỐT ĐIỂM',
  className = '',
}: CardActionButtonsProps) {
  return (
    <div className={`card-action-row ${className}`.trim()}>
      {/* Red Glossy 3D Pill: + RÚT NỮA ✦ (hidden when max draws reached) */}
      {!hideDraw ? (
      <button
        type="button"
        disabled={disabled}
        onClick={onDraw}
        aria-label={drawLabel}
        className="card-action-btn card-action-btn--draw"
      >
        <span className="card-action-flare" aria-hidden="true" />
        <span className="card-action-content card-action-content--draw">
          <svg
            className="card-action-plus"
            viewBox="0 0 24 24"
            fill="none"
            aria-hidden="true"
          >
            <rect x="8.8" y="2.2" width="6.4" height="19.6" rx="3.2" fill="#ffebd2" />
            <rect x="2.2" y="8.8" width="19.6" height="6.4" rx="3.2" fill="#ffebd2" />
          </svg>
          <span className="card-action-label card-action-label--draw">{drawLabel}</span>
          <svg
            className="card-action-sparkle"
            viewBox="0 0 28 28"
            fill="none"
            aria-hidden="true"
          >
            <circle cx="9.5" cy="5.5" r="1.4" fill="#ffe9cc" opacity="0.88" />
            <circle cx="21" cy="7" r="1.15" fill="#fff2dc" opacity="0.82" />
            <path
              d="M15.5 3.5 C16.1 12.2 17.8 13.9 26.5 14.5 C17.8 15.1 16.1 16.8 15.5 25.5 C14.9 16.8 13.2 15.1 4.5 14.5 C13.2 13.9 14.9 12.2 15.5 3.5 Z"
              fill="url(#cardBtnSparkleGrad)"
            />
            <defs>
              <radialGradient id="cardBtnSparkleGrad" cx="50%" cy="50%" r="50%">
                <stop offset="0%" stopColor="#ffffff" />
                <stop offset="55%" stopColor="#fff0d8" />
                <stop offset="100%" stopColor="#ffccb0" />
              </radialGradient>
            </defs>
          </svg>
        </span>
      </button>

      ) : null}

      {/* Green Glossy 3D Pill: ✓ CHỐT ĐIỂM */}
      <button
        type="button"
        disabled={disabled}
        onClick={onBank}
        aria-label={bankLabel}
        className="card-action-btn card-action-btn--bank"
      >
        <span className="card-action-content card-action-content--bank">
          <span className="card-action-check-badge" aria-hidden="true">
            <svg className="card-action-check-svg" viewBox="0 0 24 24" fill="none">
              <path
                d="M4.8 12.8 L9.6 17.6 L19.2 7.2"
                stroke="#0d3a17"
                strokeWidth="6.4"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              <path
                d="M4.8 12.8 L9.6 17.6 L19.2 7.2"
                stroke="#f6ffe8"
                strokeWidth="3.8"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          </span>
          <span className="card-action-label card-action-label--bank">{bankLabel}</span>
        </span>
      </button>
    </div>
  )
}
