import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { LogEntry, Player, Room } from '../lib/game-types'
import { normalizeBuffs, orderedPlayers } from '../lib/game-types'
import {
  addLog,
  commitTurn,
  fetchPlayers,
  fetchRoom,
  findRoomByCode,
  setOnline,
  subscribePresence,
  subscribeRoom,
  updatePlayers,
  type RoomSnapshot,
} from '../lib/store'
import * as engine from '../lib/game-engine'
import { IllegalMove } from '../lib/game-engine'

export interface GameApi {
  room: Room | null
  players: Player[]
  logs: LogEntry[]
  me: Player | null
  isOwner: boolean
  loading: boolean
  error: string | null
  /** true while a write is in flight — every button is disabled meanwhile */
  busy: boolean
  actionError: string | null
  clearActionError: () => void
  /** run an engine action with optimistic lock + single-flight guard */
  run: (fn: (room: Room, players: Player[]) => engine.EngineResult, opts?: { confirm?: boolean }) => Promise<boolean>
  /** owner-only raw room patch */
  patchRoom: (patch: Partial<Room>) => Promise<void>
  /** engine namespace for callers that need helpers */
  api: typeof engine
}

export function useGame({
  code,
  playerId,
  ownerToken,
}: {
  code: string
  playerId?: string | null
  ownerToken?: string | null
}): GameApi {
  const [snapshot, setSnapshot] = useState<RoomSnapshot | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [actionError, setActionError] = useState<string | null>(null)
  const [onlineIds, setOnlineIds] = useState<string[] | null>(null)

  const busyRef = useRef(false)
  const roomIdRef = useRef<string | null>(null)
  const codeRef = useRef(code)
  codeRef.current = code

  /* ---------- initial load + realtime ---------- */
  useEffect(() => {
    let cancelled = false
    setLoading(true)
    setError(null)
    setSnapshot(null)

    const boot = async () => {
      try {
        const found = await findRoomByCode(code)
        if (cancelled) return
        if (!found) {
          setError('Không tìm thấy phòng này. Kiểm tra lại mã phòng nhé!')
          setLoading(false)
          return
        }
        roomIdRef.current = found.id
        const players = await fetchPlayers(found.id)
        if (cancelled) return
        setSnapshot({ room: found, players, logs: [] })
        setLoading(false)
        unsubscribe = subscribeRoom(found.id, (snap) => {
          if (!snap || cancelled) return
          setSnapshot({
            room: snap.room,
            players: snap.players.map((p) => ({ ...p, buffs: normalizeBuffs(p.buffs) })),
            logs: snap.logs,
          })
        })
      } catch (err) {
        if (cancelled) return
        setError((err as Error).message)
        setLoading(false)
      }
    }

    let unsubscribe: (() => void) | undefined
    void boot()

    return () => {
      cancelled = true
      unsubscribe?.()
    }
  }, [code])

  /* ---------- online presence ---------- */
  useEffect(() => {
    const roomId = snapshot?.room.id
    if (!roomId || !playerId) return
    let cancelled = false
    void setOnline(playerId, true)
    const offline = () => {
      if (!cancelled) void setOnline(playerId, false)
    }
    window.addEventListener('beforeunload', offline)
    return () => {
      cancelled = true
      window.removeEventListener('beforeunload', offline)
      void setOnline(playerId, false)
    }
  }, [snapshot?.room.id, playerId])

  useEffect(() => {
    const roomId = snapshot?.room.id
    if (!roomId || !playerId) return
    return subscribePresence(roomId, playerId, setOnlineIds)
  }, [snapshot?.room.id, playerId])

  const players = useMemo(() => {
    const list = orderedPlayers(snapshot?.players ?? [])
    if (!onlineIds || onlineIds.length === 0) return list
    return list.map((p) => ({ ...p, is_online: p.is_online && onlineIds.includes(p.id) }))
  }, [snapshot?.players, onlineIds])

  const me = useMemo(
    () => (playerId ? players.find((p) => p.id === playerId) ?? null : null),
    [playerId, players],
  )

  const isOwner = useMemo(
    () => Boolean(snapshot?.room.owner_token && ownerToken && snapshot.room.owner_token === ownerToken),
    [snapshot?.room.owner_token, ownerToken],
  )

  /* ---------- write path ---------- */
  const applyLocally = useCallback((result: engine.EngineResult, base: RoomSnapshot) => {
    setSnapshot({
      room: { ...base.room, ...result.room },
      players: base.players.map((p) => {
        const patch = result.players.find((x) => x.id === p.id)
        if (!patch) return p
        return {
          ...p,
          score: patch.score ?? p.score,
          buffs: patch.buffs ? normalizeBuffs(patch.buffs) : p.buffs,
        }
      }),
      logs: result.log
        ? [
            {
              id: `local-${Date.now()}`,
              room_id: base.room.id,
              player_id: null,
              player_name: null,
              action: result.log.action,
              message: result.log.message,
              tone: result.log.tone,
              created_at: new Date().toISOString(),
            },
            ...base.logs,
          ]
        : base.logs,
    })
  }, [])

  const run = useCallback<GameApi['run']>(
    async (fn, opts) => {
      const base = snapshot
      if (!base) return false
      if (busyRef.current) return false // ← double-click / race guard (client side)

      let result: engine.EngineResult
      try {
        result = fn(base.room, base.players)
      } catch (err) {
        setActionError(err instanceof IllegalMove ? err.message : (err as Error).message)
        return false
      }

      busyRef.current = true
      setBusy(true)
      setActionError(null)
      applyLocally(result, base)

      try {
        // ← race guard (server side): the UPDATE only lands when turn_number
        //   and turn_phase are unchanged, so a competing client cannot win.
        const won = await commitTurn(
          base.room.id,
          {
            turn_number: base.room.turn_number,
            turn_phase: base.room.turn_phase,
            current_turn_player_id: base.room.current_turn_player_id,
          },
          result.room,
        )
        if (!won && opts?.confirm !== false) {
          const fresh = await fetchRoom(base.room.id)
          if (fresh) {
            const freshPlayers = await fetchPlayers(base.room.id)
            setSnapshot((prev) => (prev ? { room: fresh, players: freshPlayers, logs: prev.logs } : prev))
          }
          setActionError('Lượt chơi vừa thay đổi ở thiết bị khác — đã cập nhật lại.')
          return false
        }
        if (result.players.length > 0) {
          await updatePlayers(result.players.map((p) => ({ id: p.id, score: p.score, buffs: p.buffs })))
        }
        if (result.log) {
          await addLog({ room_id: base.room.id, action: result.log.action, message: result.log.message, tone: result.log.tone })
        }
        return true
      } catch (err) {
        setActionError((err as Error).message)
        const fresh = await fetchRoom(base.room.id)
        if (fresh) {
          const freshPlayers = await fetchPlayers(base.room.id)
          setSnapshot((prev) => (prev ? { room: fresh, players: freshPlayers, logs: prev.logs } : prev))
        }
        return false
      } finally {
        busyRef.current = false
        setBusy(false)
      }
    },
    [snapshot, applyLocally],
  )

  const patchRoom = useCallback<GameApi['patchRoom']>(
    async (patch) => {
      const base = snapshot
      if (!base) return
      setSnapshot({ ...base, room: { ...base.room, ...patch } })
      await commitTurn(base.room.id, { turn_number: base.room.turn_number }, patch)
    },
    [snapshot],
  )

  const clearActionError = useCallback(() => setActionError(null), [])

  return {
    room: snapshot?.room ?? null,
    players,
    logs: snapshot?.logs ?? [],
    me,
    isOwner,
    loading,
    error,
    busy,
    actionError,
    clearActionError,
    run,
    patchRoom,
    api: engine,
  }
}

export type { Room }
