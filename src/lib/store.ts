import type { RealtimeChannel } from '@supabase/supabase-js'
import { hasSupabase, supabase } from './supabase'
import type {
  Buffs,
  DrawnCard,
  LogEntry,
  Player,
  QuestionSet,
  Room,
  RoomStatus,
  TurnPhase,
} from './game-types'
import { createShuffledDeck, normalizeBuffs, normalizeDeck, orderedPlayers } from './game-types'
import { randomId } from './random'

export interface RoomSnapshot {
  room: Room
  players: Player[]
  logs: LogEntry[]
}

export type RoomListener = (snap: RoomSnapshot | null) => void

export interface CreateRoomInput {
  code?: string
  title: string
  maxPlayers: number
  teamCount: number
  totalRounds: number
  playByRound?: boolean
  questionsPerRound?: number
  questionSeconds: number
  questions: QuestionSet
}


/**
 * Extracts a clean 4-8 char alphanumeric room code from raw user input or
 * a pasted invite link (e.g. "https://.../ ?room=AB12CD" or "/room/AB12CD").
 */
export function extractRoomCode(raw: string): string {
  const trimmed = raw.trim()
  if (!trimmed) return ''
  const queryMatch = trimmed.match(/[?&]room=([A-Za-z0-9_-]{4,12})/i)
  if (queryMatch) return queryMatch[1].replace(/[^A-Za-z0-9]/g, '').toUpperCase().slice(0, 8)
  const pathMatch = trimmed.match(/\/(?:room|host)\/([A-Za-z0-9_-]{4,12})/i)
  if (pathMatch) return pathMatch[1].replace(/[^A-Za-z0-9]/g, '').toUpperCase().slice(0, 8)
  return trimmed.replace(/[^A-Za-z0-9]/g, '').toUpperCase().slice(0, 8)
}

/** Reliable clipboard copy with textarea fallback for HTTP / mobile Safari. */
export async function copyTextSafe(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text)
      return true
    }
  } catch {
    /* fall through to execCommand fallback */
  }
  try {
    const ta = document.createElement('textarea')
    ta.value = text
    ta.setAttribute('readonly', '')
    ta.style.position = 'fixed'
    ta.style.left = '-9999px'
    document.body.appendChild(ta)
    ta.select()
    const ok = document.execCommand('copy')
    document.body.removeChild(ta)
    return ok
  } catch {
    return false
  }
}

export const PLAYER_ID_KEY = (code: string) => `ttmh:player:${code.toUpperCase()}`
export const HOST_TOKEN_KEY = (code: string) => `ttmh:host:${code.toUpperCase()}`
export const LAST_ROOM_KEY = 'ttmh:last-room'
export const OWNER_ROOMS_KEY = 'ttmh:owner-rooms'

/* ================================================================== *
 * Local emulator
 * Without Supabase env vars the app still runs end-to-end: tables live in
 * localStorage and every writer re-reads before writing (same read-modify-
 * write ordering as the SQL conditional updates).
 * ================================================================== */

const LOCAL_ROOMS = 'ttmh:local:rooms'
const LOCAL_PLAYERS = 'ttmh:local:players'
const LOCAL_LOGS = 'ttmh:local:logs'

const readLocal = <T,>(key: string): T[] => {
  try {
    const raw = JSON.parse(localStorage.getItem(key) ?? '[]')
    return Array.isArray(raw) ? (raw as T[]) : []
  } catch {
    return []
  }
}
const writeLocal = (key: string, rows: unknown[]) => {
  try {
    localStorage.setItem(key, JSON.stringify(rows))
  } catch {
    /* storage may be full/blocked */
  }
}

const localListeners = new Set<() => void>()

const localEmit = () => localListeners.forEach((fn) => fn())

if (typeof window !== 'undefined') {
  window.addEventListener('storage', (event) => {
    if (event.key === LOCAL_ROOMS || event.key === LOCAL_PLAYERS || event.key === LOCAL_LOGS) localEmit()
  })
}

/* ================================================================== *
 * Row mappers
 * ================================================================== */

