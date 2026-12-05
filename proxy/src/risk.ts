import type {
  Candle,
  CheckStatus,
  FlowWindow,
  Holder,
  PoolSummary,
  RiskCheck,
  ScanReport,
  TradeSummary,
  Verdict,
} from './types.ts'

/* eslint-disable @typescript-eslint/no-explicit-any */
type Json = any

export interface RawScanInputs {
  mint: string
  info: Json | null // /onchain/networks/solana/tokens/{mint}/info
  token: Json | null // /onchain/networks/solana/tokens/{mint}
  pools: Json | null // /onchain/networks/solana/tokens/{mint}/pools
  holders: Json | null // /onchain/networks/solana/tokens/{mint}/top_holders
  trades: Json | null // /onchain/networks/solana/pools/{pool}/trades
  ohlcv: Json | null // /onchain/networks/solana/pools/{pool}/ohlcv/hour
  now?: number
}

const num = (v: unknown): number | null => {
  if (v === null || v === undefined || v === '') return null
  const n = typeof v === 'number' ? v : Number(v)
  return Number.isFinite(n) ? n : null
}

export const fmtUsd = (v: number | null): string => {
  if (v === null) return '—'
  const a = Math.abs(v)
  if (a >= 1e9) return `$${(v / 1e9).toFixed(2)}B`
  if (a >= 1e6) return `$${(v / 1e6).toFixed(2)}M`
  if (a >= 1e3) return `$${(v / 1e3).toFixed(1)}K`
  if (a >= 1) return `$${v.toFixed(2)}`
  return `$${v.toPrecision(3)}`
}
const fmtPct = (v: number | null, digits = 1) => (v === null ? '—' : `${v.toFixed(digits)}%`)

const fmtAge = (ms: number) => {
  const h = ms / 3_600_000
  if (h < 1) return `${Math.max(1, Math.round(ms / 60_000))}m`
  if (h < 48) return `${Math.round(h)}h`
  const d = h / 24
  if (d < 60) return `${Math.round(d)}d`
  return `${Math.round(d / 30)}mo`
}

function parsePools(raw: Json | null): PoolSummary[] {
  const list: Json[] = raw?.data ?? []
  return list
    .map((p) => ({
      address: String(p?.attributes?.address ?? ''),
      name: String(p?.attributes?.name ?? ''),
      dex: String(p?.relationships?.dex?.data?.id ?? 'unknown'),
      liquidityUsd: num(p?.attributes?.reserve_in_usd) ?? 0,
      volume24hUsd: num(p?.attributes?.volume_usd?.h24) ?? 0,
      createdAt: p?.attributes?.pool_created_at ?? null,
    }))
    .filter((p) => p.address)
    .sort((a, b) => b.liquidityUsd - a.liquidityUsd)
}

/** Sum activity across every pool; price change comes from the most active pool. */
function flowFrom(poolsRaw: Json[], mostActive: Json | null, w: 'm5' | 'h1' | 'h6' | 'h24'): FlowWindow | null {
  const withTx = poolsRaw.filter((p) => p?.attributes?.transactions?.[w])
  if (!withTx.length) return null
  const out: FlowWindow = { buys: 0, sells: 0, buyers: 0, sellers: 0, volumeUsd: 0, priceChangePct: null }
  for (const p of withTx) {
    const t = p.attributes.transactions[w]
    out.buys += num(t.buys) ?? 0
    out.sells += num(t.sells) ?? 0
    out.buyers += num(t.buyers) ?? 0
    out.sellers += num(t.sellers) ?? 0
    out.volumeUsd += num(p.attributes.volume_usd?.[w]) ?? 0
  }
  out.priceChangePct = num(mostActive?.attributes?.price_change_percentage?.[w])
  return out
}

/** The pool where price discovery actually happens (highest 24h volume). */
export function mostActivePool(poolsRaw: Json[]): Json | null {
  return (
    [...poolsRaw].sort(
      (a, b) => (num(b?.attributes?.volume_usd?.h24) ?? 0) - (num(a?.attributes?.volume_usd?.h24) ?? 0),
    )[0] ?? null
  )
}

