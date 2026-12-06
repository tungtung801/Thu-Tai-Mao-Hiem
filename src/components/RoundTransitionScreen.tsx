import { useEffect, useState } from 'react'
import { mascots } from '../assets/mascots'
import type { Player } from '../lib/game-types'

interface RoundTransitionScreenProps {
  role: 'host' | 'player'
  completedRound: number
  totalRounds: number
  questionsPerRound: number
  leader: Player | null
  me: Player | null
  busy?: boolean
  onStartNextRound?: () => Promise<void> | void
}

export function RoundTransitionScreen({
  role,
  completedRound,
  totalRounds,
  questionsPerRound,
  leader,
  me,
  busy = false,
  onStartNextRound,
}: RoundTransitionScreenProps) {
  const nextRound = completedRound + 1
  const [modalOpen, setModalOpen] = useState(false)
  const [toastMsg, setToastMsg] = useState<string | null>(null)
  const [seconds, setSeconds] = useState(272)

  useEffect(() => {
    const id = window.setInterval(() => {
      setSeconds((prev) => (prev <= 0 ? 0 : prev - 1))
    }, 1000)
    return () => window.clearInterval(id)
  }, [])

  useEffect(() => {
    if (!toastMsg) return
    const id = window.setTimeout(() => setToastMsg(null), 3500)
    return () => window.clearTimeout(id)
  }, [toastMsg])

  const timerText = `${String(Math.floor(seconds / 60)).padStart(2, '0')}:${String(seconds % 60).padStart(2, '0')}`

  const badgeText =
    role === 'host'
      ? `HOST - ROUND ${completedRound}/${totalRounds} ĐÃ XONG${leader ? ` - ${leader.name} đang dẫn ${leader.score}đ` : ''}`
      : `PLAYER${me ? ` - ${me.name}: ${me.score}đ` : ''} - ROUND ${completedRound}/${totalRounds} ĐÃ XONG - Đang chờ Host`

  const handleConfirmNextRound = async () => {
    setModalOpen(false)
    setToastMsg(`Host đã bắt đầu Round ${nextRound}! Đang gửi tín hiệu cho tất cả Player...`)
    if (onStartNextRound) {
      await onStartNextRound()
    }
  }

  return (
    <div className="rt-overlay">
      <div
        className="rt-stage"
        style={{
          backgroundImage: `url(${role === 'host' ? mascots.roundTransitionHost : mascots.roundTransitionPlayer})`,
        }}
      >
        <div className="rt-badge">{badgeText}</div>
        <div className="rt-timer">{timerText}</div>

        {role === 'host' ? (
          <button
            type="button"
            className="rt-hot rt-btn-continue"
            aria-label={`Tiếp tục sang Round ${nextRound}`}
            disabled={busy}
            onClick={() => setModalOpen(true)}
          />
        ) : (
          <div className="rt-wait">Đang chờ Host bắt đầu Round {nextRound}...</div>
        )}
      </div>

      {role === 'host' ? (
        <div className={`rt-modal ${modalOpen ? 'open' : ''}`}>
          <div className="rt-box">
            <div style={{ fontSize: 48 }}>▶️</div>
            <h3 style={{ fontSize: 20, fontWeight: 900, marginTop: 6, color: '#111' }}>
              Bắt đầu Round {nextRound}?
            </h3>
            <p style={{ margin: '12px 0', fontSize: 15, color: '#333' }}>
              Đã hết câu hỏi Round {completedRound}. Sang Round {nextRound}/{totalRounds} với {questionsPerRound} câu hỏi mới?
            </p>
            <div className="rt-acts">
              <button
                type="button"
                className="rt-btn rt-cancel"
                disabled={busy}
                onClick={() => setModalOpen(false)}
              >
                Để sau
              </button>
              <button
                type="button"
                className="rt-btn rt-go"
                disabled={busy}
                onClick={() => void handleConfirmNextRound()}
              >
                Bắt đầu Round {nextRound}
              </button>
            </div>
          </div>
        </div>
      ) : null}

      <div className={`rt-toast ${toastMsg ? 'show' : ''}`}>{toastMsg ?? ''}</div>
    </div>
  )
}