const hydrateRoom = (row: Record<string, unknown>): Room => {
  const r = row as unknown as Room
  return {
    ...r,
    opened_tiles: Array.isArray(r.opened_tiles) ? r.opened_tiles.map(Number) : [],
    questions_json: (r.questions_json ?? { title: '', questions: [] }) as QuestionSet,
    status: (r.status ?? 'waiting') as RoomStatus,
    turn_phase: (r.turn_phase ?? 'selecting_tile') as TurnPhase,
    turns_completed: Number(r.turns_completed ?? 0),
    deck: normalizeDeck(r.deck),
  }
}

const hydratePlayer = (row: Record<string, unknown>): Player => {
  const p = row as unknown as Player
  return {
    ...p,
    score: Number(p.score ?? 0),
    turn_order: Number(p.turn_order ?? 0),
    buffs: normalizeBuffs(p.buffs),
    is_online: Boolean(p.is_online ?? true),
  }
}

const hydrateLog = (row: Record<string, unknown>): LogEntry => row as unknown as LogEntry

/* ================================================================== *
 * Rooms
 * ================================================================== */

export async function findRoomByCode(code: string): Promise<Room | null> {
  const normalized = code.trim().toUpperCase()
  if (!normalized) return null
  if (hasSupabase && supabase) {
    const { data, error } = await supabase.from('rooms').select('*').eq('code', normalized).maybeSingle()
    if (error) throw new Error(error.message)
    return data ? hydrateRoom(data) : null
  }
  const rooms = readLocal<Record<string, unknown>>(LOCAL_ROOMS)
  const row = rooms.find((r) => String(r.code).toUpperCase() === normalized)
  return row ? hydrateRoom(row) : null
}

export async function fetchRoom(roomId: string): Promise<Room | null> {
  if (hasSupabase && supabase) {
    const { data } = await supabase.from('rooms').select('*').eq('id', roomId).maybeSingle()
    return data ? hydrateRoom(data) : null
  }
  const row = readLocal<Record<string, unknown>>(LOCAL_ROOMS).find((r) => r.id === roomId)
  return row ? hydrateRoom(row) : null
}

async function uniqueCode(preferred?: string): Promise<string> {
  const cleaned = preferred ? extractRoomCode(preferred) : ''
  if (cleaned.length >= 4 && !(await findRoomByCode(cleaned))) {
    return cleaned
  }
  const { generateRoomCode } = await import('./random')
  for (let i = 0; i < 15; i += 1) {
    const code = generateRoomCode(6)
    if (!(await findRoomByCode(code))) return code
  }
  return generateRoomCode(6)
}

export async function createRoom(input: CreateRoomInput): Promise<{ room: Room; ownerToken: string }> {
  const code = await uniqueCode(input.code)
  const ownerToken = `${randomId(24)}`
  const row = {
    code,
    title: input.title.trim() || 'Thử tài mạo hiểm',
    owner_token: ownerToken,
    status: 'waiting' as RoomStatus,
    current_turn_player_id: null,
    active_tile_id: null,
    turn_phase: 'selecting_tile' as TurnPhase,
    pending_default_points: 0,
    questions_json: {
      ...input.questions,
      playByRound: input.playByRound ?? input.totalRounds > 0,
      questionsPerRound: input.playByRound === false ? 0 : (input.questionsPerRound ?? input.questions.questionsPerRound ?? 0),
    },
    opened_tiles: [] as number[],
    max_players: input.maxPlayers,
    team_count: input.teamCount,
    total_rounds: input.totalRounds,
    question_seconds: input.questionSeconds,
    correct_index: null,
    last_choice: null,
    doubled_for_player: null,
    extra_turn_player_id: null,
    turn_number: 0,
    turns_completed: 0,
    deck: createShuffledDeck(),
    last_card: null,
    run_points: 0,
    notice_text: null,
    notice_tone: null,
    notice_at: null,
    turn_started_at: new Date().toISOString(),
    reveal_at: null,
  }

  if (hasSupabase && supabase) {
    const { data, error } = await supabase.from('rooms').insert(row).select().single()
    if (error) throw new Error(error.message)
    return { room: hydrateRoom(data), ownerToken }
  }

  const full = { ...row, id: randomId(18), created_at: new Date().toISOString() }
  const rooms = readLocal<Record<string, unknown>>(LOCAL_ROOMS)
  rooms.push(full)
  writeLocal(LOCAL_ROOMS, rooms)
  localEmit()
  return { room: hydrateRoom(full), ownerToken }
}

