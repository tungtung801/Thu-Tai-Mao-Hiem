import { BuffChip } from './ui'
import { countBuff, type Player } from '../lib/game-types'
import { Paw } from './Icons'

/**
 * Ornate golden-framed team scoreboard card matching mockup 2 (image_c14a47.jpg).
 */
export function TeamCard({
  player,
  active,
  me,
  compact = false,
}: {
  player: Player
  active: boolean
  me?: boolean
  compact?: boolean
}) {
  const offline = player.is_online === false
  return (
    <div
      className={`relative flex flex-col items-center justify-center rounded-[16px] border-[2.5px] px-2 py-2 text-center transition-all ${
        compact ? 'min-h-[62px]' : 'min-h-[82px]'
      } ${
        active
          ? 'scale-[1.03] border-[#fff0a6] shadow-[0_0_24px_rgba(255,214,88,0.65),inset_0_0_16px_rgba(255,220,115,0.22)]'
          : 'border-[#ecc568]/90 shadow-[0_6px_16px_rgba(5,2,20,0.55),0_0_10px_rgba(240,198,94,0.2)]'
      } ${offline ? 'opacity-60' : ''}`}
      style={{
        background: active
          ? 'linear-gradient(180deg, #3c2282 0%, #241358 100%)'
          : 'linear-gradient(180deg, #25175c 0%, #170e3f 100%)',
      }}
    >
      {/* Corner golden sparkles */}
      <span className="pointer-events-none absolute left-1.5 top-1 text-[9px] text-[#ffe891]/80">✦</span>
      <span className="pointer-events-none absolute right-1.5 top-1 text-[9px] text-[#ffe891]/80">✦</span>

      {active ? (
        <span className="absolute -top-2.5 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-full border-2 border-white bg-gradient-to-b from-[#ffe885] to-[#e59d19] px-2.5 py-[1px] font-display text-[10px] font-extrabold uppercase tracking-wide text-[#5a2f00] shadow">
          Lượt
        </span>
      ) : null}

      {me ? (
        <span className="absolute -right-1.5 -top-1.5 grid h-5 w-5 place-items-center rounded-full border-2 border-white bg-gradient-to-b from-emerald-400 to-emerald-600 shadow">
          <Paw size={11} className="text-white" />
        </span>
      ) : null}

      <span
        className="max-w-full truncate font-display text-[15px] font-extrabold uppercase leading-tight tracking-wide text-[#ffea75] sm:text-[18px]"
        title={player.name}
      >
        {player.name}
      </span>
      <span className="font-display text-[22px] font-extrabold leading-none text-white drop-shadow-[0_2px_4px_rgba(0,0,0,0.65)] sm:text-[26px]">
        {player.score}đ
      </span>

      <div className="mt-1 flex min-h-[14px] flex-wrap items-center justify-center gap-1">
        {(['shield', 'double', 'extraTurn'] as const).map((b) => (
          <BuffChip key={b} buff={b} count={countBuff(player.buffs, b)} />
        ))}
        {offline ? <span className="pill pill-red !px-1.5 !py-0 !text-[10px]">offline</span> : null}
      </div>
    </div>
  )
}

/**
 * Bottom status bar matching mockup 2 (image_c14a47.jpg):
 * Left: Golden paw + "TEAM X đang chơi" + subtitle
 * Right: "Lịch sử điểm:" with colored horizontal score pills
 */
export function TurnBanner({
  name,
  hint,
  tone = 'gold',
  historyPills = [],
}: {
  name: string
  hint: string
  tone?: 'gold' | 'muted'
  historyPills?: Array<{ id: string; text: string; tone: 'good' | 'bad' | 'info' | 'gold' }>
}) {
  return (
    <div
      className={`flex flex-col justify-between gap-2.5 rounded-[18px] border-2 px-4 py-2.5 sm:flex-row sm:items-center ${
        tone === 'gold'
          ? 'border-[#f3cb6c] shadow-[0_0_22px_rgba(255,214,96,0.28),0_10px_24px_rgba(5,2,20,0.55)]'
          : 'border-[#ecc568]/70 shadow-[0_8px_20px_rgba(5,2,20,0.45)]'
      }`}
      style={{
        background: 'linear-gradient(180deg, rgba(44,24,96,0.94) 0%, rgba(26,14,62,0.97) 100%)',
      }}
    >
      <div className="flex min-w-0 items-center gap-3">
        <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-[#ffd859]/15 text-[#ffdf6b] drop-shadow-[0_0_8px_rgba(255,216,89,0.5)]">
          <Paw size={24} />
        </span>
        <div className="min-w-0">
          <div className="truncate font-display text-[20px] font-extrabold leading-tight text-[#ffe878] sm:text-[23px]">
            {name}
          </div>
          <div className="truncate text-[12.5px] font-bold text-[#e5dcff]/85 sm:text-[13.5px]">• {hint}</div>
        </div>
      </div>

      {/* Right score history pills matching mockup 2 */}
      <div className="flex flex-col items-start gap-1 sm:items-end">
        <div className="flex items-center gap-1.5 text-[12.5px] font-extrabold text-[#f2e8ff]">
          <span>🕒</span>
          <span>Lịch sử điểm:</span>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          {historyPills.length > 0 ? (
            historyPills.slice(0, 3).map((item) => (
              <span
                key={item.id}
                className={`max-w-[175px] truncate rounded-full border px-3 py-0.5 text-[12px] font-extrabold text-white shadow-sm ${
                  item.tone === 'bad'
                    ? 'border-[#ff9bb0] bg-gradient-to-b from-[#e95575] to-[#b52445]'
                    : item.tone === 'gold'
                      ? 'border-[#ffe594] bg-gradient-to-b from-[#e8a835] to-[#b87412]'
                      : 'border-[#8df5a6] bg-gradient-to-b from-[#3ec966] to-[#218f40]'
                }`}
              >
                {item.text}
              </span>
            ))
          ) : (
            <span className="rounded-full border border-[#d6b27c]/60 bg-[#6e523c]/75 px-3 py-0.5 text-[12px] font-extrabold text-[#fff2d6]">
              — Đang chờ...
            </span>
          )}
        </div>
      </div>
    </div>
  )
}
