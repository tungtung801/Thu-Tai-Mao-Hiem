import { Lock } from './Icons'

/**
 * Question board: N gold tiles (N = number of imported questions).
 * Only the current player, and only during `selecting_tile`, gets clickable
 * tiles — everything else renders as a spectator view.
 */
export function TileGrid({
  total,
  tileIds,
  opened,
  activeTile,
  canPick,
  onPick,
  loading,
  columns = 6,
}: {
  total: number
  tileIds?: number[]
  opened: number[]
  activeTile: number | null
  canPick: boolean
  onPick: (tile: number) => void
  loading?: boolean
  columns?: number
}) {
  const openSet = new Set(opened)
  const tiles = tileIds ?? Array.from({ length: total }, (_, i) => i + 1)
  return (
    <div
      className="grid gap-1.5 sm:gap-2"
      style={{ gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))` }}
    >
      {tiles.map((tile) => {
        const isOpen = openSet.has(tile)
        const isActive = activeTile === tile
        const live = canPick && !isOpen && !loading
        return (
          <button
            key={tile}
            type="button"
            disabled={!live}
            onClick={() => onPick(tile)}
            className={`tile ${isOpen ? 'tile-open' : ''} ${live ? 'tile-live' : ''} ${isActive ? 'tile-current' : ''
              } ${!live && !isOpen ? 'opacity-80' : ''}`}
            aria-label={`Ô số ${tile}${isOpen ? ' đã mở' : ''}`}
          >
            {isOpen ? (
              isActive ? (
                <span className="text-[13px] font-extrabold uppercase tracking-wide">Đang mở</span>
              ) : (
                <span className="grid place-items-center opacity-80">
                  <Lock size={16} />
                </span>
              )
            ) : (
              tile
            )}
          </button>
        )
      })}
    </div>
  )
}

/** Compact progress row: "Đã mở 7/12 ô". */
export function BoardProgress({ opened, total }: { opened: number[]; total: number }) {
  const pct = total > 0 ? Math.round((opened.length / total) * 100) : 0
  return (
    <div className="flex items-center gap-2">
      <div className="h-2.5 flex-1 overflow-hidden rounded-full border border-gold-300/50 bg-night-800">
        <div
          className="h-full rounded-full bg-gradient-to-r from-gold-300 to-gold-500 transition-all duration-500"
          style={{ width: `${pct}%` }}
        />
      </div>
      <span className="font-display text-[12px] font-bold text-gold-100">
        {opened.length}/{total} ô
      </span>
    </div>
  )
}