export async function updateRoom(roomId: string, patch: Partial<Room>): Promise<void> {
  if (hasSupabase && supabase) {
    const { error } = await supabase.from('rooms').update(patch).eq('id', roomId)
    if (error) throw new Error(error.message)
    return
  }
  const rooms = readLocal<Record<string, unknown>>(LOCAL_ROOMS)
  const idx = rooms.findIndex((r) => r.id === roomId)
  if (idx === -1) return
  rooms[idx] = { ...rooms[idx], ...(patch as Record<string, unknown>) }
  writeLocal(LOCAL_ROOMS, rooms)
  localEmit()
}

/**
 * Conditional room update — the race-condition guard.
 *
 * The UPDATE only lands when the row still has the expected `turn_number`
 * (and, when given, the expected turn phase / current player). Two clients
 * that click "Rút thẻ" at the same millisecond therefore cannot both win:
 * the loser gets `false` back and its UI rolls back.
 */
export async function commitTurn(
  roomId: string,
  expect: { turn_number: number; turn_phase?: TurnPhase; current_turn_player_id?: string | null },
  patch: Partial<Room>,
): Promise<boolean> {
  if (hasSupabase && supabase) {
    let query = supabase
      .from('rooms')
      .update(patch)
      .eq('id', roomId)
      .eq('turn_number', expect.turn_number)
    if (expect.turn_phase) query = query.eq('turn_phase', expect.turn_phase)
    if (expect.current_turn_player_id !== undefined && expect.current_turn_player_id !== null) {
      query = query.eq('current_turn_player_id', expect.current_turn_player_id)
    }
    const { data, error } = await query.select('id')
    if (error) throw new Error(error.message)
    return Array.isArray(data) && data.length > 0
  }

  const rooms = readLocal<Record<string, unknown>>(LOCAL_ROOMS)
  const idx = rooms.findIndex((r) => r.id === roomId)
  if (idx === -1) return false
  const row = rooms[idx] as unknown as Room
  if (Number(row.turn_number) !== expect.turn_number) return false
  if (expect.turn_phase && row.turn_phase !== expect.turn_phase) return false
  if (expect.current_turn_player_id && row.current_turn_player_id !== expect.current_turn_player_id) return false
  rooms[idx] = { ...rooms[idx], ...(patch as Record<string, unknown>) }
  writeLocal(LOCAL_ROOMS, rooms)
  localEmit()
  return true
}

/* ================================================================== *
 * Players
 * ================================================================== */

export async function fetchPlayers(roomId: string): Promise<Player[]> {
  if (hasSupabase && supabase) {
    const { data, error } = await supabase
      .from('players')
      .select('*')
      .eq('room_id', roomId)
      .order('turn_order', { ascending: true })
    if (error) throw new Error(error.message)
    return (data ?? []).map(hydratePlayer)
  }
  return orderedPlayers(
    readLocal<Record<string, unknown>>(LOCAL_PLAYERS)
      .filter((p) => p.room_id === roomId)
      .map(hydratePlayer),
  )
}

export async function joinRoom(room: Room, name: string): Promise<Player> {
  const trimmed = name.trim().slice(0, 24)
  if (!trimmed) throw new Error('Tên không được để trống')

  const players = await fetchPlayers(room.id)
  const dupe = players.some((p) => p.name.trim().toLowerCase() === trimmed.toLowerCase())
  if (dupe) throw new Error('Tên này đã được sử dụng trong phòng — chọn tên khác nhé!')
  if (room.status === 'finished') throw new Error('Phòng đã kết thúc, không thể tham gia.')
  if (players.length >= room.max_players) throw new Error(`Phòng đã đủ ${room.max_players} người chơi.`)

  const turnOrder = players.length === 0 ? 0 : Math.max(...players.map((p) => p.turn_order)) + 1

  if (hasSupabase && supabase) {
    const { data, error } = await supabase
      .from('players')
      .insert({ room_id: room.id, name: trimmed, score: 0, turn_order: turnOrder, buffs: [], is_online: true })
      .select()
      .single()
    if (error) {
      if (error.code === '23505') throw new Error('Tên này đã được sử dụng trong phòng — chọn tên khác nhé!')
      throw new Error(error.message)
    }
    return hydratePlayer(data)
  }

  const row = {
    id: randomId(18),
    room_id: room.id,
    name: trimmed,
    score: 0,
    turn_order: turnOrder,
    buffs: [] as Buffs,
    is_online: true,
    joined_at: new Date().toISOString(),
  }
  const all = readLocal<Record<string, unknown>>(LOCAL_PLAYERS)
  all.push(row)
  writeLocal(LOCAL_PLAYERS, all)
  localEmit()
  return hydratePlayer(row)
}

