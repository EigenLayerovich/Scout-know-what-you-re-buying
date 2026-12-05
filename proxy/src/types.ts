// Shared response types for the Scout proxy. The app keeps a copy in src/features/scan/scan-types.ts.

export type CheckStatus = 'pass' | 'warn' | 'fail' | 'unknown'

export interface RiskCheck {
  id: string
  label: string
  status: CheckStatus
  /** Short value shown on the right of the row, e.g. "42.1%" */
  value: string
  /** One sentence a normal person understands */
  detail: string
  /** Critical checks cap the overall score */
  critical?: boolean
  /** CoinGecko endpoint the check is computed from (shown in the UI for transparency) */
  source: string
}

export type Verdict = 'clean' | 'caution' | 'high' | 'danger'

export interface Holder {
  rank: number
  address: string
  label: string | null
  percentage: number
  valueUsd: number | null
  isLiquidity: boolean
}

export interface PoolSummary {
  address: string
  name: string
  dex: string
  liquidityUsd: number
  volume24hUsd: number
  createdAt: string | null
}

export interface FlowWindow {
  buys: number
  sells: number
  buyers: number
  sellers: number
  volumeUsd: number
  priceChangePct: number | null
}

export interface TradeSummary {
  count: number
  buys: number
  sells: number
  buyVolumeUsd: number
  sellVolumeUsd: number
  uniqueWallets: number
  largestSellUsd: number
  largestBuyUsd: number
  recent: { kind: 'buy' | 'sell'; usd: number; wallet: string; at: string; tx: string }[]
}

export interface ScanReport {
  mint: string
  fetchedAt: string
  token: {
    name: string
    symbol: string
    image: string | null
    decimals: number | null
    priceUsd: number | null
    marketCapUsd: number | null
    fdvUsd: number | null
    holderCount: number | null
    gtScore: number | null
    gtVerified: boolean
    coingeckoId: string | null
    websites: string[]
    twitter: string | null
    telegram: string | null
    description: string | null
  }
  score: number
  verdict: Verdict
  headline: string
  checks: RiskCheck[]
  holders: Holder[]
  distribution: { top10: number | null; top11to20: number | null; top21to40: number | null; rest: number | null }
  pools: PoolSummary[]
  totalLiquidityUsd: number
  flow: { m5: FlowWindow | null; h1: FlowWindow | null; h6: FlowWindow | null; h24: FlowWindow | null }
  trades: TradeSummary | null
  candles: Candle[]
  topPool: string | null
  attribution: 'Data by CoinGecko API'
  /** Set when the scanned address was a pool and we followed it to its token */
  resolvedFrom?: string
}

/** [unix seconds, open, high, low, close, volumeUsd] */
export type Candle = [number, number, number, number, number, number]

export interface WatchQuote {
  mint: string
  symbol: string | null
  priceUsd: number | null
  liquidityUsd: number | null
  change1hPct: number | null
}
