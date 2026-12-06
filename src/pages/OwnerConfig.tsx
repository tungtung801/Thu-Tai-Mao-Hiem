import { useCallback, useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Banner, Modal, Toast } from '../components/ui'
import { copyTextSafe, createRoom, trackOwnerRoom } from '../lib/store'
import { generateRoomCode } from '../lib/random'
import { saveHostSession } from '../lib/session'
import { parseQuestionSet, sampleJson } from '../lib/validate'
import type { QuestionSet } from '../lib/game-types'
import { sfx } from '../lib/sfx'
import { mascots } from '../assets/mascots'

/* ==================================================================
 * /host — "TẠO PHÒNG MỚI - Cấu hình game cho chủ phòng" (Host Config V2)
 *   • 100% faithful to Host-Config-Final-V2 mockup:
 *     - Luminous cream-gold center card with crown, corner sparkles,
 *       golden outer glow, and 2K explorer & cool biker cat mascots.
 *     - Full TEAM (2–10 teams) & Single Player (5–50 players) modes,
 *       JSON upload + drag-and-drop + paste/sample modal, dynamic team
 *       shield cards, 4 summary chips, readiness bar & 3D action buttons.
 *     - Responsive across desktop, tablet, and mobile.
 * ================================================================== */

type PlayMode = 'TEAM' | 'SINGLE'

interface TeamTheme {
  grad: string
  border: string
  shadow: string
  shieldLight: string
  shieldDark: string
  shieldStroke: string
}

const TEAM_THEMES: TeamTheme[] = [
  {
    grad: 'linear-gradient(180deg, #74b0ff 0%, #4b82e8 55%, #3460cc 100%)',
    border: '#24479e',
    shadow: '#1e3c88',
    shieldLight: '#8ec4ff',
    shieldDark: '#3566d6',
    shieldStroke: '#1a3880',
  },
  {
    grad: 'linear-gradient(180deg, #86d672 0%, #52b64e 55%, #339137 100%)',
    border: '#206b25',
    shadow: '#1a5a1f',
    shieldLight: '#9ee68c',
    shieldDark: '#34983a',
    shieldStroke: '#17521b',
  },
  {
    grad: 'linear-gradient(180deg, #b288f5 0%, #8356db 55%, #653bc0 100%)',
    border: '#492499',
    shadow: '#3d1e82',
    shieldLight: '#c8a8ff',
    shieldDark: '#693ec4',
    shieldStroke: '#381a78',
  },
  {
    grad: 'linear-gradient(180deg, #ffc069 0%, #f59438 55%, #df711a 100%)',
    border: '#a84c0a',
    shadow: '#8f3f07',
    shieldLight: '#ffd28e',
    shieldDark: '#de721c',
    shieldStroke: '#7d3605',
  },
  {
    grad: 'linear-gradient(180deg, #ff99ba 0%, #ef6696 55%, #d64479 100%)',
    border: '#9e2654',
    shadow: '#851e46',
    shieldLight: '#ffb8d0',
    shieldDark: '#d6457a',
    shieldStroke: '#78183d',
  },
  {
    grad: 'linear-gradient(180deg, #68d6d0 0%, #34b0b2 55%, #1d8a94 100%)',
    border: '#10626b',
    shadow: '#0c5259',
    shieldLight: '#94ece8',
    shieldDark: '#1e8d96',
    shieldStroke: '#0b4a52',
  },
  {
    grad: 'linear-gradient(180deg, #ffe06b 0%, #f0b62b 55%, #d69315 100%)',
    border: '#996408',
    shadow: '#805306',
    shieldLight: '#ffec9c',
    shieldDark: '#d49215',
    shieldStroke: '#6e4604',
  },
  {
    grad: 'linear-gradient(180deg, #ff8585 0%, #e85050 55%, #c93232 100%)',
    border: '#8f1b1b',
    shadow: '#781515',
    shieldLight: '#ffadad',
    shieldDark: '#c73232',
    shieldStroke: '#6b1212',
  },
  {
    grad: 'linear-gradient(180deg, #8aa2ff 0%, #5b72eb 55%, #3f53cc 100%)',
    border: '#273694',
    shadow: '#202c7d',
    shieldLight: '#b3c2ff',
    shieldDark: '#4155cc',
    shieldStroke: '#1a256b',
  },
  {
    grad: 'linear-gradient(180deg, #a8e063 0%, #78c23a 55%, #559e20 100%)',
    border: '#397010',
    shadow: '#2f5e0c',
    shieldLight: '#c8f095',
    shieldDark: '#579e22',
    shieldStroke: '#274f0a',
  },
]

function TeamShieldSvg({ theme }: { theme: TeamTheme }) {
  return (
    <svg width="46" height="50" viewBox="0 0 48 52" fill="none" className="drop-shadow-[0_3px_4px_rgba(0,0,0,0.28)]">
      <path
        d="M24 3L6 10.5V24.5C6 36.2 13.7 45.8 24 49.5C34.3 45.8 42 36.2 42 24.5V10.5L24 3Z"
        fill={theme.shieldDark}
        stroke={theme.shieldStroke}
        strokeWidth="2.8"
        strokeLinejoin="round"
      />
      <path
        d="M24 6.5L9.5 12.7V24.2C9.5 33.8 15.8 42 24 45.4V6.5Z"
        fill={theme.shieldLight}
      />
      <path
        d="M24 6.5L38.5 12.7V24.2C38.5 33.8 32.2 42 24 45.4V6.5Z"
        fill={theme.shieldDark}
        opacity="0.88"
      />
      <path
        d="M24 9.5L12.5 14.4V23.8C12.5 31.6 17.5 38.4 24 41.3C30.5 38.4 35.5 31.6 35.5 23.8V14.4L24 9.5Z"
        stroke="rgba(255,255,255,0.55)"
        strokeWidth="1.6"
        strokeLinejoin="round"
      />
    </svg>
  )
}

