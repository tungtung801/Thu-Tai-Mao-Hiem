import { createClient, type SupabaseClient } from '@supabase/supabase-js'

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined
const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined

/**
 * When VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY are configured the game runs
 * on Supabase (Postgres + Realtime). Without them the app automatically falls
 * back to a local Realtime emulator so the UI stays fully playable (handy for
 * previews and offline demos).
 */
export const hasSupabase = Boolean(url && anonKey)

export const supabase: SupabaseClient | null = hasSupabase
  ? createClient(url as string, anonKey as string, {
      auth: { persistSession: false },
      realtime: { params: { eventsPerSecond: 20 } },
    })
  : null

export const supabaseUrl = url ?? ''
