import { useMemo } from 'react'
import { mascots } from '../assets/mascots'
import type { Player } from '../lib/game-types'

interface LeaderboardCenterPanelProps {
  ranking: Player[]
  roundCurrent: number
  roundTotal: number
  onReplay?: () => void
  onHome: () => void
}

const RANK_BADGE_COLORS: Record<number, string> = {
  4: 'from-[#5c8dff] to-[#2948b8] border-[#c2d8ff]',
  5: 'from-[#a673ff] to-[#682bd7] border-[#e2ccff]',
  6: 'from-[#d96dff] to-[#8f29b8] border-[#f4ccff]',
}

export function LeaderboardCenterPanel({
  ranking,
  roundCurrent,
  roundTotal,
  onReplay,
  onHome,
}: LeaderboardCenterPanelProps) {
  const maxScore = useMemo(() => {
    if (ranking.length === 0) return 1
    return Math.max(1, ...ranking.map((p) => Math.max(0, p.score)))
  }, [ranking])

  return (
    <div className="relative mt-6 w-full max-w-[840px] justify-self-center lg:mt-4">
      {/* 2K Trophy + Ornate Ribbon Header: BẢNG XẾP HẠNG CHUNG CUỘC */}
      <div className="pointer-events-none relative z-20 mx-auto -mb-[30px] flex w-[96%] max-w-[740px] items-center justify-center sm:-mb-[36px]">
        <img
          src={mascots.lbHeaderRibbon}
          alt="BẢNG XẾP HẠNG CHUNG CUỘC"
          draggable={false}
          className="h-auto w-full object-contain drop-shadow-[0_4px_20px_rgba(255,214,102,0.7)]"
        />
      </div>

      {/* Ornate Gold Glowing Panel Frame */}
      <div className="relative rounded-[26px] px-3.5 pb-4 pt-10 sm:px-6 sm:pb-5 sm:pt-12">
        <img
          src={mascots.gamePanelFrame}
          alt=""
          draggable={false}
          className="pointer-events-none absolute inset-0 h-full w-full object-fill"
        />

        <div className="relative z-10 flex flex-col gap-2.5">
          {/* Dynamic Subtitle */}
          <p className="text-center font-display text-[13.5px] font-extrabold tracking-wide text-white [text-shadow:0_2px_4px_rgba(0,0,0,0.85)] sm:text-[17px]">
            {roundTotal > 0
              ? `🎉 Kết thúc ROUND ${roundCurrent}/${roundTotal} - Chúc mừng người chiến thắng! 🎉`
              : '🎉 Kết thúc trận đấu - Chúc mừng người chiến thắng! 🎉'}
          </p>

          {/* Dynamic Ranked Rows */}
          {ranking.length === 0 ? (
            <div className="my-4 rounded-[18px] border border-[#f6d57a]/45 bg-[#1b0f3f]/80 px-4 py-8 text-center">
              <p className="font-display text-[18px] font-extrabold text-[#ffe484]">
                Chưa có đội nào tham gia
              </p>
              <p className="mt-1 text-[13.5px] font-bold text-[#dcd2ff]/80">
                Bảng xếp hạng sẽ tự động cập nhật ngay khi có đội ghi điểm.
              </p>
            </div>
          ) : (
            <div className="flex max-h-[370px] flex-col gap-1.5 overflow-y-auto pr-0.5 sm:gap-2">
              {ranking.map((player, idx) => {
                const rank = idx + 1
                const pct = Math.max(8, Math.min(100, Math.round((Math.max(0, player.score) / maxScore) * 100)))

                if (rank === 1) {
                  return (
                    <div
                      key={player.id}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-[16px] border-2 border-[#fff0a8] bg-gradient-to-r from-[#ffdf6b] via-[#f7b944] to-[#ffd86b] px-2.5 py-1.5 shadow-[0_0_22px_rgba(255,215,90,0.65),inset_0_1px_1px_rgba(255,255,255,0.85)] sm:flex-nowrap sm:px-3.5 sm:py-2"
                    >
                      <div className="flex min-w-0 items-center gap-2 sm:gap-2.5">
                        <img
                          src={mascots.lbRank1}
                          alt="Hạng 1"
                          draggable={false}
                          className="h-8 w-8 shrink-0 object-contain drop-shadow-[0_2px_5px_rgba(0,0,0,0.45)] sm:h-9 sm:w-9"
                        />
                        <img
                          src={mascots.lbCatMini}
                          alt=""
                          draggable={false}
                          className="h-7 w-8 shrink-0 object-contain sm:h-8 sm:w-9"
                        />
                        <span className="truncate font-display text-[16px] font-black tracking-wide text-[#fffbe6] [paint-order:stroke_fill] [-webkit-text-stroke:3px_#5a2e00] [text-shadow:0_2px_4px_rgba(56,24,0,0.85)] sm:text-[21px]">
                          {player.name} - {player.score}đ
                        </span>
                      </div>

                      <img
                        src={mascots.lbChampionPill}
                        alt="NHÀ VÔ ĐỊCH"
                        draggable={false}
                        className="h-8 w-auto shrink-0 object-contain drop-shadow-[0_2px_6px_rgba(120,65,0,0.5)] sm:h-10"
                      />
                    </div>
                  )
                }

                const barGrad =
                  rank === 2
                    ? 'from-[#f4f7ff] via-[#cfd6e6] to-[#9aa4bc]'
                    : rank === 3
                      ? 'from-[#ffd26a] via-[#e9952b] to-[#c46b14]'
                      : 'from-[#e58cff] via-[#a755f7] to-[#7c3aed]'

                return (
                  <div
                    key={player.id}
                    className="flex items-center justify-between gap-2 rounded-[14px] border border-[#f7d577]/80 bg-gradient-to-r from-[#22134e]/95 via-[#2c1963]/95 to-[#1f1047]/95 px-2.5 py-1.5 shadow-[inset_0_1px_0_rgba(255,235,175,0.2)] sm:gap-3 sm:px-3.5"
                  >
                    <div className="flex min-w-0 flex-1 items-center gap-2 sm:gap-2.5">
                      {rank === 2 ? (
                        <img
                          src={mascots.lbRank2}
                          alt="Hạng 2"
                          draggable={false}
                          className="h-7 w-7 shrink-0 object-contain sm:h-8 sm:w-8"
                        />
                      ) : rank === 3 ? (
                        <img
                          src={mascots.lbRank3}
                          alt="Hạng 3"
                          draggable={false}
                          className="h-7 w-7 shrink-0 object-contain sm:h-8 sm:w-8"
                        />
                      ) : (
                        <span
                          className={`grid h-7 w-7 shrink-0 place-items-center rounded-full border-2 bg-gradient-to-b font-display text-[13px] font-black text-white shadow sm:h-8 sm:w-8 sm:text-[15px] ${
                            RANK_BADGE_COLORS[rank] ?? 'from-[#b56dff] to-[#6a26b5] border-[#ebd4ff]'
                          }`}
                        >
                          {rank}
                        </span>
                      )}

                      <img
                        src={mascots.lbCatMini}
                        alt=""
                        draggable={false}
                        className="h-6 w-7 shrink-0 object-contain sm:h-7 sm:w-8"
                      />

                      <span className="truncate font-display text-[14.5px] font-extrabold text-white [text-shadow:0_2px_3px_rgba(0,0,0,0.7)] sm:text-[18px]">
                        {player.name} - {player.score}đ
                      </span>
                    </div>

                    {/* Right side: Wreath medal + Dynamic Score Progress Bar */}
                    <div className="flex shrink-0 items-center gap-2 sm:w-[38%] sm:min-w-[180px]">
                      <div className="flex h-7 w-8 shrink-0 items-center justify-center">
                        {rank <= 4 ? (
                          <img
                            src={mascots.lbWreath2}
                            alt=""
                            draggable={false}
                            className="h-6 w-7 object-contain sm:h-7 sm:w-8"
                          />
                        ) : rank === 5 ? (
                          <img
                            src={mascots.lbWreath3}
                            alt=""
                            draggable={false}
                            className="h-6 w-7 object-contain sm:h-7 sm:w-8"
                          />
                        ) : null}
                      </div>

                      <div className="hidden h-3.5 flex-1 overflow-hidden rounded-full border border-[#d6b7ff]/45 bg-[#12082e]/90 p-[2px] shadow-inner sm:block">
                        <div
                          className={`h-full rounded-full bg-gradient-to-r ${barGrad} shadow-[0_0_8px_rgba(255,255,255,0.4)] transition-all duration-500`}
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>
                  </div>
                )
              })}
            </div>
          )}

          {/* Bottom 2K 3D Action Buttons: Host sees CHƠI LẠI & VỀ TRANG CHỦ; Player sees only VỀ TRANG CHỦ */}
          <div
            className={
              onReplay
                ? 'mt-2 grid grid-cols-2 gap-3 pt-1 sm:gap-5'
                : 'mt-2 flex items-center justify-center pt-1'
            }
          >
            {onReplay ? (
              <button
                type="button"
                onClick={onReplay}
                aria-label="Chơi lại"
                className="group relative flex cursor-pointer items-center justify-center rounded-[18px] border-0 bg-transparent p-0 transition-transform hover:scale-[1.03] active:scale-[0.98]"
              >
                <img
                  src={mascots.lbBtnReplay}
                  alt="CHƠI LẠI"
                  draggable={false}
                  className="h-auto w-full max-w-[330px] object-contain drop-shadow-[0_0_16px_rgba(74,222,128,0.55)] group-hover:drop-shadow-[0_0_24px_rgba(255,217,61,0.85)]"
                />
              </button>
            ) : null}

            <button
              type="button"
              onClick={onHome}
              aria-label="Về trang chủ"
              className="group relative flex cursor-pointer items-center justify-center rounded-[18px] border-0 bg-transparent p-0 transition-transform hover:scale-[1.03] active:scale-[0.98]"
            >
              <img
                src={mascots.lbBtnHome}
                alt="VỀ TRANG CHỦ"
                draggable={false}
                className="h-auto w-full max-w-[330px] object-contain drop-shadow-[0_0_16px_rgba(251,146,60,0.55)] group-hover:drop-shadow-[0_0_24px_rgba(255,217,61,0.85)]"
              />
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}

interface LeaderboardTop3PanelProps {
  ranking: Player[]
}

export function LeaderboardTop3Panel({ ranking }: LeaderboardTop3PanelProps) {
  const top1 = ranking[0]
  const top2 = ranking[1]
  const top3 = ranking[2]

  return (
    <div className="flex w-full items-center justify-center">
      <div className="relative flex min-h-[380px] w-full max-w-[340px] flex-col justify-between overflow-hidden rounded-[24px] border-2 border-[#f8d777] bg-gradient-to-b from-[#2b1562]/95 via-[#21104e]/95 to-[#170b3a]/95 px-2.5 pb-3 pt-3 shadow-[0_0_26px_rgba(255,214,102,0.55),inset_0_0_24px_rgba(255,214,102,0.16)] lg:min-h-[465px]">
        {/* Subtle inner sparkle/confetti backdrop */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 opacity-60"
          style={{
            backgroundImage:
              'radial-gradient(2px 2px at 18% 22%, #ffe885 50%, transparent 55%), radial-gradient(2.5px 2.5px at 82% 28%, #ff7ec9 50%, transparent 55%), radial-gradient(2px 2px at 25% 48%, #7dd3fc 50%, transparent 55%), radial-gradient(2.5px 2.5px at 78% 52%, #ffd93d 50%, transparent 55%), radial-gradient(2px 2px at 50% 18%, #ffffff 50%, transparent 55%)',
          }}
        />

        {/* 2K Trophy + TOP 3 Header */}
        <div className="relative z-10 mx-auto w-[78%] max-w-[230px]">
          <img
            src={mascots.lbTop3Header}
            alt="TOP 3"
            draggable={false}
            className="h-auto w-full object-contain drop-shadow-[0_0_12px_rgba(255,214,102,0.75)]"
          />
        </div>

        {/* Dynamic 3-Step Podium */}
        {ranking.length === 0 ? (
          <div className="relative z-10 flex flex-1 items-center justify-center px-4 text-center">
            <p className="font-display text-[15px] font-bold text-[#e6dcff]/75">
              Chưa có đội vào Top 3
            </p>
          </div>
        ) : (
          <div className="relative z-10 mt-auto flex items-end justify-center gap-1 pt-2">
            {/* 2ND PLACE (LEFT) */}
            {top2 ? (
              <div className="flex w-[32%] flex-col items-center">
                <img
                  src={mascots.lbRank2}
                  alt="2"
                  draggable={false}
                  className="mb-0.5 h-6 w-6 object-contain drop-shadow sm:h-7 sm:w-7"
                />
                <img
                  src={mascots.lbCatCrown2}
                  alt={top2.name}
                  draggable={false}
                  className="-mb-2.5 z-10 w-[78%] object-contain drop-shadow-[0_4px_8px_rgba(0,0,0,0.5)]"
                />
                <div className="relative w-full">
                  <img
                    src={mascots.lbPodium2}
                    alt="Bục hạng 2"
                    draggable={false}
                    className="h-auto w-full object-contain drop-shadow-[0_6px_14px_rgba(0,0,0,0.55)]"
                  />
                  <div className="absolute inset-x-1 top-[9%] flex flex-col items-center text-center leading-tight">
                    <span className="w-full truncate font-display text-[11px] font-black uppercase text-white [text-shadow:0_1.5px_0_#1e293b,0_0_4px_rgba(0,0,0,0.9)] sm:text-[12.5px]">
                      {top2.name}
                    </span>
                    <span className="mt-0.5 font-display text-[15px] font-black text-white [text-shadow:0_2px_0_#1e293b,0_0_6px_rgba(0,0,0,0.9)] sm:text-[18px]">
                      {top2.score}đ
                    </span>
                  </div>
                </div>
              </div>
            ) : null}

            {/* 1ST PLACE (CENTER, TALLEST) */}
            {top1 ? (
              <div className="flex w-[36%] flex-col items-center">
                <img
                  src={mascots.lbRank1}
                  alt="1"
                  draggable={false}
                  className="mb-0.5 h-7 w-7 object-contain drop-shadow-[0_0_10px_rgba(255,217,61,0.85)] sm:h-8 sm:w-8"
                />
                <img
                  src={mascots.lbCatCrown1}
                  alt={top1.name}
                  draggable={false}
                  className="-mb-2.5 z-10 w-[82%] object-contain drop-shadow-[0_4px_10px_rgba(0,0,0,0.55)]"
                />
                <div className="relative w-full">
                  <img
                    src={mascots.lbPodium1}
                    alt="Bục hạng 1"
                    draggable={false}
                    className="h-auto w-full object-contain drop-shadow-[0_0_20px_rgba(255,214,102,0.65)]"
                  />
                  <div className="absolute inset-x-1 top-[5%] flex flex-col items-center text-center leading-tight">
                    <span className="w-full truncate font-display text-[11.5px] font-black uppercase text-[#fff7d1] [text-shadow:0_2px_0_#633400,0_0_5px_rgba(0,0,0,0.85)] sm:text-[13.5px]">
                      {top1.name}
                    </span>
                    <span className="mt-0.5 font-display text-[17px] font-black text-[#fff7d1] [text-shadow:0_2px_0_#633400,0_0_6px_rgba(0,0,0,0.85)] sm:text-[21px]">
                      {top1.score}đ
                    </span>
                  </div>
                </div>
              </div>
            ) : null}

            {/* 3RD PLACE (RIGHT) */}
            {top3 ? (
              <div className="flex w-[32%] flex-col items-center">
                <img
                  src={mascots.lbRank3}
                  alt="3"
                  draggable={false}
                  className="mb-0.5 h-6 w-6 object-contain drop-shadow sm:h-7 sm:w-7"
                />
                <img
                  src={mascots.lbCatCrown3}
                  alt={top3.name}
                  draggable={false}
                  className="-mb-2.5 z-10 w-[78%] object-contain drop-shadow-[0_4px_8px_rgba(0,0,0,0.5)]"
                />
                <div className="relative w-full">
                  <img
                    src={mascots.lbPodium3}
                    alt="Bục hạng 3"
                    draggable={false}
                    className="h-auto w-full object-contain drop-shadow-[0_6px_14px_rgba(0,0,0,0.55)]"
                  />
                  <div className="absolute inset-x-1 top-[14%] flex flex-col items-center text-center leading-tight">
                    <span className="w-full truncate font-display text-[11px] font-black uppercase text-[#fff3d6] [text-shadow:0_1.5px_0_#4a1d00,0_0_4px_rgba(0,0,0,0.9)] sm:text-[12.5px]">
                      {top3.name}
                    </span>
                    <span className="mt-0.5 font-display text-[15px] font-black text-[#fff3d6] [text-shadow:0_2px_0_#4a1d00,0_0_6px_rgba(0,0,0,0.9)] sm:text-[18px]">
                      {top3.score}đ
                    </span>
                  </div>
                </div>
              </div>
            ) : null}
          </div>
        )}
      </div>
    </div>
  )
}

const CONFETTI_COLORS = ['#ffd93d', '#fff3a6', '#ff9d2e', '#ff5a9e', '#7b2ff7', '#ffffff']
const CONFETTI_PIECES = Array.from({ length: 28 }, (_, i) => ({
  id: i,
  left: `${(i * 3.7 + (i % 5) * 2.1) % 98}%`,
  color: CONFETTI_COLORS[i % CONFETTI_COLORS.length],
  delay: `${(i * 0.27) % 4.5}s`,
  duration: `${3.6 + (i % 5) * 0.65}s`,
  size: i % 3 === 0 ? 10 : 7,
}))

export function LeaderboardCelebrationFX() {
  return (
    <div aria-hidden="true" className="pointer-events-none fixed inset-0 z-30 overflow-hidden">
      {CONFETTI_PIECES.map((c) => (
        <span
          key={c.id}
          className="lb-confetti-piece"
          style={{
            left: c.left,
            width: `${c.size}px`,
            height: `${c.size * 1.4}px`,
            backgroundColor: c.color,
            animationDelay: c.delay,
            animationDuration: c.duration,
          }}
        />
      ))}
      <span className="lb-balloon" style={{ left: '1.5%', top: '18%', filter: 'hue-rotate(15deg)' }}>
        🎈
      </span>
      <span className="lb-balloon" style={{ left: '6.5%', top: '34%', animationDelay: '0.8s', filter: 'hue-rotate(190deg)' }}>
        🎈
      </span>
      <span className="lb-balloon" style={{ right: '1.5%', top: '16%', animationDelay: '1.3s', filter: 'hue-rotate(310deg)' }}>
        🎈
      </span>
      <span className="lb-balloon" style={{ right: '6%', top: '32%', animationDelay: '2.1s', filter: 'hue-rotate(60deg)' }}>
        🎈
      </span>
    </div>
  )
}