function parseHolders(raw: Json | null, poolAddresses: Set<string>): Holder[] {
  const list: Json[] = raw?.data?.attributes?.holders ?? []
  return list.map((h, i) => {
    const label: string | null = h?.label ?? null
    const address = String(h?.address ?? '')
    const isLiquidity =
      poolAddresses.has(address) || (!!label && /(raydium|orca|meteora|pump|amm|pool|lp|authority|vault)/i.test(label))
    return {
      rank: num(h?.rank) ?? i + 1,
      address,
      label,
      percentage: num(h?.percentage) ?? 0,
      valueUsd: num(h?.value),
      isLiquidity,
    }
  })
}

function parseTrades(raw: Json | null): TradeSummary | null {
  const list: Json[] = raw?.data ?? []
  if (!list.length) return null
  const wallets = new Set<string>()
  let buys = 0,
    sells = 0,
    buyVolumeUsd = 0,
    sellVolumeUsd = 0,
    largestSellUsd = 0,
    largestBuyUsd = 0
  const recent: TradeSummary['recent'] = []
  for (const t of list) {
    const a = t?.attributes ?? {}
    if (a.is_anomalous) continue
    const usd = num(a.volume_in_usd) ?? 0
    const kind: 'buy' | 'sell' = a.kind === 'sell' ? 'sell' : 'buy'
    wallets.add(String(a.tx_from_address ?? ''))
    if (kind === 'buy') {
      buys++
      buyVolumeUsd += usd
      largestBuyUsd = Math.max(largestBuyUsd, usd)
    } else {
      sells++
      sellVolumeUsd += usd
      largestSellUsd = Math.max(largestSellUsd, usd)
    }
    if (recent.length < 12) {
      recent.push({
        kind,
        usd,
        wallet: String(a.tx_from_address ?? ''),
        at: String(a.block_timestamp ?? ''),
        tx: String(a.tx_hash ?? ''),
      })
    }
  }
  return {
    count: buys + sells,
    buys,
    sells,
    buyVolumeUsd,
    sellVolumeUsd,
    uniqueWallets: wallets.size,
    largestSellUsd,
    largestBuyUsd,
    recent,
  }
}

function parseCandles(raw: Json | null): Candle[] {
  const list: Json[] = raw?.data?.attributes?.ohlcv_list ?? []
  return list
    .map((c) => c.map((x: unknown) => Number(x)) as Candle)
    .filter((c) => c.length >= 6 && c.every(Number.isFinite))
    .sort((a, b) => a[0] - b[0])
}

const yes = (v: unknown) => v === 'yes' || v === true
const no = (v: unknown) => v === 'no' || v === false

