import { atom, type WritableAtom } from 'nanostores'
import { createMMKV } from 'react-native-mmkv'

import type { Verdict } from '@/features/scan/scan-types'

/**
 * Small persisted stores. MMKV is synchronous, so the background alert task can read and
 * write the same data without React.
 */
export const storage = createMMKV({ id: 'scout-data' })

function persistentAtom<T>(key: string, initial: T): WritableAtom<T> {
  let value = initial
  try {
    const raw = storage.getString(key)
    if (raw) value = JSON.parse(raw) as T
  } catch {
    value = initial
  }
  const a = atom<T>(value)
  a.listen((v) => storage.set(key, JSON.stringify(v)))
  return a
}

/** Re-read a persisted value straight from disk (used by the background task). */
export function readPersisted<T>(key: string, fallback: T): T {
  try {
    const raw = storage.getString(key)
    return raw ? (JSON.parse(raw) as T) : fallback
  } catch {
    return fallback
  }
}

export interface RecentScan {
  mint: string
  symbol: string
  name: string
  image: string | null
  score: number
  verdict: Verdict
  at: number
}

export interface WatchItem {
  mint: string
  symbol: string
  name: string
  image: string | null
  score: number
  verdict: Verdict
  addedAt: number
  /** Baselines for alerts; reset after an alert fires */
  baseLiquidityUsd: number | null
  basePriceUsd: number | null
  lastPriceUsd: number | null
  lastLiquidityUsd: number | null
  lastCheckedAt: number | null
  lastAlertAt: number | null
}

export interface ProState {
  address: string | null
  hasGenesisToken: boolean
  verifiedAt: number | null
  skrDomain: string | null
}

export interface AppSettings {
  alertsEnabled: boolean
  liquidityDropPct: number
  priceMovePct: number
}

export const KEYS = { recents: 'recents', watchlist: 'watchlist', pro: 'pro', settings: 'settings' } as const

export const $recents = persistentAtom<RecentScan[]>(KEYS.recents, [])
export const $watchlist = persistentAtom<WatchItem[]>(KEYS.watchlist, [])
export const $pro = persistentAtom<ProState>(KEYS.pro, { address: null, hasGenesisToken: false, verifiedAt: null, skrDomain: null })
export const $settings = persistentAtom<AppSettings>(KEYS.settings, { alertsEnabled: false, liquidityDropPct: 30, priceMovePct: 25 })

/** Optional runtime override of the proxy URL baked in at build time (Settings → Data source). */
export const $proxyOverride = persistentAtom<string>('proxy-override', '')

export const FREE_WATCH_LIMIT = 3

export function addRecent(r: RecentScan) {
  $recents.set([r, ...$recents.get().filter((x) => x.mint !== r.mint)].slice(0, 20))
}

export function isWatched(mint: string) {
  return $watchlist.get().some((w) => w.mint === mint)
}

export function watchLimit() {
  return $pro.get().hasGenesisToken ? Infinity : FREE_WATCH_LIMIT
}
