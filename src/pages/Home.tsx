import { useCallback, useEffect, useRef, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import {
  addLog,
  extractRoomCode,
  fetchPlayers,
  findRoomByCode,
  joinRoom,
  PLAYER_ID_KEY,
} from '../lib/store'
import {
  clearLastRoom,
  clearPlayerSession,
  readHostSession,
  readLastRole,
  readLastRoom,
  readPlayerSession,
  savePlayerSession,
} from '../lib/session'
import type { Room } from '../lib/game-types'
import { sfx } from '../lib/sfx'
import { mascots } from '../assets/mascots'

/* ==================================================================
 * Trang chủ (/) — Original 2K Mockup Stage (Cleaned header & input)
 *   • Clean 2K mockup artwork: removed "| Classroom Quiz", removed
 *     browser search bar, replaced baked-in "Nhập mã lớp" with live
 *     "Nhập mã phòng" input.
 *   • Session resume: if player or host accidentally clicked Home,
 *     shows a prominent "↩️ Quay lại phòng XXXXXX" button.
 *   • Step 1: Enter room code (or paste invite link) & press THAM GIA.
 *   • Step 2: Mandatory player/team name modal before joining /room/:code.
 * ================================================================== */

interface ResumeSession {
  code: string
  role: 'host' | 'player'
  label: string
}

export default function Home() {
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const presetCode = extractRoomCode(params.get('room') ?? '')
  const codeRef = useRef<HTMLInputElement | null>(null)
  const toastTimer = useRef<number | null>(null)
  const autoCheckedRef = useRef<string | null>(null)

  const [code, setCode] = useState(presetCode)
  const [name, setName] = useState('')
  const [room, setRoom] = useState<Room | null>(null)
  const [playerCount, setPlayerCount] = useState(0)
  const [step, setStep] = useState<'code' | 'name'>('code')
  const [busy, setBusy] = useState(false)
  const [takenNames, setTakenNames] = useState<string[]>([])
  const [resumeSession, setResumeSession] = useState<ResumeSession | null>(null)
  const [toast, setToast] = useState<{ text: string; tone: 'info' | 'good' | 'bad' } | null>(null)

  const showToast = useCallback((text: string, tone: 'info' | 'good' | 'bad' = 'info') => {
    setToast({ text, tone })
    if (toastTimer.current) window.clearTimeout(toastTimer.current)
    toastTimer.current = window.setTimeout(() => setToast(null), 3400)
  }, [])

  useEffect(() => {
    return () => {
      if (toastTimer.current) window.clearTimeout(toastTimer.current)
    }
  }, [])

  /* Check if player or host has an active room session to resume */
  useEffect(() => {
    let cancelled = false
    const lastCode = readLastRoom()
    if (!lastCode) return

    const checkResume = async () => {
      try {
        const found = await findRoomByCode(lastCode)
        if (cancelled) return
        if (!found || found.status === 'finished') {
          clearLastRoom()
          return
        }
        const preferredRole = readLastRole()
        const hostToken = readHostSession(found.code)
        const playerId = readPlayerSession(found.code)

        if ((preferredRole === 'host' || !playerId) && hostToken && found.owner_token === hostToken) {
          setResumeSession({ code: found.code, role: 'host', label: 'Chủ phòng' })
          return
        }

        if (playerId) {
          const players = await fetchPlayers(found.id)
          if (cancelled) return
          const me = players.find((p) => p.id === playerId)
          if (me) {
            setResumeSession({ code: found.code, role: 'player', label: me.name })
            return
          }
          clearPlayerSession(found.code)
        }

        if (hostToken && found.owner_token === hostToken) {
          setResumeSession({ code: found.code, role: 'host', label: 'Chủ phòng' })
          return
        }
      } catch {
        /* best effort */
      }
    }

    void checkResume()
    return () => {
      cancelled = true
    }
  }, [])

  const validate = useCallback(
    async (rawCode: string) => {
      const value = extractRoomCode(rawCode)
      setCode(value)
      if (value.length < 4) {
        showToast('Vui lòng nhập mã phòng (ít nhất 4 ký tự).', 'bad')
        codeRef.current?.focus()
        return
      }
      setBusy(true)
      try {
        const found = await findRoomByCode(value)
        if (!found) {
          showToast(`Không tìm thấy phòng "${value}". Kiểm tra lại mã phòng nhé!`, 'bad')
          return
        }
        if (found.status === 'finished') {
          showToast('Phòng này đã kết thúc rồi. Xin mã phòng khác nhé!', 'bad')
          return
        }
        const players = await fetchPlayers(found.id)
        const existingSessionId = readPlayerSession(found.code)
        if (existingSessionId && players.some((p) => p.id === existingSessionId)) {
          navigate(`/room/${found.code}`, { replace: true })
          return
        }
        if (existingSessionId) {
          clearPlayerSession(found.code)
        }
        if (players.length >= found.max_players) {
          showToast(`Phòng ${found.code} đã đủ ${found.max_players} người chơi.`, 'bad')
          return
        }
        setTakenNames(players.map((p) => p.name.trim().toLowerCase()))
        setPlayerCount(players.length)
        setRoom(found)
        setStep('name')
        sfx.click()
      } catch (err) {
        showToast((err as Error).message, 'bad')
      } finally {
        setBusy(false)
      }
    },
    [navigate, showToast],
  )

  /* Auto-handle invite link (?room=XXXXXX): verify saved session or open name modal immediately */
  useEffect(() => {
    if (!presetCode) return
    setCode(presetCode)
    if (autoCheckedRef.current === presetCode) return
    autoCheckedRef.current = presetCode
    void validate(presetCode)
  }, [presetCode, validate])

  const join = useCallback(async () => {
    if (!room) return
    const trimmed = name.trim()
    if (!trimmed) {
      showToast('Hãy nhập tên đội hoặc tên của bạn trước khi vào phòng.', 'bad')
      return
    }
    if (takenNames.includes(trimmed.toLowerCase())) {
      showToast('Tên này đã được sử dụng trong phòng — chọn tên khác nhé!', 'bad')
      return
    }
    setBusy(true)
    try {
      const player = await joinRoom(room, trimmed)
      savePlayerSession(room.code, player.id)
      localStorage.setItem(PLAYER_ID_KEY(room.code), player.id)
      void addLog({
        room_id: room.id,
        player_id: player.id,
        player_name: player.name,
        action: 'join',
        message: `${player.name} đã vào phòng`,
        tone: 'info',
      })
      sfx.correct()
      navigate(`/room/${room.code}`, { replace: true })
    } catch (err) {
      showToast((err as Error).message, 'bad')
      try {
        const fresh = await fetchPlayers(room.id)
        setTakenNames(fresh.map((p) => p.name.trim().toLowerCase()))
        setPlayerCount(fresh.length)
      } catch {
        /* ignore refresh error */
      }
    } finally {
      setBusy(false)
    }
  }, [room, name, takenNames, navigate, showToast])

  return (
    <div
      className="relative flex min-h-[100dvh] w-full items-center justify-center overflow-hidden bg-[#12082b] bg-cover bg-center"
      style={{ backgroundImage: `url(${mascots.gameBgClean})` }}
    >
      <h1 className="sr-only">Thử Tài Mạo Hiểm</h1>

      {/* 16:9 locked stage so every hotspot aligns 100% with the original mockup */}
      <div className="relative aspect-video w-full max-w-[177.78dvh] select-none overflow-hidden shadow-2xl">
        <img
          src={mascots.mockupHome}
          alt="Thử Tài Mạo Hiểm — Trang chủ & Thể lệ cách chơi"
          draggable={false}
          className="h-full w-full object-fill"
          style={{ imageRendering: '-webkit-optimize-contrast' }}
        />

        {/* Interactive Overlay Layer */}
        <div className="absolute inset-0">
          {/* Resume active room button if player or host accidentally clicked Home */}
          {resumeSession ? (
            <button
              type="button"
              onClick={() => {
                sfx.click()
                navigate(
                  resumeSession.role === 'host'
                    ? `/host/${resumeSession.code}`
                    : `/room/${resumeSession.code}`,
                )
              }}
              className="absolute right-[19.5%] top-[0.8%] z-10 flex items-center gap-1.5 rounded-full border border-[#a7f7b4] bg-gradient-to-b from-[#5ce074] via-[#34bd52] to-[#1e963a] px-3 py-1 font-display text-[clamp(0.66rem,1vw,0.88rem)] font-extrabold text-white shadow-[0_0_16px_rgba(74,222,128,0.65)] transition hover:scale-105 hover:brightness-105 cursor-pointer"
              title={`Quay lại phòng ${resumeSession.code} (${resumeSession.label})`}
            >
              <span>↩️ Quay lại phòng {resumeSession.code}</span>
              <span className="hidden opacity-90 sm:inline">({resumeSession.label})</span>
            </button>
          ) : null}

          {/* Top-right Host / Tạo phòng button */}
          <button
            type="button"
            aria-label="Tạo phòng mới"
            onClick={() => {
              sfx.click()
              navigate('/host')
            }}
            className="absolute right-[9.5%] top-[0.8%] z-10 flex items-center gap-1 rounded-full border border-[#fff2b2] bg-gradient-to-b from-[#ffe985] via-[#f5bd38] to-[#d98a12] px-3 py-1 font-display text-[clamp(0.68rem,1.05vw,0.9rem)] font-extrabold text-[#3b1900] shadow-[0_0_16px_rgba(255,214,102,0.75)] transition hover:scale-105 hover:brightness-105 cursor-pointer"
          >
            ⚙️ Tạo phòng
          </button>

          {/* Top-right Home icon */}
          <button
            type="button"
            aria-label="Trang chủ"
            onClick={() => navigate('/')}
            className="absolute left-[91.2%] top-[0.6%] h-[4.2%] w-[2.8%] cursor-pointer rounded-md border-0 bg-transparent transition hover:bg-white/15"
          />

          {/* Top-right Notification / Rules bell */}
          <button
            type="button"
            aria-label="Thông báo"
            onClick={() => showToast('Nhập mã phòng ở khung "Vào phòng chơi" để bắt đầu chơi cùng bạn bè!', 'info')}
            className="absolute left-[94.6%] top-[0.6%] h-[4.2%] w-[2.8%] cursor-pointer rounded-md border-0 bg-transparent transition hover:bg-white/15"
          />

          {/* "Nhập mã phòng" input — sits cleanly right next to the person+pencil icon */}
          <form
            onSubmit={(e) => {
              e.preventDefault()
              void validate(code)
            }}
          >
            <label htmlFor="home-room-code" className="sr-only">
              Nhập mã phòng
            </label>
            <input
              ref={codeRef}
              id="home-room-code"
              value={code}
              onChange={(e) => setCode(e.target.value.toUpperCase())}
              onPaste={(e) => {
                const pasted = e.clipboardData.getData('text')
                const extracted = extractRoomCode(pasted)
                if (extracted && extracted !== pasted.trim().toUpperCase()) {
                  e.preventDefault()
                  setCode(extracted)
                }
              }}
              autoComplete="off"
              spellCheck={false}
              aria-label="Nhập mã phòng"
              placeholder="Nhập mã phòng"
              className="absolute left-[59.4%] top-[21.6%] h-[6.6%] w-[28.8%] rounded-[8px] border-0 bg-transparent px-2 font-display text-[clamp(0.75rem,1.65vw,1.35rem)] font-extrabold uppercase tracking-[0.12em] text-[#2A1050] placeholder:font-bold placeholder:normal-case placeholder:tracking-normal placeholder:text-[#6e6b78] focus:outline-none focus:ring-2 focus:ring-[#FF8C24]"
            />

            {/* "THAM GIA" orange button hotspot */}
            <button
              type="submit"
              disabled={busy}
              aria-label="Tham gia phòng"
              className="absolute left-[56.0%] top-[30.6%] h-[8.2%] w-[32.8%] cursor-pointer rounded-[12px] border-0 bg-transparent transition hover:bg-white/10 active:bg-black/10 disabled:cursor-wait"
            />
          </form>

          {/* "X" close button on THỂ LỆ - CÁCH CHƠI */}
          <button
            type="button"
            aria-label="Đóng thể lệ và nhập mã phòng"
            onClick={() => {
              sfx.click()
              codeRef.current?.focus()
              showToast('Nhập mã phòng ở góc trên bên phải để vào phòng chơi!', 'info')
            }}
            className="absolute left-[69.0%] top-[42.6%] h-[7.4%] w-[4.4%] cursor-pointer rounded-full border-0 bg-transparent transition hover:bg-black/10"
          />

          {/* "ĐÃ HIỂU - VÀO CHƠI" green button */}
          <button
            type="button"
            aria-label="Đã hiểu - Vào chơi"
            onClick={() => {
              sfx.click()
              codeRef.current?.focus()
              showToast('Chúc bạn chơi vui vẻ! Hãy nhập mã phòng để tham gia.', 'good')
            }}
            className="absolute left-[29.4%] top-[87.6%] h-[8.2%] w-[41.2%] cursor-pointer rounded-[14px] border-0 bg-transparent transition hover:bg-white/15 active:bg-black/10"
          />
        </div>

        {/* Step 2: Mandatory Team Name overlay */}
        {step === 'name' && room ? (
          <div className="absolute inset-0 z-20 flex items-center justify-center bg-[#12082b]/70 backdrop-blur-[3px]">
            <form
              onSubmit={(e) => {
                e.preventDefault()
                void join()
              }}
              className="w-[90%] max-w-[420px] rounded-[22px] border-2 border-[#f8d777] bg-gradient-to-b from-[#2b175c] via-[#21114a] to-[#170b38] p-5 text-white shadow-[0_0_32px_rgba(255,214,102,0.45),0_24px_60px_rgba(0,0,0,0.7)]"
            >
              <div className="mb-2.5 flex items-center justify-between">
                <h2 className="font-display text-[22px] font-extrabold text-[#ffea75]">🐾 Nhập tên của bạn</h2>
                <span className="rounded-full bg-[#fff3c4] px-3 py-0.5 font-display text-[14px] font-extrabold tracking-widest text-[#8a5200]">
                  {room.code}
                </span>
              </div>
              <p className="mb-1 text-[13.5px] font-bold text-[#dcd2ff]/90">
                Phòng: <span className="text-[#ffea75]">{room.title}</span>
              </p>
              <p className="mb-3 text-[12px] font-bold text-[#c9b9f5]">
                {room.status === 'playing' ? '🟢 Phòng đang chơi' : '⏳ Phòng đang chờ'} • {playerCount}/{room.max_players} người chơi
              </p>
              <input
                value={name}
                onChange={(e) => setName(e.target.value.slice(0, 24))}
                placeholder="Tên đội hoặc tên của bạn..."
                autoFocus
                autoComplete="off"
                className="mb-3 h-[46px] w-full rounded-xl border-2 border-[#d8cde8] bg-[#f5f2fa] px-3.5 font-display text-[17px] font-extrabold text-[#2A1050] outline-none focus:border-[#ff8c24] focus:bg-white"
              />
              <div className="flex gap-2.5">
                <button
                  type="button"
                  onClick={() => setStep('code')}
                  className="h-[46px] rounded-xl border-2 border-[#d8cde8] bg-[#f5f2fa] px-4 font-display text-[15px] font-extrabold text-[#4a356a] hover:bg-[#ebe4f5] cursor-pointer"
                >
                  Quay lại
                </button>
                <button
                  type="submit"
                  disabled={busy}
                  className="h-[46px] flex-1 rounded-xl border-2 border-[#9df7ae] bg-gradient-to-b from-[#5be078] to-[#23a645] font-display text-[18px] font-extrabold text-white shadow-[0_4px_0_#146b2a] transition hover:brightness-105 disabled:opacity-60 cursor-pointer"
                >
                  {busy ? 'ĐANG VÀO...' : 'VÀO PHÒNG NGAY'}
                </button>
              </div>
            </form>
          </div>
        ) : null}

        {/* Toast notification */}
        {toast ? (
          <div
            role="status"
            className={`toast-in absolute bottom-5 left-1/2 z-30 w-[calc(100%-2rem)] max-w-md -translate-x-1/2 rounded-2xl border-2 px-4 py-2.5 text-center font-display text-[15px] font-extrabold text-white shadow-2xl ${
              toast.tone === 'bad'
                ? 'border-[#ff9bb0] bg-[#a81c3a]'
                : toast.tone === 'good'
                  ? 'border-[#9df7ae] bg-[#1c8a3b]'
                  : 'border-[#ffd966] bg-[#2A1050]'
            }`}
          >
            {toast.text}
          </div>
        ) : null}
      </div>
    </div>
  )
}