export function buildReport(input: RawScanInputs): ScanReport {
  const now = input.now ?? Date.now()
  const info = input.info?.data?.attributes ?? null
  const tok = input.token?.data?.attributes ?? null
  const pools = parsePools(input.pools)
  const poolsRaw: Json[] = input.pools?.data ?? []
  const topPoolRaw = mostActivePool(poolsRaw)
  const holders = parseHolders(input.holders, new Set(pools.map((p) => p.address)))
  const trades = parseTrades(input.trades)
  const candles = parseCandles(input.ohlcv)

  const totalLiquidityUsd = pools.reduce((s, p) => s + p.liquidityUsd, 0) || num(tok?.total_reserve_in_usd) || 0
  const priceUsd = num(tok?.price_usd) ?? num(topPoolRaw?.attributes?.base_token_price_usd)
  const marketCapUsd = num(tok?.market_cap_usd) ?? num(topPoolRaw?.attributes?.market_cap_usd)
  const fdvUsd = num(tok?.fdv_usd) ?? num(topPoolRaw?.attributes?.fdv_usd)
  const mcapForRatio = marketCapUsd ?? fdvUsd
  const dist = info?.holders?.distribution_percentage ?? {}
  const holderCount = num(info?.holders?.count)
  const gtScore = num(info?.gt_score)

  const flow = {
    m5: flowFrom(poolsRaw, topPoolRaw, 'm5'),
    h1: flowFrom(poolsRaw, topPoolRaw, 'h1'),
    h6: flowFrom(poolsRaw, topPoolRaw, 'h6'),
    h24: flowFrom(poolsRaw, topPoolRaw, 'h24'),
  }

  const checks: RiskCheck[] = []
  const add = (c: RiskCheck) => checks.push(c)
  const INFO = '/onchain/networks/solana/tokens/{mint}/info'
  const POOLS = '/onchain/networks/solana/tokens/{mint}/pools'
  const HOLDERS = '/onchain/networks/solana/tokens/{mint}/top_holders'
  const TRADES = '/onchain/networks/solana/pools/{pool}/trades'

  // 1. Honeypot
  add({
    id: 'honeypot',
    label: 'Honeypot',
    critical: true,
    source: INFO,
    ...(yes(info?.is_honeypot)
      ? { status: 'fail', value: 'Detected', detail: 'Flagged as a honeypot: buyers may not be able to sell.' }
      : no(info?.is_honeypot)
        ? { status: 'pass', value: 'No', detail: 'Not flagged as a honeypot.' }
        : { status: 'unknown', value: 'Unknown', detail: 'Honeypot status not available for this token yet.' }),
  })

  // 2. Freeze authority
  add({
    id: 'freeze',
    label: 'Freeze authority',
    critical: true,
    source: INFO,
    ...(yes(info?.freeze_authority)
      ? { status: 'fail', value: 'Active', detail: 'The creator can freeze your tokens so you can never sell them.' }
      : no(info?.freeze_authority)
        ? { status: 'pass', value: 'Revoked', detail: 'Nobody can freeze holder balances.' }
        : { status: 'unknown', value: 'Unknown', detail: 'Freeze authority could not be read.' }),
  })

  // 3. Mint authority
  add({
    id: 'mint',
    label: 'Mint authority',
    critical: true,
    source: INFO,
    ...(yes(info?.mint_authority)
      ? { status: 'fail', value: 'Active', detail: 'More tokens can be printed at any time, diluting holders.' }
      : no(info?.mint_authority)
        ? { status: 'pass', value: 'Revoked', detail: 'Supply is fixed: no one can mint more.' }
        : { status: 'unknown', value: 'Unknown', detail: 'Mint authority could not be read.' }),
  })

  // 4. Liquidity depth
  add({
    id: 'liquidity',
    label: 'Liquidity',
    source: POOLS,
    value: fmtUsd(totalLiquidityUsd),
    ...(pools.length === 0
      ? { status: 'fail', detail: 'No trading pool found. You could not sell this token.' }
      : totalLiquidityUsd < 10_000
        ? { status: 'fail', detail: 'Very thin liquidity: even small sells crash the price.' }
        : totalLiquidityUsd < 100_000
          ? { status: 'warn', detail: 'Shallow liquidity: a few thousand dollars of selling moves the price a lot.' }
          : { status: 'pass', detail: `Across ${pools.length} pool${pools.length > 1 ? 's' : ''}; exits are realistic.` }),
  })

  // 5. Liquidity vs market cap
  // Large caps spread liquidity across many pools and CEXs, so the ratio only matters for small pools.
  if (mcapForRatio && totalLiquidityUsd && totalLiquidityUsd < 250_000) {
    const ratio = (totalLiquidityUsd / mcapForRatio) * 100
    add({
      id: 'liq_ratio',
      label: 'Liquidity / market cap',
      source: POOLS,
      value: fmtPct(ratio),
      status: ratio < 1 ? 'fail' : ratio < 3 ? 'warn' : 'pass',
      detail:
        ratio < 1
          ? 'Market cap is mostly air: there is almost no liquidity behind it.'
          : ratio < 3
            ? 'Market cap is large relative to the liquidity backing it.'
            : 'Healthy liquidity behind the market cap.',
    })
  }

  // 6. Holder concentration: prefer top_holders minus liquidity accounts, fall back to /info distribution
  const nonLp = holders.filter((h) => !h.isLiquidity)
  const top10FromHolders = nonLp.length ? nonLp.slice(0, 10).reduce((s, h) => s + h.percentage, 0) : null
  const top10 = top10FromHolders ?? num(dist.top_10)
  if (top10 !== null) {
    add({
      id: 'concentration',
      label: 'Top 10 holders',
      source: top10FromHolders !== null ? HOLDERS : INFO,
      value: fmtPct(top10),
      status: top10 > 50 ? 'fail' : top10 > 30 ? 'warn' : 'pass',
      detail:
        top10 > 50
          ? 'A handful of wallets control most of the supply and can dump on you.'
          : top10 > 30
            ? 'Supply is fairly concentrated in a few wallets.'
            : 'Supply is well distributed.',
    })
  }

  // 7. Largest single holder (non-LP)
  if (nonLp.length) {
    const whale = nonLp[0]
    add({
      id: 'whale',
      label: 'Largest holder',
      source: HOLDERS,
      value: fmtPct(whale.percentage),
      status: whale.percentage > 10 ? 'fail' : whale.percentage > 5 ? 'warn' : 'pass',
      detail:
        whale.percentage > 10
          ? `One wallet${whale.label ? ` (${whale.label})` : ''} holds over 10% of supply.`
          : whale.percentage > 5
            ? 'One wallet holds a notable share of supply.'
            : 'No single wallet dominates supply.',
    })
  }

  // 8. Developer holdings
  const dev = num(info?.developer_holding_percentage)
  if (dev !== null) {
    add({
      id: 'dev',
      label: 'Creator holdings',
      source: INFO,
      value: fmtPct(dev),
      status: dev > 10 ? 'fail' : dev > 3 ? 'warn' : 'pass',
      detail:
        dev > 10
          ? 'The creator still holds a large bag they can sell at any time.'
          : dev > 3
            ? 'The creator still holds some supply.'
            : 'The creator holds little or none of the supply.',
    })
  }

  // 9. Pool age
  const created = pools
    .map((p) => (p.createdAt ? Date.parse(p.createdAt) : NaN))
    .filter(Number.isFinite)
    .sort((a, b) => a - b)[0]
  if (created) {
    const age = now - created
    add({
      id: 'age',
      label: 'Trading since',
      source: POOLS,
      value: fmtAge(age),
      status: age < 3_600_000 ? 'fail' : age < 3 * 86_400_000 ? 'warn' : 'pass',
      detail:
        age < 3_600_000
          ? 'Launched less than an hour ago. Most rugs happen in this window.'
          : age < 86_400_000
            ? 'Less than a day old. Still very early and volatile.'
            : age < 3 * 86_400_000
              ? 'Only a few days old. Early tokens often lose most of their value.'
              : 'Has survived its first days of trading.',
    })
  }

  // 10. Sell pressure (1h): unique wallets, not tx counts (bots spam transactions)
  if (flow.h1) {
    const { buyers, sellers, priceChangePct } = flow.h1
    const wallets = buyers + sellers
    const sellerShare = wallets ? (sellers / wallets) * 100 : 0
    const change = priceChangePct ?? 0
    const status: CheckStatus =
      change < -30 || (sellerShare > 75 && change < -10)
        ? 'fail'
        : sellerShare > 60 || change < -15
          ? 'warn'
          : 'pass'
    add({
      id: 'pressure',
      label: 'Sell pressure (1h)',
      source: POOLS,
      value: wallets ? `${Math.round(sellerShare)}% sellers` : 'No trades',
      status: wallets ? status : 'warn',
      detail:
        change < -30
          ? `Price is down ${Math.abs(change).toFixed(0)}% in the last hour.`
          : status !== 'pass'
            ? `More wallets are selling than buying (${change >= 0 ? '+' : ''}${change.toFixed(1)}% 1h).`
            : wallets
              ? 'Buyers and sellers look balanced.'
              : 'No trades in the last hour.',
    })
  }

  // 11. Wash trading heuristic
  if (flow.h24 && totalLiquidityUsd > 0) {
    const turnover = flow.h24.volumeUsd / totalLiquidityUsd
    add({
      id: 'wash',
      label: 'Volume / liquidity (24h)',
      source: POOLS,
      value: `${turnover.toFixed(1)}x`,
      status: turnover > 150 ? 'fail' : turnover > 25 ? 'warn' : 'pass',
      detail:
        turnover > 25
          ? 'Volume is extreme for the pool size, often a sign of bots or wash trading.'
          : 'Volume is in a normal range for this liquidity.',
    })
  }

  // 12. Organic activity
  if (flow.h24) {
    const traders = flow.h24.buyers + flow.h24.sellers
    add({
      id: 'traders',
      label: 'Active traders (24h)',
      source: POOLS,
      value: traders.toLocaleString('en-US'),
      status: traders < 30 ? 'fail' : traders < 150 ? 'warn' : 'pass',
      detail:
        traders < 30
          ? 'Almost nobody is trading it.'
          : traders < 150
            ? 'Low organic activity.'
            : 'Plenty of distinct wallets are trading.',
    })
  }

  // 13. Recent whale sells
  if (trades && totalLiquidityUsd > 0) {
    const share = (trades.largestSellUsd / totalLiquidityUsd) * 100
    add({
      id: 'dumps',
      label: 'Biggest recent sell',
      source: TRADES,
      value: fmtUsd(trades.largestSellUsd),
      status: share > 10 ? 'fail' : share > 3 ? 'warn' : 'pass',
      detail:
        share > 10
          ? `A single recent sell removed ${share.toFixed(0)}% of pool liquidity.`
          : share > 3
            ? 'Some large sells in the most recent trades.'
            : 'No outsized sells in the most recent trades.',
    })
  }

  // 13b. Micro cap
  if (mcapForRatio !== null) {
    add({
      id: 'mcap',
      label: 'Market cap',
      source: '/onchain/networks/solana/tokens/{mint}',
      value: fmtUsd(mcapForRatio),
      status: mcapForRatio < 1_000_000 ? 'warn' : 'pass',
      detail:
        mcapForRatio < 1_000_000
          ? 'Micro cap: moves of 50% or more in a day are normal.'
          : 'Large enough that single trades rarely move the price much.',
    })
  }

  // 14. Holder count
  if (holderCount !== null) {
    add({
      id: 'holders',
      label: 'Holders',
      source: INFO,
      value: holderCount.toLocaleString('en-US'),
      status: holderCount < 100 ? 'fail' : holderCount < 1000 ? 'warn' : 'pass',
      detail: holderCount < 100 ? 'Very few holders.' : holderCount < 1000 ? 'A small holder base.' : 'A broad holder base.',
    })
  }

  // 15. CoinGecko's own GT Score
  if (gtScore !== null) {
    add({
      id: 'gt',
      label: 'GT Score',
      source: INFO,
      value: `${Math.round(gtScore)}/100`,
      status: gtScore < 30 ? 'fail' : gtScore < 70 ? 'warn' : 'pass',
      detail: "CoinGecko's GeckoTerminal trust score across pool, transactions, creation, info and holders.",
    })
  }

  // 16. Project info
  const websites: string[] = info?.websites ?? []
  const twitter: string | null = info?.twitter_handle ?? null
  const telegram: string | null = info?.telegram_handle ?? null
  if (info) {
    const socials = websites.length + (twitter ? 1 : 0) + (telegram ? 1 : 0)
    add({
      id: 'socials',
      label: 'Project info',
      source: INFO,
      value: socials ? `${socials} link${socials > 1 ? 's' : ''}` : 'None',
      status: socials === 0 ? 'warn' : 'pass',
      detail: socials === 0 ? 'No website or socials submitted.' : 'Website or socials are listed.',
    })
  }

  const { score, verdict, headline } = scoreChecks(checks)

  return {
    mint: input.mint,
    fetchedAt: new Date(now).toISOString(),
    token: {
      name: String(info?.name ?? tok?.name ?? 'Unknown token'),
      symbol: String(info?.symbol ?? tok?.symbol ?? '???'),
      image: info?.image_url && info.image_url !== 'missing.png' ? info.image_url : (tok?.image_url ?? null),
      decimals: num(info?.decimals ?? tok?.decimals),
      priceUsd,
      marketCapUsd,
      fdvUsd,
      holderCount,
      gtScore,
      gtVerified: !!info?.gt_verified,
      coingeckoId: info?.coingecko_coin_id ?? null,
      websites,
      twitter,
      telegram,
      description: info?.description ? String(info.description).slice(0, 600) : null,
    },
    score,
    verdict,
    headline,
    checks,
    holders: holders.slice(0, 20),
    distribution: {
      top10: num(dist.top_10),
      top11to20: num(dist['11_20']),
      top21to40: num(dist['21_40']),
      rest: num(dist.rest),
    },
    pools: pools.slice(0, 5),
    totalLiquidityUsd,
    flow,
    trades,
    candles,
    topPool: topPoolRaw?.attributes?.address ?? pools[0]?.address ?? null,
    attribution: 'Data by CoinGecko API',
  }
}

