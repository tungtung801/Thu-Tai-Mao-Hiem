import { HOST_TOKEN_KEY, LAST_ROOM_KEY, PLAYER_ID_KEY } from './store'

const LAST_ROLE_KEY = 'ttmh:last-role'

const safeGet = (key: string) => {
  try {
    return localStorage.getItem(key)
  } catch {
    return null
  }
}
const safeSet = (key: string, value: string) => {
  try {
    localStorage.setItem(key, value)
  } catch {
    /* storage may be blocked — the game still works in the current tab */
  }
}
const safeRemove = (key: string) => {
  try {
    localStorage.removeItem(key)
  } catch {
    /* ignore */
  }
}

/** Player session for a room (survives F5 & accidental Home click). */
export const savePlayerSession = (code: string, playerId: string) => {
  const upper = code.toUpperCase()
  safeSet(PLAYER_ID_KEY(upper), playerId)
  safeSet(LAST_ROOM_KEY, upper)
  safeSet(LAST_ROLE_KEY, 'player')
}
export const readPlayerSession = (code: string) => safeGet(PLAYER_ID_KEY(code.toUpperCase()))
export const clearPlayerSession = (code: string) => safeRemove(PLAYER_ID_KEY(code.toUpperCase()))

/** Host session — the host token proves ownership of a room. */
export const saveHostSession = (code: string, token: string) => {
  const upper = code.toUpperCase()
  safeSet(HOST_TOKEN_KEY(upper), token)
  safeSet(LAST_ROOM_KEY, upper)
  safeSet(LAST_ROLE_KEY, 'host')
}
export const readHostSession = (code: string) => safeGet(HOST_TOKEN_KEY(code.toUpperCase()))
export const clearHostSession = (code: string) => safeRemove(HOST_TOKEN_KEY(code.toUpperCase()))

export const readLastRoom = () => safeGet(LAST_ROOM_KEY)
export const readLastRole = (): 'player' | 'host' | null => {
  const v = safeGet(LAST_ROLE_KEY)
  return v === 'host' || v === 'player' ? v : null
}
export const clearLastRoom = () => {
  safeRemove(LAST_ROOM_KEY)
  safeRemove(LAST_ROLE_KEY)
}