export async function updatePlayer(
  playerId: string,
  patch: Partial<Pick<Player, 'score' | 'buffs' | 'is_online' | 'name' | 'turn_order'>>,
): Promise<void> {
  if (hasSupabase && supabase) {
    const { error } = await supabase.from('players').update(patch).eq('id', playerId)
    if (error) throw new Error(error.message)
    return
  }
  const all = readLocal<Record<string, unknown>>(LOCAL_PLAYERS)
  const idx = all.findIndex((p) => p.id === playerId)
  if (idx === -1) return
  all[idx] = { ...all[idx], ...(patch as Record<string, unknown>) }
  writeLocal(LOCAL_PLAYERS, all)
  localEmit()
}

export async function updatePlayers(
  patches: Array<{ id: string; score?: number; buffs?: Buffs; is_online?: boolean }>,
): Promise<void> {
  if (patches.length === 0) return
  if (hasSupabase && supabase) {
    const client = supabase
    const results = await Promise.all(
      patches.map((p) => {
        const body: Record<string, unknown> = {}
        if (p.score !== undefined) body.score = p.score
        if (p.buffs !== undefined) body.buffs = p.buffs
        if (p.is_online !== undefined) body.is_online = p.is_online
        return client.from('players').update(body).eq('id', p.id)
      }),
    )
    const failed = results.find((r) => r.error)
    if (failed?.error) throw new Error(failed.error.message)
    return
  }
  const all = readLocal<Record<string, unknown>>(LOCAL_PLAYERS)
  patches.forEach((patch) => {
    const idx = all.findIndex((p) => p.id === patch.id)
    if (idx === -1) return
    if (patch.score !== undefined) all[idx].score = patch.score
    if (patch.buffs !== undefined) all[idx].buffs = patch.buffs
    if (patch.is_online !== undefined) all[idx].is_online = patch.is_online
  })
  writeLocal(LOCAL_PLAYERS, all)
  localEmit()
}

export async function removePlayer(playerId: string): Promise<void> {
  if (hasSupabase && supabase) {
    await supabase.from('players').delete().eq('id', playerId)
    return
  }
  writeLocal(
    LOCAL_PLAYERS,
    readLocal<Record<string, unknown>>(LOCAL_PLAYERS).filter((p) => p.id !== playerId),
  )
  localEmit()
}

export async function setOnline(playerId: string, online: boolean): Promise<void> {
  try {
    await updatePlayer(playerId, { is_online: online })
  } catch {
    /* best effort */
  }
}

/* ================================================================== *
 * Game log — powers realtime toasts + the host monitor
 * ================================================================== */

export async function addLog(entry: {
  room_id: string
  player_id?: string | null
  player_name?: string | null
  action: string
  message: string
  tone?: 'good' | 'bad' | 'info' | 'gold'
}): Promise<void> {
  const row = {
    room_id: entry.room_id,
    player_id: entry.player_id ?? null,
    player_name: entry.player_name ?? null,
    action: entry.action,
    message: entry.message,
    tone: entry.tone ?? 'info',
  }
  if (hasSupabase && supabase) {
    await supabase.from('game_logs').insert(row)
    return
  }
  const all = readLocal<Record<string, unknown>>(LOCAL_LOGS)
  all.push({ ...row, id: randomId(14), created_at: new Date().toISOString() })
  writeLocal(LOCAL_LOGS, all.slice(-200))
  localEmit()
}

