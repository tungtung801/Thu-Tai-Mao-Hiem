import { Check, Shield, Dice, Clock } from './Icons'
import { CardFace } from './Cards'
import type { Player, Question, Room } from '../lib/game-types'

const LETTERS = ['A', 'B', 'C', 'D', 'E', 'F']

/**
 * Ornate golden-bordered Question Card matching mockup 2 (image_c14a47.jpg).
 * Supports answering, choosing_risk (Mạo hiểm / An toàn), drawing_card, and stealing phases.
 */
export function QuestionPanel({
  room,
  question,
  tileId,
  players,
  secondsLeft,
  canAnswer,
  canSteal,
  onAnswer,
  onSafe,
  onRisky,
  onDraw,
  onStop,
  onSteal,
  loading,
}: {
  room: Room
  question: Question | null
  tileId: number | null
  players: Player[]
  secondsLeft: number
  canAnswer: boolean
  canSteal: boolean
  onAnswer: (index: number) => void
  onSafe: () => void
  onRisky: () => void
  onDraw: () => void
  onStop: () => void
  onSteal: (playerId: string) => void
  loading: boolean
}) {
  const phase = room.turn_phase
  const revealing = phase === 'drawing_card' || phase === 'stealing'
  const options = question?.options ?? []
  const correct = room.correct_index
  const rivals = players.filter((p) => p.id !== room.current_turn_player_id && p.score > 0)

  if (!question) {
    return (
      <div
        className="relative flex min-h-[290px] flex-col items-center justify-center gap-2 rounded-[22px] border-[3px] border-[#f4cb6a] px-5 py-6 text-center"
        style={{
          background: 'linear-gradient(180deg, rgba(64,34,114,0.88) 0%, rgba(40,20,78,0.92) 100%)',
          boxShadow: '0 0 28px rgba(244,203,106,0.28), 0 14px 30px rgba(5,2,20,0.55)',
        }}
      >
        <span className="text-[46px]">🎲</span>
        <p className="font-display text-[21px] font-extrabold text-[#ffea85]">Chưa có câu hỏi nào được mở</p>
        <p className="max-w-sm text-[13.5px] font-bold text-[#e5dcff]/80">
          {room.status === 'waiting'
            ? 'Chủ phòng sẽ bắt đầu trò chơi ngay khi mọi đội đã vào phòng.'
            : 'Đội đang giữ lượt hãy chọn một ô số trên bàn chơi bên dưới để mở câu hỏi.'}
        </p>
      </div>
    )
  }

  const canClickRisk = canAnswer && (phase === 'choosing_risk' || phase === 'drawing_card')
  const canClickSafe = canAnswer && (phase === 'choosing_risk' || phase === 'drawing_card' || phase === 'stealing')

  return (
    <div className="relative pt-4">
      {/* Floating top golden-bordered "★ Câu hỏi N ★" ribbon */}
      <div className="absolute left-1/2 top-0 z-20 -translate-x-1/2">
        <div
          className="flex items-center gap-2.5 whitespace-nowrap rounded-full border-[2.5px] border-[#f6d071] px-6 py-1 shadow-[0_6px_16px_rgba(0,0,0,0.5),0_0_14px_rgba(255,214,96,0.4)]"
          style={{ background: 'linear-gradient(180deg, #322473 0%, #1c134a 100%)' }}
        >
          <span className="text-[15px] text-[#ffe169]">★</span>
          <span className="font-display text-[19px] font-extrabold tracking-wide text-white sm:text-[22px]">
            {tileId ? `Câu hỏi ${tileId}` : 'Câu hỏi'}
          </span>
          <span className="text-[15px] text-[#ffe169]">★</span>
        </div>
      </div>

      {/* Main ornate golden-framed question card */}
      <div
        className="relative overflow-hidden rounded-[22px] border-[3px] border-[#f4cb6a] px-4 pb-4 pt-8 sm:px-6 sm:pb-5 sm:pt-9"
        style={{
          background:
            'radial-gradient(circle at 50% 0%, rgba(124,72,208,0.45), transparent 55%), linear-gradient(180deg, rgba(66,38,116,0.92) 0%, rgba(44,24,84,0.95) 100%)',
          boxShadow:
            '0 0 32px rgba(244,203,106,0.32), inset 0 0 24px rgba(255,220,120,0.12), 0 16px 34px rgba(5,2,20,0.6)',
        }}
      >
        {revealing ? (
          /* ---------------- CARD REVEAL PHASE ---------------- */
          <div className="space-y-3 py-1">
            <div className="flex flex-col items-center justify-center gap-4 sm:flex-row">
              <div className="w-[96px] shrink-0 animate-card-in">
                {room.last_card ? (
                  <CardFace card={room.last_card} />
                ) : (
                  <div className="card-face card-back">
                    <span className="font-display text-[28px] text-[#ffe891]">?</span>
                  </div>
                )}
              </div>
              <div className="min-w-0 text-center sm:text-left">
                <p className="font-display text-[22px] font-extrabold uppercase leading-tight text-[#ffea75]">
                  {room.last_card ? room.last_card.label : 'Sẵn sàng rút thẻ!'}
                </p>
                <p className="mt-1 text-[13.5px] font-bold leading-snug text-white/85">
                  {room.last_card ? room.last_card.note : 'Nhấn "MẠO HIỂM - Rút tiếp" để lật lá bài mới.'}
                </p>
                <div className="mt-2 flex flex-wrap justify-center gap-1.5 sm:justify-start">
                  <span className="rounded-full border border-[#ffdf7a] bg-[#4a2b82] px-3 py-0.5 text-[12.5px] font-extrabold text-[#fff2b8]">
                    🛡️ Đang giữ: {room.run_points} điểm
                  </span>
                  {room.last_card?.blocked ? (
                    <span className="rounded-full border border-sky-300 bg-sky-600/40 px-3 py-0.5 text-[12.5px] font-extrabold text-sky-100">
                      🛡️ Khiên đã chặn bẫy!
                    </span>
                  ) : null}
                </div>
              </div>
            </div>

            {phase === 'stealing' ? (
              <div className="space-y-1.5">
                <p className="text-center text-[13px] font-extrabold text-[#ffea85]">
                  🪄 Chọn một đối thủ để trộm 2 điểm:
                </p>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {rivals.map((rival) => (
                    <button
                      key={rival.id}
                      type="button"
                      disabled={!canSteal || loading}
                      onClick={() => onSteal(rival.id)}
                      className="flex items-center gap-2.5 rounded-[12px] border-2 border-[#e5c173] bg-gradient-to-b from-[#fffdf4] to-[#f4e4c2] px-3 py-2 text-left font-extrabold text-[#2b180a] transition hover:brightness-105 disabled:opacity-60"
                    >
                      <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-gradient-to-b from-[#a855f7] to-[#6b21a8] text-white">
                        🪄
                      </span>
                      <span className="flex-1 truncate">{rival.name}</span>
                      <span className="text-[#9e5c06]">{rival.score}đ</span>
                    </button>
                  ))}
                </div>
              </div>
            ) : null}
          </div>
        ) : (
          /* ---------------- QUESTION & 4 CREAM-GOLD OPTIONS ---------------- */
          <>
            <div className="mb-3 flex flex-col items-center gap-1.5">
              <h3 className="px-2 text-center font-display text-[21px] font-extrabold leading-snug text-white drop-shadow-[0_2px_6px_rgba(0,0,0,0.65)] sm:text-[26px]">
                {question.question}
              </h3>
              {phase === 'answering' ? (
                <span
                  className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-0.5 text-[12.5px] font-extrabold ${
                    secondsLeft <= 5
                      ? 'border-rose-300 bg-rose-600/80 text-white'
                      : 'border-[#f4cc6c]/80 bg-[#231452]/80 text-[#ffea75]'
                  }`}
                >
                  <Clock size={13} /> {secondsLeft}s
                </span>
              ) : null}
            </div>

            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              {options.map((option, index) => {
                const isCorrect = correct !== null && index === correct
                const isDimmed = correct !== null && index !== correct
                return (
                  <button
                    key={`${index}-${option}`}
                    type="button"
                    disabled={!canAnswer || loading || correct !== null}
                    onClick={() => onAnswer(index)}
                    className={`group flex min-h-[54px] items-center gap-3 rounded-[13px] border-2 px-3 py-2 text-left transition-all ${
                      isCorrect
                        ? 'border-[#ffe885] shadow-[0_0_20px_rgba(255,224,102,0.75)]'
                        : isDimmed
                          ? 'border-[#bfa377]/60 opacity-55'
                          : 'border-[#d8b87c] hover:-translate-y-0.5 hover:border-[#ffea85] hover:shadow-[0_0_16px_rgba(255,220,115,0.45)]'
                    }`}
                    style={{
                      background: isCorrect
                        ? 'linear-gradient(180deg, #fffbe2 0%, #ffe899 100%)'
                        : 'linear-gradient(180deg, #fffdf6 0%, #f5e5c4 100%)',
                      boxShadow: isCorrect
                        ? '0 0 20px rgba(255,224,102,0.75), inset 0 2px 2px rgba(255,255,255,0.9)'
                        : '0 4px 10px rgba(10,4,28,0.35), inset 0 2px 2px rgba(255,255,255,0.85)',
                    }}
                  >
                    <span
                      className="grid h-9 w-9 shrink-0 place-items-center rounded-full border-2 border-[#ffe28a] font-display text-[19px] font-extrabold text-white shadow-[0_2px_4px_rgba(0,0,0,0.28)]"
                      style={{ background: 'linear-gradient(180deg, #ffca52 0%, #ea9316 100%)' }}
                    >
                      {LETTERS[index] ?? index + 1}
                    </span>
                    <span className="flex-1 text-[16px] font-extrabold leading-tight text-[#2a1608] sm:text-[17px]">
                      {option}
                    </span>
                    {isCorrect ? (
                      <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-emerald-500 text-white">
                        <Check size={14} />
                      </span>
                    ) : null}
                  </button>
                )
              })}
            </div>
          </>
        )}

        {/* Hint Strip (only shown after answering / while drawing) */}
        {revealing || phase === 'choosing_risk' ? (
          <div className="mt-3 flex items-center justify-center gap-2 rounded-full border border-[#e6c274]/45 bg-[#24134a]/70 px-3 py-1.5 text-center text-[13px] font-extrabold text-[#fff0c2]">
            <span className="grid h-5 w-5 shrink-0 place-items-center rounded-full bg-[#ffe680] text-[#5c330d]">
              <Check size={12} />
            </span>
            <span>
              {revealing
                ? `Đang giữ ${room.run_points} điểm — Rút tiếp hay Chốt điểm bảo toàn?`
                : `Trả lời đúng! Nhận ${room.pending_default_points} điểm — Chọn Mạo hiểm hay An toàn?`}
            </span>
          </div>
        ) : null}

        {/* Two Glossy 3D Action Buttons matching mockup 2 */}
        <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
          <button
            type="button"
            disabled={!canClickRisk || loading}
            onClick={revealing ? onDraw : onRisky}
            className="flex min-h-[60px] items-center justify-center gap-3 rounded-[15px] border-[2.5px] border-[#ffca8a] px-4 py-2 text-white transition hover:-translate-y-0.5 hover:brightness-105 active:translate-y-0.5 disabled:cursor-not-allowed disabled:opacity-55"
            style={{
              background: 'linear-gradient(180deg, #ff6c52 0%, #e5352b 58%, #b81d18 100%)',
              boxShadow: '0 4px 0 #7a100c, 0 0 20px rgba(255,90,65,0.4), inset 0 2px 2px rgba(255,255,255,0.45)',
            }}
          >
            <Dice size={28} className="shrink-0 drop-shadow" />
            <div className="text-left leading-tight">
              <div className="font-display text-[19px] font-extrabold uppercase tracking-wide sm:text-[21px]">
                {revealing ? 'RÚT TIẾP' : 'MẠO HIỂM -'}
              </div>
              <div className="text-[14px] font-extrabold text-[#ffebd6]">
                {revealing ? 'Lật thêm thẻ bài' : 'Rút tiếp'}
              </div>
            </div>
          </button>

          <button
            type="button"
            disabled={!canClickSafe || loading}
            onClick={revealing ? onStop : onSafe}
            className="flex min-h-[60px] items-center justify-center gap-3 rounded-[15px] border-[2.5px] border-[#b4f9be] px-4 py-2 text-white transition hover:-translate-y-0.5 hover:brightness-105 active:translate-y-0.5 disabled:cursor-not-allowed disabled:opacity-55"
            style={{
              background: 'linear-gradient(180deg, #5be078 0%, #27ad4b 58%, #188535 100%)',
              boxShadow: '0 4px 0 #0e5921, 0 0 20px rgba(68,224,108,0.4), inset 0 2px 2px rgba(255,255,255,0.45)',
            }}
          >
            <Shield size={28} className="shrink-0 text-[#ffe875] drop-shadow" />
            <div className="text-left leading-tight">
              <div className="font-display text-[19px] font-extrabold uppercase tracking-wide sm:text-[21px]">
                {revealing ? 'DỪNG LẠI &' : 'AN TOÀN -'}
              </div>
              <div className="text-[14px] font-extrabold text-[#e6ffec]">
                {revealing ? 'Bảo toàn điểm' : 'Chốt điểm'}
              </div>
            </div>
          </button>
        </div>

        {question.explanation && correct !== null ? (
          <p className="mt-2.5 rounded-xl border border-emerald-400/40 bg-emerald-500/15 px-3 py-1.5 text-center text-[12.5px] font-bold text-emerald-100">
            💡 {question.explanation}
          </p>
        ) : null}
      </div>
    </div>
  )
}