const WEIGHTS: Record<string, number> = {
  honeypot: 3,
  freeze: 3,
  mint: 2.5,
  liquidity: 2.5,
  liq_ratio: 1.5,
  concentration: 2,
  whale: 1.5,
  dev: 1.5,
  age: 1.5,
  pressure: 1,
  wash: 1,
  mcap: 0.5,
  traders: 1,
  dumps: 1,
  holders: 1,
  gt: 2,
  socials: 0.5,
  exit_route: 3,
}
const POINTS: Record<CheckStatus, number | null> = { pass: 1, warn: 0.5, fail: 0, unknown: null }

export function scoreChecks(checks: RiskCheck[]): { score: number; verdict: Verdict; headline: string } {
  let total = 0,
    weight = 0
  for (const c of checks) {
    const p = POINTS[c.status]
    if (p === null) continue
    const w = WEIGHTS[c.id] ?? 1
    total += p * w
    weight += w
  }
  let score = weight ? Math.round((total / weight) * 100) : 0
  const critical = checks.filter((c) => c.critical && c.status === 'fail')
  if (critical.some((c) => c.id === 'honeypot' || c.id === 'freeze' || c.id === 'exit_route')) score = Math.min(score, 15)
  else if (critical.length) score = Math.min(score, 40)
  // Below ~$10k liquidity there is no realistic exit, whatever else looks fine.
  if (checks.find((c) => c.id === 'liquidity' && c.status === 'fail')) score = Math.min(score, 29)
  // Revoked authorities are table stakes on Solana launchpads; many independent red flags outweigh them.
  const fails = checks.filter((c) => c.status === 'fail').length
  if (fails >= 4) score = Math.min(score, 25)
  else if (fails >= 2) score = Math.min(score, 54)
  const warns = checks.filter((c) => c.status === 'warn').length
  if (warns + fails * 2 >= 3) score = Math.min(score, 74)

  const verdict: Verdict = score >= 75 ? 'clean' : score >= 55 ? 'caution' : score >= 30 ? 'high' : 'danger'
  const worst = checks.filter((c) => c.status === 'fail').sort((a, b) => (WEIGHTS[b.id] ?? 1) - (WEIGHTS[a.id] ?? 1))
  const headline =
    worst.length === 0
      ? verdict === 'clean'
        ? 'No red flags found in the onchain data.'
        : `No hard red flags, but ${checks.filter((c) => c.status === 'warn').length} warnings.`
      : `${worst.length} red flag${worst.length > 1 ? 's' : ''}: ${worst
          .slice(0, 2)
          .map((c) => c.label.toLowerCase())
          .join(', ')}${worst.length > 2 ? '…' : ''}`
  return { score, verdict, headline }
}