export async function fetchLogs(roomId: string, limit = 12): Promise<LogEntry[]> {
  if (hasSupabase && supabase) {
    const { data } = await supabase
      .from('game_logs')
      .select('*')
      .eq('room_id', roomId)
      .order('created_at', { ascending: false })
      .limit(limit)
    return (data ?? []).map(hydrateLog)
  }
  return readLocal<Record<string, unknown>>(LOCAL_LOGS)
    .filter((l) => l.room_id === roomId)
    .map(hydrateLog)
    .slice(-limit)
    .reverse()
}

/* ================================================================== *
 * Realtime
 * ================================================================== */

export function subscribeRoom(roomId: string, onSnapshot: RoomListener): () => void {
  let cancelled = false

  const push = async () => {
    if (cancelled) return
    try {
      const [room, players, logs] = await Promise.all([
        fetchRoom(roomId),
        fetchPlayers(roomId),
        fetchLogs(roomId),
      ])
      if (!cancelled) onSnapshot(room ? { room, players, logs } : null)
    } catch {
      /* transient network error — the poller retries */
    }
  }

  const client = supabase
  if (hasSupabase && client) {
    let channel: RealtimeChannel | null = client
      .channel(`room:${roomId}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'rooms', filter: `id=eq.${roomId}` }, push)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'players', filter: `room_id=eq.${roomId}` }, push)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'game_logs', filter: `room_id=eq.${roomId}` }, push)
    channel.subscribe((status) => {
      if (status === 'SUBSCRIBED') push()
    })

    // Realtime can drop a frame on flaky classroom wifi — poll as a safety net.
    const poll = window.setInterval(push, 5000)
    push()

    return () => {
      cancelled = true
      window.clearInterval(poll)
      if (channel) void client.removeChannel(channel)
      channel = null
    }
  }

  localListeners.add(push)
  const poll = window.setInterval(push, 1200)
  push()

  return () => {
    cancelled = true
    window.clearInterval(poll)
    localListeners.delete(push)
  }
}

/** Supabase Realtime Presence → accurate online dots even after a hard close. */
export function subscribePresence(
  roomId: string,
  playerId: string,
  onChange: (onlineIds: string[]) => void,
): () => void {
  const client = supabase
  if (!hasSupabase || !client) return () => undefined

  const channel = client.channel(`presence:${roomId}`, { config: { presence: { key: playerId } } })
  const readState = () => {
    const state = channel.presenceState() as Record<string, unknown[]>
    onChange(Object.keys(state))
  }

  channel
    .on('presence', { event: 'sync' }, readState)
    .on('presence', { event: 'join' }, readState)
    .on('presence', { event: 'leave' }, readState)
    .subscribe((status) => {
      if (status === 'SUBSCRIBED') {
        void channel.track({ online_at: new Date().toISOString() })
        readState()
      }
    })

  return () => {
    void client.removeChannel(channel)
  }
}


export interface HostLockController {
  takeover: () => void
  unsubscribe: () => void
}

interface HostPeer {
  tabId: string
  joinedAt: number
  takeoverAt: number
}

function electHostWinner(peers: HostPeer[]): string | null {
  if (peers.length === 0) return null
  const sorted = [...peers].sort((a, b) => {
    if (b.takeoverAt !== a.takeoverAt) return b.takeoverAt - a.takeoverAt
    if (a.joinedAt !== b.joinedAt) return a.joinedAt - b.joinedAt
    return a.tabId.localeCompare(b.tabId)
  })
  return sorted[0].tabId
}

/**
 * Enforces strictly 1 active Host per room at any time using both:
 *  - Supabase Realtime Presence (works across different devices / browsers)
 *  - BroadcastChannel (instant lock between tabs in the same browser / offline mode)
 * First tab wins by default; a blocked tab may explicitly call `takeover()` to claim Host
 * and automatically lock out the previous tab.
 */
export function subscribeHostLock(
  roomId: string,
  tabId: string,
  onLockChange: (lockedByOther: boolean) => void,
): HostLockController {
  let closed = false
  let myState: HostPeer = { tabId, joinedAt: Date.now(), takeoverAt: 0 }
  const localPeers = new Map<string, HostPeer>([[tabId, myState]])
  let supaPeers: HostPeer[] = []

  const recompute = () => {
    if (closed) return
    const merged = new Map<string, HostPeer>()
    for (const peer of localPeers.values()) merged.set(peer.tabId, peer)
    for (const peer of supaPeers) {
      const prev = merged.get(peer.tabId)
      if (!prev || peer.takeoverAt > prev.takeoverAt) merged.set(peer.tabId, peer)
    }
    const winner = electHostWinner(Array.from(merged.values()))
    onLockChange(Boolean(winner && winner !== tabId))
  }

  /* ---- 1. BroadcastChannel for instant same-browser multi-tab enforcement ---- */
  let bc: BroadcastChannel | null = null
  const postBc = (type: string, payload?: HostPeer) => {
    try {
      bc?.postMessage({ type, peer: payload ?? myState })
    } catch {
      /* ignore */
    }
  }
  if (typeof BroadcastChannel !== 'undefined') {
    try {
      bc = new BroadcastChannel(`ttmh:host-lock:${roomId}`)
      bc.onmessage = (ev: MessageEvent) => {
        const msg = ev.data as { type?: string; peer?: HostPeer } | null
        if (!msg?.peer || msg.peer.tabId === tabId) return
        if (msg.type === 'bye') {
          localPeers.delete(msg.peer.tabId)
          recompute()
          return
        }
        localPeers.set(msg.peer.tabId, msg.peer)
        if (msg.type === 'hello') {
          postBc('state', myState)
        }
        recompute()
      }
      postBc('hello', myState)
    } catch {
      bc = null
    }
  }

  /* ---- 2. Supabase Realtime Presence for cross-device enforcement ---- */
  const client = supabase
  let channel: RealtimeChannel | null = null
  if (hasSupabase && client) {
    channel = client.channel(`host-lock:${roomId}`, { config: { presence: { key: tabId } } })
    const readPresence = () => {
      if (!channel) return
      const state = channel.presenceState() as Record<string, Array<Partial<HostPeer>>>
      const list: HostPeer[] = []
      for (const [key, metas] of Object.entries(state)) {
        const latest = metas[metas.length - 1]
        list.push({
          tabId: typeof latest?.tabId === 'string' ? latest.tabId : key,
          joinedAt: typeof latest?.joinedAt === 'number' ? latest.joinedAt : Date.now(),
          takeoverAt: typeof latest?.takeoverAt === 'number' ? latest.takeoverAt : 0,
        })
      }
      supaPeers = list
      recompute()
    }

    channel
      .on('presence', { event: 'sync' }, readPresence)
      .on('presence', { event: 'join' }, readPresence)
      .on('presence', { event: 'leave' }, readPresence)
      .subscribe((status) => {
        if (status === 'SUBSCRIBED' && channel && !closed) {
          void channel.track(myState)
          readPresence()
        }
      })
  }

  const onUnload = () => {
    postBc('bye', myState)
  }
  if (typeof window !== 'undefined') {
    window.addEventListener('beforeunload', onUnload)
  }

  const takeover = () => {
    if (closed) return
    myState = { ...myState, takeoverAt: Date.now() }
    localPeers.set(tabId, myState)
    postBc('takeover', myState)
    if (channel) {
      void channel.track(myState)
    }
    recompute()
  }

  const unsubscribe = () => {
    if (closed) return
    closed = true
    postBc('bye', myState)
    if (typeof window !== 'undefined') {
      window.removeEventListener('beforeunload', onUnload)
    }
    try {
      bc?.close()
    } catch {
      /* ignore */
    }
    bc = null
    if (channel && client) {
      void client.removeChannel(channel)
    }
    channel = null
  }

  return { takeover, unsubscribe }
}

export function trackOwnerRoom(code: string, token: string) {
  try {
    const raw = JSON.parse(localStorage.getItem(OWNER_ROOMS_KEY) ?? '[]') as Array<{ code: string; token: string }>
    const next = raw.filter((r) => r.code !== code)
    next.unshift({ code, token })
    localStorage.setItem(OWNER_ROOMS_KEY, JSON.stringify(next.slice(0, 8)))
  } catch {
    /* ignore */
  }
}

export type { DrawnCard }
