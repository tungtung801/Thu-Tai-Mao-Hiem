import { HOST_TOKEN_KEY, LAST_ROOM_KEY, PLAYER_ID_KEY } from './store'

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

/** Player session for a room (survives F5). */
export const savePlayerSession = (code: string, playerId: string) => {
  safeSet(PLAYER_ID_KEY(code.toUpperCase()), playerId)
  safeSet(LAST_ROOM_KEY, code.toUpperCase())
}
export const readPlayerSession = (code: string) => safeGet(PLAYER_ID_KEY(code.toUpperCase()))
export const clearPlayerSession = (code: string) => safeRemove(PLAYER_ID_KEY(code.toUpperCase()))

/** Host session — the host token proves ownership of a room. */
export const saveHostSession = (code: string, token: string) => {
  safeSet(HOST_TOKEN_KEY(code.toUpperCase()), token)
  safeSet(LAST_ROOM_KEY, code.toUpperCase())
}
export const readHostSession = (code: string) => safeGet(HOST_TOKEN_KEY(code.toUpperCase()))

export const readLastRoom = () => safeGet(LAST_ROOM_KEY)
