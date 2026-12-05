import { $proxyOverride } from '@/features/core/storage'
import type { Candle, ScanReport, Verdict, WatchQuote } from '@/features/scan/scan-types'

/**
 * All CoinGecko data comes through our own proxy (proxy/), which holds the API key.
 * Nothing secret ships in the APK: EXPO_PUBLIC_SCOUT_PROXY_URL is just a URL.
 */
export const PROXY_URL = (process.env.EXPO_PUBLIC_SCOUT_PROXY_URL || 'https://scout-proxy.example.workers.dev').replace(/\/$/, '')

export const proxyUrl = () => ($proxyOverride.get().trim() || PROXY_URL).replace(/\/$/, '')

export class ScoutApiError extends Error {
  status: number
  constructor(status: number, message: string) {
    super(message)
    this.status = status
  }
}

async function get<T>(path: string, timeoutMs = 15000): Promise<T> {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), timeoutMs)
  try {
    const res = await fetch(`${proxyUrl()}${path}`, { signal: controller.signal, headers: { accept: 'application/json' } })
    if (!res.ok) {
      const body = await res.json().catch(() => ({}))
      throw new ScoutApiError(res.status, body?.error ?? `HTTP ${res.status}`)
    }
    return (await res.json()) as T
  } catch (e) {
    if (e instanceof ScoutApiError) throw e
    throw new ScoutApiError(0, controller.signal.aborted ? 'The request timed out.' : 'Network error. Check your connection.')
  } finally {
    clearTimeout(timer)
  }
}

export interface PoolListItem {
  mint: string
  name: string
  symbol: string | null
  image: string | null
  priceUsd: number | null
  change24hPct: number | null
  liquidityUsd: number
}

export interface HoldingScore {
  mint: string
  name: string
  symbol: string
  image: string | null
  priceUsd: number | null
  score: number
  verdict: Verdict
  headline: string
  known: boolean
}

export type ChartRange = '1h' | '1d' | '1w' | '1m'

export const scoutApi = {
  scan: (mint: string) => get<ScanReport>(`/v1/scan/${mint}`, 25000),
  ohlcv: (pool: string, range: ChartRange) => get<{ candles: Candle[] }>(`/v1/ohlcv/${pool}?range=${range}`),
  trending: () => get<{ results: PoolListItem[] }>('/v1/trending'),
  search: (q: string) => get<{ results: PoolListItem[] }>(`/v1/search?q=${encodeURIComponent(q)}`),
  watch: (mints: string[]) => get<{ quotes: WatchQuote[] }>(`/v1/watch?mints=${mints.join(',')}`),
  health: () => get<{ ok: boolean }>('/health', 8000),
  holdings: (mints: string[]) => get<{ holdings: HoldingScore[] }>(`/v1/holdings?mints=${mints.join(',')}`, 25000),
}

export function friendlyError(e: unknown): string {
  if (e instanceof ScoutApiError) {
    if (e.status === 404) return "CoinGecko has no onchain data for this address. It may not be a token, or it hasn't traded yet."
    if (e.status === 400) return "That doesn't look like a Solana token address."
    return e.message
  }
  return e instanceof Error ? e.message : String(e)
}