export default function OwnerConfig() {
  const navigate = useNavigate()
  const fileRef = useRef<HTMLInputElement | null>(null)

  const [title, setTitle] = useState('')
  const [mode, setMode] = useState<PlayMode>('TEAM')
  const [teamCount, setTeamCount] = useState(6)
  const [singlePlayers, setSinglePlayers] = useState(30)
  const [rounds, setRounds] = useState(5)
  const [seconds, setSeconds] = useState(30)

  const [questionSet, setQuestionSet] = useState<QuestionSet | null>(null)
  const [importErrors, setImportErrors] = useState<string[]>([])
  const [dragOver, setDragOver] = useState(false)
  const [pasteValue, setPasteValue] = useState('')
  const [pasteOpen, setPasteOpen] = useState(false)

  const [previewCode, setPreviewCode] = useState(() => generateRoomCode(6))
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [toast, setToast] = useState<string | null>(null)

  useEffect(() => {
    let cancelled = false
    fetch('/sample-questions.json')
      .then((r) => (r.ok ? r.json() : null))
      .then((json) => {
        if (cancelled || !json) return
        const parsed = parseQuestionSet(json)
        if (parsed.ok && parsed.data) setQuestionSet(parsed.data)
      })
      .catch(() => undefined)
    return () => {
      cancelled = true
    }
  }, [])

  const acceptFile = useCallback(async (file: File) => {
    setImportErrors([])
    if (!/\.json$/i.test(file.name) && file.type !== 'application/json') {
      setImportErrors(['Chỉ hỗ trợ file .json'])
      return
    }
    const text = await file.text()
    const parsed = parseQuestionSet(text)
    if (!parsed.ok || !parsed.data) {
      setImportErrors(parsed.errors.length ? parsed.errors : ['File JSON không hợp lệ.'])
      return
    }
    setQuestionSet(parsed.data)
    if (parsed.errors.length) setImportErrors(parsed.errors)
    setToast(`Đã tải ${parsed.data.questions.length} câu hỏi từ "${file.name}"`)
    sfx.correct()
  }, [])

  const applyPasted = useCallback(() => {
    const parsed = parseQuestionSet(pasteValue)
    if (!parsed.ok || !parsed.data) {
      setImportErrors(parsed.errors.length ? parsed.errors : ['JSON không hợp lệ.'])
      return
    }
    setQuestionSet(parsed.data)
    setImportErrors([])
    setPasteOpen(false)
    setToast(`Đã nạp ${parsed.data.questions.length} câu hỏi từ JSON`)
    sfx.correct()
  }, [pasteValue])

  const downloadSample = useCallback(() => {
    const blob = new Blob([sampleJson()], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = 'mau-cau-hoi.json'
    a.click()
    URL.revokeObjectURL(url)
  }, [])

  const copyPreviewCode = useCallback(async () => {
    const link = `${window.location.origin}/?room=${previewCode}`
    const payload = `Mời vào phòng Thử Tài Mạo Hiểm!\nLink: ${link}\nMã phòng: ${previewCode}`
    const ok = await copyTextSafe(payload)
    setToast(
      ok
        ? `Đã sao chép mã phòng ${previewCode} (nhớ bấm TẠO PHÒNG để kích hoạt nhé!)`
        : `Mã phòng của bạn: ${previewCode} — hãy bấm TẠO PHÒNG để kích hoạt!`,
    )
  }, [previewCode])

  const resetConfig = useCallback(() => {
    setTitle('')
    setMode('TEAM')
    setTeamCount(6)
    setSinglePlayers(30)
    setRounds(5)
    setSeconds(30)
    setImportErrors([])
    setPreviewCode(generateRoomCode(6))
    setError(null)
    setToast('Đã reset cấu hình về mặc định!')
  }, [])

  const totalPlayers = mode === 'TEAM' ? teamCount * 5 : singlePlayers
  const sliderMin = mode === 'TEAM' ? 2 : 5
  const sliderMax = mode === 'TEAM' ? 10 : 50
  const sliderVal = mode === 'TEAM' ? teamCount : singlePlayers
  const sliderPct = ((sliderVal - sliderMin) / (sliderMax - sliderMin)) * 100
  const loadedCount = questionSet?.questions.length ?? 0
  const readyPct = loadedCount > 0 ? 100 : 65

  const submit = useCallback(
    async (startNow: boolean) => {
      if (!questionSet) {
        setError('Hãy nhập bộ câu hỏi (file JSON hoặc dán JSON) trước khi tạo phòng.')
        return
      }
      setBusy(true)
      setError(null)
      try {
        const effectiveTeamCount = mode === 'TEAM' ? teamCount : Math.min(singlePlayers, 10)
        const { room, ownerToken } = await createRoom({
          code: previewCode,
          title: title.trim() || 'Thử tài mạo hiểm',
          maxPlayers: totalPlayers,
          teamCount: effectiveTeamCount,
          totalRounds: rounds,
          questionSeconds: seconds,
          questions: questionSet,
        })
        saveHostSession(room.code, ownerToken)
        trackOwnerRoom(room.code, ownerToken)
        sfx.win()
        navigate(startNow ? `/host/${room.code}?autostart=1` : `/host/${room.code}`)
      } catch (err) {
        setError((err as Error).message)
      } finally {
        setBusy(false)
      }
    },
    [questionSet, mode, teamCount, singlePlayers, title, totalPlayers, rounds, seconds, previewCode, navigate],
  )

  return (
    <div
      className="relative flex min-h-screen w-full flex-col overflow-x-hidden px-3 pb-6 pt-3 sm:px-6 sm:pt-4"
      style={{
        backgroundImage: `linear-gradient(rgba(16,9,44,0.34), rgba(14,7,38,0.58)), url(${mascots.gameBgClean})`,
        backgroundSize: 'cover',
        backgroundPosition: 'center',
      }}
    >
      {/* Floating cosmic neon doodles (matching Host-Config-Final-V2 edges) */}
      <div className="pointer-events-none fixed inset-0 overflow-hidden" aria-hidden="true">
        <div
          className="absolute left-[12%] top-6 h-[3px] w-[360px] -rotate-[55deg] opacity-55 blur-[1px]"
          style={{ background: 'linear-gradient(90deg, transparent, rgba(255,110,210,0.8), rgba(255,225,140,0.85), transparent)' }}
        />
        <div className="fixed left-4 top-28 hidden flex-col items-center gap-16 xl:flex">
          <svg width="26" height="26" viewBox="0 0 32 32" fill="none" className="drop-shadow-[0_0_10px_rgba(255,234,102,0.9)]">
            <path d="M16 3L19.4 11.4L28.5 12.1L21.6 18L23.7 26.9L16 22.1L8.3 26.9L10.4 18L3.5 12.1L12.6 11.4L16 3Z" stroke="#FFF49A" strokeWidth="2.4" strokeLinejoin="round" fill="rgba(255,240,120,0.14)" />
          </svg>
          <svg width="24" height="24" viewBox="0 0 32 32" fill="none" className="drop-shadow-[0_0_10px_rgba(255,102,196,0.95)]">
            <path d="M16 3L19.4 11.4L28.5 12.1L21.6 18L23.7 26.9L16 22.1L8.3 26.9L10.4 18L3.5 12.1L12.6 11.4L16 3Z" stroke="#FF7AD1" strokeWidth="2.4" strokeLinejoin="round" fill="rgba(255,110,200,0.12)" />
          </svg>
        </div>
        <div className="fixed right-5 top-20 hidden flex-col items-center gap-12 xl:flex">
          <svg width="34" height="44" viewBox="0 0 34 44" fill="none" className="drop-shadow-[0_0_10px_rgba(255,234,102,0.95)]">
            <path d="M25 3L7 22H17L10 41L29 19H19L25 3Z" stroke="#FFF49A" strokeWidth="2.6" strokeLinejoin="round" fill="rgba(255,240,120,0.18)" />
          </svg>
          <svg width="32" height="32" viewBox="0 0 32 32" fill="none" className="drop-shadow-[0_0_10px_rgba(255,102,196,0.95)]">
            <path d="M16 3L19.4 11.4L28.5 12.1L21.6 18L23.7 26.9L16 22.1L8.3 26.9L10.4 18L3.5 12.1L12.6 11.4L16 3Z" stroke="#FF7AD1" strokeWidth="2.4" strokeLinejoin="round" fill="rgba(255,110,200,0.14)" />
          </svg>
          <svg width="36" height="48" viewBox="0 0 34 48" fill="none" className="drop-shadow-[0_0_10px_rgba(255,234,102,0.95)]">
            <path d="M23 3L6 25H16L11 45L28 21H18L23 3Z" stroke="#FFF49A" strokeWidth="2.6" strokeLinejoin="round" fill="rgba(255,240,120,0.16)" />
          </svg>
        </div>
      </div>

      {/* ================= TOP HEADER BAR ================= */}
      <header className="relative z-20 mx-auto mb-3 flex w-full max-w-[1360px] items-center justify-between gap-3">
        <button
          type="button"
          onClick={() => navigate('/')}
          className="flex items-center gap-2.5 text-left transition hover:brightness-110"
        >
          <img
            src={mascots.hostLogoCat}
            alt="Thử Tài Mạo Hiểm"
            className="h-auto w-[46px] shrink-0 drop-shadow-[0_3px_6px_rgba(0,0,0,0.55)] sm:w-[54px]"
          />
          <span className="font-display text-[22px] font-extrabold tracking-wide text-white drop-shadow-[0_2px_6px_rgba(0,0,0,0.75)] sm:text-[26px]">
            Thử Tài Mạo Hiểm
          </span>
        </button>

        <button
          type="button"
          onClick={() => navigate('/')}
          className="inline-flex items-center gap-2.5 rounded-full border-[2.5px] border-[#f2cf7e] px-5 py-2 font-display text-[17px] font-extrabold text-white transition hover:-translate-y-0.5 hover:brightness-110 sm:px-7 sm:py-2.5 sm:text-[20px]"
          style={{
            background: 'linear-gradient(180deg, #4b4d9e 0%, #31307a 52%, #211f59 100%)',
            boxShadow: '0 0 18px rgba(242,207,126,0.38), inset 0 2px 3px rgba(255,255,255,0.3), 0 6px 14px rgba(0,0,0,0.45)',
          }}
        >
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#ffffff" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round">
            <line x1="19" y1="12" x2="5" y2="12" />
            <polyline points="12 19 5 12 12 5" />
          </svg>
          <span>Quay lại</span>
        </button>
      </header>

      {/* ================= CENTER STAGE + FLANKING 2K MASCOTS ================= */}
      <div className="relative z-10 mx-auto flex w-full max-w-[1360px] flex-1 items-center justify-center">
        {/* Left Mascot: Safari Explorer Cat */}
        <img
          src={mascots.hostCatExplorer}
          alt="Mèo thám hiểm"
          className="pointer-events-none fixed bottom-2 left-2 z-20 hidden h-auto w-[180px] drop-shadow-[0_10px_18px_rgba(0,0,0,0.65)] xl:block 2xl:left-6 2xl:w-[225px]"
        />

        {/* Right Mascot: Cool Purple Biker Cat */}
        <img
          src={mascots.hostCatCool}
          alt="Mèo chủ phòng cực ngầu"
          className="pointer-events-none fixed bottom-1 right-2 z-20 hidden h-auto w-[188px] drop-shadow-[0_10px_20px_rgba(0,0,0,0.68)] xl:block 2xl:right-6 2xl:w-[235px]"
        />

        {/* ================= MAIN GLOWING CREAM-GOLD CONFIG CARD ================= */}
        <main
          className="relative w-full max-w-[940px] rounded-[28px] border-[3.5px] border-[#ffe394] px-4 pb-5 pt-3 text-[#2a1a0e] sm:px-6 sm:pb-6 sm:pt-4"
          style={{
            background: 'linear-gradient(180deg, #fff8e2 0%, #fcecc4 52%, #f9e3b2 100%)',
            boxShadow:
              '0 0 32px rgba(255,222,120,0.58), 0 0 10px rgba(255,248,200,0.85), inset 0 2px 6px rgba(255,255,255,0.9), 0 18px 42px rgba(6,3,24,0.62)',
          }}
        >
          {/* Decorative corner sparkles */}
          <svg className="pointer-events-none absolute left-5 top-4 opacity-90" width="38" height="38" viewBox="0 0 40 40" fill="none" aria-hidden="true">
            <path d="M18 3L21 14L32 17L21 20L18 31L15 20L4 17L15 14L18 3Z" fill="#FFE27A" stroke="#C2831A" strokeWidth="1.4" />
            <path d="M31 24L32.5 29L37.5 30.5L32.5 32L31 37L29.5 32L24.5 30.5L29.5 29L31 24Z" fill="#FFE99A" stroke="#C2831A" strokeWidth="1.1" />
          </svg>
          <svg className="pointer-events-none absolute right-5 top-4 opacity-90" width="38" height="38" viewBox="0 0 40 40" fill="none" aria-hidden="true">
            <path d="M22 3L25 14L36 17L25 20L22 31L19 20L8 17L19 14L22 3Z" fill="#FFE27A" stroke="#C2831A" strokeWidth="1.4" />
            <path d="M9 24L10.5 29L15.5 30.5L10.5 32L9 37L7.5 32L2.5 30.5L7.5 29L9 24Z" fill="#FFE99A" stroke="#C2831A" strokeWidth="1.1" />
          </svg>

          {/* Crown + Title */}
          <div className="mb-3 flex flex-col items-center text-center">
            <img
              src={mascots.hostCrown}
              alt="Vương miện chủ phòng"
              className="mb-0.5 h-auto w-[62px] drop-shadow-[0_3px_5px_rgba(145,88,12,0.38)] sm:w-[74px]"
            />
            <h1
              className="font-display text-[21px] font-extrabold leading-tight tracking-wide text-[#252b6e] sm:text-[29px]"
              style={{
                WebkitTextStroke: '4px #ffffff',
                paintOrder: 'stroke fill',
                textShadow: '0 3px 6px rgba(37,43,110,0.28)',
              }}
            >
              TẠO PHÒNG MỚI - Cấu hình game cho chủ phòng
            </h1>
          </div>

          {error ? (
            <div className="mb-3">
              <Banner tone="bad" text={error} />
            </div>
          ) : null}

          {/* ================= TOP 2-COLUMN SECTION ================= */}
          <section className="grid grid-cols-1 gap-3.5 md:grid-cols-2">
            {/* 1. CẤU HÌNH PHÒNG */}
            <div className="flex flex-col justify-between rounded-[16px] border-[1.8px] border-[#cfa357] bg-[#fff5d9]/80 px-4 py-3 shadow-[inset_0_1px_2px_rgba(255,255,255,0.85)]">
              <div className="mb-2 flex items-center justify-between">
                <h2 className="font-display text-[17px] font-extrabold tracking-wide text-[#1f140a] sm:text-[18.5px]">
                  1. CẤU HÌNH PHÒNG
                </h2>
                <svg width="24" height="24" viewBox="0 0 24 24" fill="#F8BC45" stroke="#5C330D" strokeWidth="1.7" strokeLinejoin="round">
                  <path d="M12 15.2a3.2 3.2 0 1 0 0-6.4 3.2 3.2 0 0 0 0 6.4z" />
                  <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09a1.65 1.65 0 0 0-1-1.51 1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09a1.65 1.65 0 0 0 1.51-1 1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33h.08a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82v.08a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z" />
                </svg>
              </div>

              <div className="flex flex-col gap-2.5">
                {/* Tên phòng */}
                <div>
                  <label htmlFor="hostRoomName" className="mb-0.5 block text-[13.5px] font-extrabold text-[#2a190c]">
                    Tên phòng
                  </label>
                  <input
                    id="hostRoomName"
                    type="text"
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="Room Name"
                    className="h-[36px] w-full rounded-[9px] border-[1.5px] border-[#b8976a] bg-[#f8ebd0] px-3 text-[14px] font-bold text-[#2b1a0c] outline-none placeholder:font-semibold placeholder:text-[#78614a] focus:border-[#d4891c] focus:bg-[#fffaf0]"
                  />
                </div>

                {/* Chế độ chơi: TEAM | Single Player */}
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-[13.5px] font-extrabold text-[#2a190c]">Chế độ chơi:</span>
                  <div className="flex flex-1 items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setMode('TEAM')}
                      className={`h-[33px] min-w-[92px] rounded-[9px] border-[1.5px] px-4 font-display text-[14.5px] font-extrabold transition ${
                        mode === 'TEAM'
                          ? 'border-[#b97710] text-white shadow-[0_2px_0_#9e6108,inset_0_1px_2px_rgba(255,255,255,0.75)]'
                          : 'border-[#bfa175] bg-[#fff9eb] text-[#3a2614] hover:bg-[#fff2d2]'
                      }`}
                      style={
                        mode === 'TEAM'
                          ? {
                              background: 'linear-gradient(180deg, #ffe975 0%, #f7be2e 65%, #e59d14 100%)',
                              WebkitTextStroke: '1px #704104',
                              paintOrder: 'stroke fill',
                            }
                          : undefined
                      }
                    >
                      TEAM
                    </button>

                    <button
                      type="button"
                      onClick={() => setMode('SINGLE')}
                      className={`h-[33px] flex-1 rounded-[9px] border-[1.5px] px-3 font-display text-[14px] font-extrabold transition ${
                        mode === 'SINGLE'
                          ? 'border-[#b97710] text-white shadow-[0_2px_0_#9e6108,inset_0_1px_2px_rgba(255,255,255,0.75)]'
                          : 'border-[#bfa175] bg-[#fff9eb] text-[#2a1a0e] hover:bg-[#fff2d2]'
                      }`}
                      style={
                        mode === 'SINGLE'
                          ? {
                              background: 'linear-gradient(180deg, #ffe975 0%, #f7be2e 65%, #e59d14 100%)',
                              WebkitTextStroke: '1px #704104',
                              paintOrder: 'stroke fill',
                            }
                          : undefined
                      }
                    >
                      Single Player
                    </button>
                  </div>
                </div>

                {/* Dynamic Slider */}
                <div>
                  <label htmlFor="hostCountSlider" className="mb-1 block text-[13.5px] font-extrabold text-[#2a190c]">
                    {mode === 'TEAM'
                      ? `Số team có thể tham gia: ${teamCount} team`
                      : `Số người chơi có thể tham gia: ${singlePlayers} người`}
                  </label>
                  <input
                    id="hostCountSlider"
                    type="range"
                    min={sliderMin}
                    max={sliderMax}
                    value={sliderVal}
                    onChange={(e) => {
                      const v = Number(e.target.value)
                      if (mode === 'TEAM') setTeamCount(v)
                      else setSinglePlayers(v)
                    }}
                    className="host-range-slider h-[9px] w-full cursor-pointer appearance-none rounded-full border border-[#8f6734] outline-none"
                    style={{
                      background: `linear-gradient(90deg, #f3a42e 0%, #ffd55e ${sliderPct}%, #9d9488 ${sliderPct}%, #9d9488 100%)`,
                    }}
                  />
                  <div className="mt-0.5 flex justify-between text-[11.5px] font-extrabold text-[#5c432b]">
                    <span>{sliderMin}</span>
                    <span>{sliderMax}</span>
                  </div>
                </div>

                {/* Thời gian mỗi câu */}
                <div>
                  <label htmlFor="hostSeconds" className="mb-0.5 block text-[13.5px] font-extrabold text-[#2a190c]">
                    Thời gian mỗi câu:
                  </label>
                  <select
                    id="hostSeconds"
                    value={seconds}
                    onChange={(e) => setSeconds(Number(e.target.value))}
                    className="h-[34px] w-full cursor-pointer rounded-[9px] border-[1.5px] border-[#b8976a] bg-[#fff9eb] px-3 text-[14px] font-extrabold text-[#22150a] outline-none focus:border-[#d4891c]"
                  >
                    {[15, 30, 45, 60].map((n) => (
                      <option key={n} value={n}>
                        {n} giây
                      </option>
                    ))}
                  </select>
                  <div className="mt-0.5 text-[11.5px] font-bold text-[#6c533b]">15 / 30 / 45 / 60 giây</div>
                </div>
              </div>
            </div>

            {/* 2. CẤU HÌNH CÂU HỎI */}
            <div className="flex flex-col justify-between rounded-[16px] border-[1.8px] border-[#cfa357] bg-[#fff5d9]/80 px-4 py-3 shadow-[inset_0_1px_2px_rgba(255,255,255,0.85)]">
              <div className="mb-2 flex items-center justify-between">
                <h2 className="font-display text-[17px] font-extrabold tracking-wide text-[#1f140a] sm:text-[18.5px]">
                  2. CẤU HÌNH CÂU HỎI
                </h2>
                <button
                  type="button"
                  onClick={() => setPasteOpen(true)}
                  title="Dán hoặc tải JSON mẫu"
                  className="inline-flex h-7 w-7 items-center justify-center rounded-lg text-[#7c4d0e] transition hover:bg-[#f0cf7b]/40"
                >
                  <svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
                    <polyline points="7 10 12 15 17 10" />
                    <line x1="12" y1="15" x2="12" y2="3" />
                  </svg>
                </button>
              </div>

              <div
                onDragOver={(e) => {
                  e.preventDefault()
                  setDragOver(true)
                }}
                onDragLeave={() => setDragOver(false)}
                onDrop={(e) => {
                  e.preventDefault()
                  setDragOver(false)
                  const file = e.dataTransfer.files?.[0]
                  if (file) void acceptFile(file)
                }}
                className={`relative flex flex-1 flex-col items-center justify-center rounded-[15px] border-[2.2px] border-dashed px-3 py-3.5 text-center transition ${
                  dragOver
                    ? 'scale-[1.01] border-[#385cd6] bg-[#fff3c4]'
                    : 'border-[#3e4a8a] bg-[#fffaf0]/65'
                }`}
              >
                {/* Sparkles inside dropzone */}
                <svg className="pointer-events-none absolute left-4 top-3 opacity-80" width="24" height="24" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                  <path d="M12 2L14 9L21 11L14 13L12 20L10 13L3 11L10 9L12 2Z" fill="#FFE073" stroke="#C2831A" strokeWidth="1.1" />
                </svg>
                <svg className="pointer-events-none absolute right-4 top-5 opacity-75" width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                  <path d="M12 2L14 9L21 11L14 13L12 20L10 13L3 11L10 9L12 2Z" fill="#FFE073" stroke="#C2831A" strokeWidth="1.1" />
                </svg>

                <div className="mb-0.5 font-mono text-[32px] font-black leading-none tracking-tight text-[#2d3b7d]">
                  {'{ }'}
                </div>
                <div className="text-[15.5px] font-extrabold text-[#1f1308]">Nhập câu hỏi từ file JSON</div>
                <div className="mb-2 text-[12.5px] font-bold text-[#5a432d]">Kéo thả file .json vào đây hoặc</div>

                <input
                  ref={fileRef}
                  type="file"
                  accept=".json,application/json"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0]
                    if (f) void acceptFile(f)
                    e.target.value = ''
                  }}
                />
                <button
                  type="button"
                  onClick={() => fileRef.current?.click()}
                  className="inline-flex items-center justify-center gap-2 rounded-[11px] border-2 border-[#274099] px-6 py-2 font-display text-[15px] font-extrabold tracking-wide text-white transition hover:-translate-y-0.5 hover:brightness-105 active:translate-y-0.5"
                  style={{
                    background: 'linear-gradient(180deg, #5e86f7 0%, #4064dc 56%, #2f4ec0 100%)',
                    boxShadow: '0 4px 0 #21368c, 0 6px 12px rgba(32,48,128,0.32), inset 0 1px 2px rgba(255,255,255,0.55)',
                  }}
                >
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none">
                    <rect x="2" y="2" width="20" height="20" rx="5" fill="#ffffff" />
                    <path d="M12 16V8M12 8L8.5 11.5M12 8L15.5 11.5" stroke="#3152C7" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                  <span>CHỌN FILE JSON</span>
                </button>
              </div>

              <div className="mt-2.5 flex justify-center">
                {importErrors.length > 0 ? (
                  <div className="rounded-full border border-[#df8282] bg-[#fde2e2] px-4 py-1 text-[12.5px] font-extrabold text-[#7a1f1f]">
                    {importErrors[0]}
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setPasteOpen(true)}
                    className="inline-flex items-center gap-2 rounded-full border-[1.5px] border-[#78b865] bg-[#d6f0c4] px-4 py-1 text-[13.5px] font-extrabold text-[#1d4a1e] transition hover:brightness-95"
                  >
                    <svg width="18" height="18" viewBox="0 0 24 24" fill="none">
                      <circle cx="12" cy="12" r="10" fill="#ffffff" stroke="#38A348" strokeWidth="2" />
                      <polyline points="7.5 12.5 10.7 15.5 16.8 9" stroke="#288F38" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
                    </svg>
                    <span>Đã tải: {loadedCount} câu hỏi</span>
                  </button>
                )}
              </div>
            </div>
          </section>

          {/* ================= 3. XEM TRƯỚC PHÒNG ================= */}
          <section className="mt-3.5 border-t border-[#d8b16a]/70 pt-2.5">
            <div className="mb-2.5 flex items-center justify-center gap-2">
              <h2 className="font-display text-[19px] font-extrabold tracking-wide text-[#1f1308] sm:text-[21px]">
                3. XEM TRƯỚC PHÒNG
              </h2>
              <svg width="24" height="18" viewBox="0 0 24 18" fill="none" stroke="#1f1308" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round">
                <path d="M1.5 9C4 4.2 7.8 2 12 2C16.2 2 20 4.2 22.5 9C20 13.8 16.2 16 12 16C7.8 16 4 13.8 1.5 9Z" fill="#fffdf5" />
                <circle cx="12" cy="9" r="3" fill="#1f1308" />
              </svg>
            </div>

            {/* Dynamic Team Shield Grid OR Single Player Banner */}
            {mode === 'TEAM' ? (
              <div
                className={`grid gap-2.5 ${
                  teamCount <= 4
                    ? 'grid-cols-2 sm:grid-cols-4'
                    : teamCount <= 6
                      ? 'grid-cols-2 sm:grid-cols-3 md:grid-cols-6'
                      : 'grid-cols-2 sm:grid-cols-4 md:grid-cols-5'
                }`}
              >
                {Array.from({ length: teamCount }, (_, idx) => {
                  const t = TEAM_THEMES[idx % TEAM_THEMES.length]
                  return (
                    <div key={idx} className="flex flex-col items-center">
                      <div
                        className="flex w-full flex-col items-center justify-center gap-1 rounded-[16px] border-2 px-2 py-3 text-center transition hover:-translate-y-0.5"
                        style={{
                          background: t.grad,
                          borderColor: t.border,
                          boxShadow: `0 4px 0 ${t.shadow}, inset 0 2px 4px rgba(255,255,255,0.45)`,
                        }}
                      >
                        <TeamShieldSvg theme={t} />
                        <span
                          className="font-display text-[17px] font-extrabold leading-none tracking-wide text-white sm:text-[18.5px]"
                          style={{
                            WebkitTextStroke: '3px #1b1628',
                            paintOrder: 'stroke fill',
                            textShadow: '0 2px 3px rgba(0,0,0,0.4)',
                          }}
                        >
                          TEAM {idx + 1}
                        </span>
                      </div>
                      <span className="mt-1 text-[12px] font-extrabold text-[#4b3520]">5 người</span>
                    </div>
                  )
                })}
              </div>
            ) : (
              <div className="flex flex-wrap items-center justify-center gap-3 rounded-[16px] border-2 border-[#d4a44e] bg-gradient-to-r from-[#fff3cc] via-[#ffe8a6] to-[#fff3cc] px-4 py-4 text-center shadow-[inset_0_1px_4px_rgba(255,255,255,0.9)]">
                <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-b from-[#6ea6ff] to-[#3460cc] text-white shadow-[0_3px_0_#1e3c88]">
                  <svg width="26" height="26" viewBox="0 0 24 24" fill="currentColor">
                    <path d="M12 12a5 5 0 1 0-5-5 5 5 0 0 0 5 5zm0 2c-4.4 0-8 2.2-8 5v1h16v-1c0-2.8-3.6-5-8-5z" />
                  </svg>
                </div>
                <div className="text-left">
                  <div className="font-display text-[18px] font-extrabold text-[#252b6e]">
                    Chế độ Single Player (Thi đấu cá nhân)
                  </div>
                  <div className="text-[13px] font-bold text-[#5a3f22]">
                    Tối đa {singlePlayers} người chơi tham gia độc lập • Bảng xếp hạng cá nhân trực tiếp
                  </div>
                </div>
              </div>
            )}

            {/* 4 White Pill Info Chips */}
            <div className="mt-3 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
              <div className="flex items-center justify-center gap-2 rounded-[11px] border border-[#c9b086] bg-white/95 px-3 py-2 text-[13.5px] font-extrabold text-[#1e150e] shadow-[0_2px_6px_rgba(80,50,10,0.08)]">
                <svg width="20" height="20" viewBox="0 0 24 24" fill="#313966">
                  <path d="M16 11c1.66 0 2.99-1.34 2.99-3S17.66 5 16 5s-3 1.34-3 3 1.34 3 3 3zm-8 0c1.66 0 2.99-1.34 2.99-3S9.66 5 8 5 5 6.34 5 8s1.34 3 3 3zm0 2c-2.33 0-7 1.17-7 3.5V19h14v-2.5c0-2.33-4.67-3.5-7-3.5zm8 0c-.29 0-.62.02-.97.05 1.16.84 1.97 1.97 1.97 3.45V19h6v-2.5c0-2.33-4.67-3.5-7-3.5z" />
                </svg>
                <span>{mode === 'TEAM' ? `Tổng team: ${teamCount}` : 'Chế độ: Cá nhân'}</span>
              </div>

              <div className="flex items-center justify-center gap-2 rounded-[11px] border border-[#c9b086] bg-white/95 px-3 py-2 text-[13.5px] font-extrabold text-[#1e150e] shadow-[0_2px_6px_rgba(80,50,10,0.08)]">
                <svg width="20" height="20" viewBox="0 0 24 24" fill="#313966">
                  <path d="M12 12a4.5 4.5 0 1 0-4.5-4.5A4.5 4.5 0 0 0 12 12zm0 2c-3.87 0-7 1.94-7 4.33V20h14v-1.67C19 15.94 15.87 14 12 14z" />
                </svg>
                <span>Tổng người: {totalPlayers}</span>
              </div>

              <button
                type="button"
                onClick={() => setRounds((r) => (r === 3 ? 5 : r === 5 ? 8 : r === 8 ? 10 : 3))}
                title="Nhấn để đổi số vòng chơi (3 / 5 / 8 / 10)"
                className="flex items-center justify-center gap-2 rounded-[11px] border border-[#c9b086] bg-white/95 px-3 py-2 text-[13.5px] font-extrabold text-[#1e150e] shadow-[0_2px_6px_rgba(80,50,10,0.08)] transition hover:border-[#d4891c] hover:bg-[#fffaf0]"
              >
                <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="#313966" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M21 12a9 9 0 1 1-2.64-6.36" />
                  <polyline points="21 3 21 9 15 9" />
                </svg>
                <span>Số vòng: {rounds}</span>
              </button>

              <button
                type="button"
                onClick={() => void copyPreviewCode()}
                title="Sao chép mã phòng"
                className="flex items-center justify-center gap-1.5 rounded-[11px] border border-[#c9b086] bg-white/95 px-2.5 py-2 text-[13.5px] font-extrabold text-[#1e150e] shadow-[0_2px_6px_rgba(80,50,10,0.08)] transition hover:border-[#d4891c] hover:bg-[#fffaf0]"
              >
                <svg width="18" height="18" viewBox="0 0 24 24" fill="#313966" className="shrink-0">
                  <path d="M12.65 10A6 6 0 1 0 7 18a5.97 5.97 0 0 0 5.65-4H17v4h4v-4h2v-4H12.65zM7 14a2 2 0 1 1 0-4 2 2 0 0 1 0 4z" />
                </svg>
                <span className="truncate">Mã phòng: {previewCode}</span>
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#313966" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" className="shrink-0">
                  <rect x="9" y="9" width="11" height="12" rx="2" />
                  <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
                </svg>
              </button>
            </div>
          </section>

          {/* ================= BOTTOM READINESS BAR + 3D ACTION BUTTONS ================= */}
          <section className="mt-3.5 rounded-[16px] border border-[#d6b26f] bg-[#fff5d8]/75 px-3.5 py-3">
            <div className="mb-3 flex items-center gap-3">
              <span className="shrink-0 text-[14px] font-extrabold text-[#1e1309]">Phòng đã sẵn sàng</span>
              <div className="h-[13px] flex-1 overflow-hidden rounded-full border border-[#8c7b5c] bg-[#e5d8bc] p-[1px]">
                <div
                  className="h-full rounded-full transition-all duration-300"
                  style={{
                    width: `${readyPct}%`,
                    background: 'linear-gradient(90deg, #3ac959 0%, #71d95d 62%, #f5b93b 100%)',
                  }}
                />
              </div>
              <span className="shrink-0 font-display text-[15px] font-extrabold text-[#1e1309]">{readyPct}%</span>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2.5">
              {/* RESET CẤU HÌNH */}
              <button
                type="button"
                onClick={resetConfig}
                className="inline-flex h-[44px] items-center justify-center gap-2 rounded-[12px] border-[1.8px] border-[#78808c] px-4 font-display text-[15px] font-extrabold text-[#1f242d] transition hover:-translate-y-0.5 hover:brightness-105 active:translate-y-0.5"
                style={{
                  background: 'linear-gradient(180deg, #eff2f5 0%, #d4dae2 55%, #b8c0cb 100%)',
                  boxShadow: '0 3px 0 #7b8491, inset 0 1px 2px rgba(255,255,255,0.85)',
                }}
              >
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#1f242d" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M3 12a9 9 0 1 0 3-6.7L3 8" />
                  <polyline points="3 3 3 8 8 8" />
                </svg>
                <span>RESET CẤU HÌNH</span>
              </button>

              <div className="flex flex-wrap items-center gap-2.5">
                {/* TẠO PHÒNG */}
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void submit(false)}
                  className="inline-flex h-[46px] min-w-[168px] items-center justify-center gap-2 rounded-[13px] border-2 border-[#a84d0a] px-5 font-display text-[18px] font-extrabold tracking-wide text-white transition hover:-translate-y-0.5 hover:brightness-105 active:translate-y-0.5 disabled:opacity-60"
                  style={{
                    background: 'linear-gradient(180deg, #ffc45e 0%, #f7922c 56%, #df6f15 100%)',
                    boxShadow: '0 4px 0 #9c4506, inset 0 2px 3px rgba(255,255,255,0.65)',
                    WebkitTextStroke: '1px #6e3003',
                    paintOrder: 'stroke fill',
                  }}
                >
                  <svg width="21" height="21" viewBox="0 0 24 24" fill="none">
                    <circle cx="12" cy="12" r="10" fill="#ffffff" />
                    <path d="M12 7v10M7 12h10" stroke="#DF6F15" strokeWidth="3.2" strokeLinecap="round" />
                  </svg>
                  <span>{busy ? 'ĐANG TẠO...' : 'TẠO PHÒNG'}</span>
                </button>

                {/* Bắt đầu ngay */}
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void submit(true)}
                  className="inline-flex h-[46px] min-w-[186px] items-center justify-center gap-2 rounded-[13px] border-2 border-[#166e2c] px-6 font-display text-[18.5px] font-extrabold tracking-wide text-white transition hover:-translate-y-0.5 hover:brightness-105 active:translate-y-0.5 disabled:opacity-60"
                  style={{
                    background: 'linear-gradient(180deg, #69e37c 0%, #34bd54 56%, #1f9b3e 100%)',
                    boxShadow: '0 4px 0 #116626, inset 0 2px 3px rgba(255,255,255,0.6)',
                  }}
                >
                  <span>Bắt đầu ngay</span>
                </button>
              </div>
            </div>
          </section>
        </main>
      </div>

      {/* Modal Dán / Tải JSON mẫu */}
      <Modal open={pasteOpen} onClose={() => setPasteOpen(false)} className="max-w-lg">
        <div className="overflow-hidden rounded-[18px] border-[2.5px] border-[#ecc66f] bg-gradient-to-b from-[#fff6df] to-[#f8e5be] text-[#3b2314] shadow-2xl">
          <div className="flex items-center justify-between border-b-2 border-[#d59a32] bg-gradient-to-b from-[#fae08c] to-[#df9f32] px-5 py-2.5">
            <span className="font-display text-[19px] font-extrabold text-[#4a2606]">QUẢN LÝ & DÁN JSON CÂU HỎI</span>
            <button type="button" onClick={() => setPasteOpen(false)} className="font-extrabold text-[#4a2606]">
              ✕
            </button>
          </div>
          <div className="space-y-3 p-4">
            <textarea
              value={pasteValue}
              onChange={(e) => setPasteValue(e.target.value)}
              rows={7}
              placeholder='Dán nội dung JSON bộ câu hỏi tại đây (hoặc nhấn "Tải JSON mẫu")...'
              className="w-full rounded-xl border border-[#bfa177] bg-white/85 p-3 font-mono text-[12.5px] text-[#2b180a] outline-none focus:border-[#d4891c]"
            />
            <div className="flex flex-wrap justify-between gap-2">
              <button
                type="button"
                onClick={downloadSample}
                className="rounded-xl border border-[#b89563] bg-[#f2e0be] px-3.5 py-2 text-[13px] font-extrabold text-[#3d2410] hover:brightness-95"
              >
                ⬇ Tải JSON mẫu
              </button>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setPasteOpen(false)}
                  className="rounded-xl border border-[#b89563] bg-white/70 px-4 py-2 text-[13px] font-extrabold text-[#3d2410]"
                >
                  Đóng
                </button>
                <button
                  type="button"
                  onClick={applyPasted}
                  className="rounded-xl border border-[#1f8a3c] bg-gradient-to-b from-[#5ae075] to-[#27ae4b] px-4 py-2 text-[13px] font-extrabold text-white"
                >
                  Áp dụng JSON
                </button>
              </div>
            </div>
          </div>
        </div>
      </Modal>

      <Toast text={toast} tone="gold" onClose={() => setToast(null)} />
    </div>
  )
}
