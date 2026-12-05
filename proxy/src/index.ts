/**
 * Scout proxy: keeps the CoinGecko API key off the device.
 *
 * Only the routes below are exposed (no open passthrough), every upstream call is
 * cached at the edge, and failures of individual CoinGecko calls degrade the report
 * instead of failing it.
 */
import { buildReport, mostActivePool, scoreChecks } from './risk.ts'
import type { ScanReport, WatchQuote } from './types.ts'

export interface Env {
  COINGECKO_API_KEY: string
  /** Defaults to the Pro API (Analyst plan). Set to https://api.coingecko.com/api/v3 for a Demo key. */
  COINGECKO_BASE_URL?: string
  /** Optional: comma-separated list of allowed Origin values. Mobile apps send no Origin. */
  ALLOWED_ORIGINS?: string
}

const NET = 'solana'
const MINT_RE = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/

/* eslint-disable @typescript-eslint/no-explicit-any */
type Json = any

class Upstream {
  private env: Env
  private ctx: { waitUntil(p: Promise<unknown>): void } | undefined

  constructor(env: Env, ctx: { waitUntil(p: Promise<unknown>): void } | undefined) {
    this.env = env
    this.ctx = ctx
  }

  get base() {
    return (this.env.COINGECKO_BASE_URL || 'https://pro-api.coingecko.com/api/v3').replace(/\/$/, '')
  }

  get headerName() {
    return this.base.includes('pro-api') ? 'x-cg-pro-api-key' : 'x-cg-demo-api-key'
  }

  /** GET a CoinGecko path with edge caching. Returns null on any error. */
  async get(path: string, ttl: number): Promise<Json | null> {
    const url = `${this.base}${path}`
    const cache = (globalThis as any).caches?.default as Cache | undefined
    const cacheKey = new Request(url)
    if (cache) {
      const hit = await cache.match(cacheKey)
      if (hit) return hit.json()
    }
    try {
      const res = await fetch(url, {
        headers: { accept: 'application/json', [this.headerName]: this.env.COINGECKO_API_KEY },
      })
      if (!res.ok) {
        console.warn('upstream', res.status, path)
        return null
      }
      const body = await res.text()
      if (cache) {
        const toCache = new Response(body, {
          headers: { 'content-type': 'application/json', 'cache-control': `public, max-age=${ttl}` },
        })
        const p = cache.put(cacheKey, toCache)
        if (this.ctx) this.ctx.waitUntil(p)
        else await p
      }
      return JSON.parse(body)
    } catch (e) {
      console.warn('upstream error', path, e)
      return null
    }
  }
}

function json(data: unknown, status = 200, maxAge = 0) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'content-type': 'application/json; charset=utf-8',
      'cache-control': maxAge ? `public, max-age=${maxAge}` : 'no-store',
      'access-control-allow-origin': '*',
    },
  })
}

const parseMints = (s: string | null, max: number) =>
  (s ?? '')
    .split(',')
    .map((m) => m.trim())
    .filter((m) => MINT_RE.test(m))
    .slice(0, max)

const mintFromId = (id: string | undefined) => (id ?? '').replace(/^solana_/, '')

const QUOTES = new Set([
  'So11111111111111111111111111111111111111112',
  'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v',
  'Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB',
])

/** A DexScreener / GeckoTerminal / Axiom link carries a pool address: map it to the token being traded. */
async function poolToMint(cg: Upstream, pool: string): Promise<string | null> {
  const raw = await cg.get(`/onchain/networks/${NET}/pools/${pool}`, 3600)
  const base = mintFromId(raw?.data?.relationships?.base_token?.data?.id)
  const quote = mintFromId(raw?.data?.relationships?.quote_token?.data?.id)
  if (!base) return null
  return QUOTES.has(base) && quote && !QUOTES.has(quote) ? quote : base
}

export async function scan(cg: Upstream, address: string, allowPool = true): Promise<ScanReport | null> {
  const mint = address
  const T = `/onchain/networks/${NET}/tokens/${mint}`
  const [info, token, pools, holders] = await Promise.all([
    cg.get(`${T}/info`, 300),
    cg.get(T, 30),
    cg.get(`${T}/pools?page=1`, 30),
    cg.get(`${T}/top_holders`, 120),
  ])
  if (!info && !token && !(pools?.data ?? []).length && allowPool) {
    const resolved = await poolToMint(cg, address)
    if (resolved && resolved !== address) {
      const report = await scan(cg, resolved, false)
      return report ? { ...report, resolvedFrom: address } : null
    }
  }
  const top = mostActivePool(pools?.data ?? [])
  const poolAddr: string | undefined = top?.attributes?.address
  const [trades, ohlcv] = poolAddr
    ? await Promise.all([
        cg.get(`/onchain/networks/${NET}/pools/${poolAddr}/trades`, 15),
        cg.get(`/onchain/networks/${NET}/pools/${poolAddr}/ohlcv/minute?aggregate=15&limit=96&currency=usd`, 60),
      ])
    : [null, null]
  if (!info && !token && !pools) return null
  return buildReport({ mint, info, token, pools, holders, trades, ohlcv })
}

export async function handle(req: Request, env: Env, ctx?: { waitUntil(p: Promise<unknown>): void }) {
  const url = new URL(req.url)
  const path = url.pathname.replace(/\/+$/, '') || '/'

  if (req.method === 'OPTIONS') {
    return new Response(null, {
      headers: { 'access-control-allow-origin': '*', 'access-control-allow-methods': 'GET', 'access-control-max-age': '86400' },
    })
  }
  if (req.method !== 'GET') return json({ error: 'method_not_allowed' }, 405)

  const origin = req.headers.get('origin')
  if (origin && env.ALLOWED_ORIGINS && !env.ALLOWED_ORIGINS.split(',').includes(origin)) {
    return json({ error: 'forbidden_origin' }, 403)
  }
  if (!env.COINGECKO_API_KEY) return json({ error: 'proxy_not_configured' }, 500)

  const cg = new Upstream(env, ctx)

  if (path === '/' || path === '/health') return json({ ok: true, service: 'scout-proxy', attribution: 'Data by CoinGecko API' })

  // Full safety report for one token
  let m = path.match(/^\/v1\/scan\/([^/]+)$/)
  if (m) {
    const mint = m[1]
    if (!MINT_RE.test(mint)) return json({ error: 'invalid_mint' }, 400)
    const report = await scan(cg, mint)
    if (!report) return json({ error: 'not_found', mint }, 404)
    return json(report, 200, 20)
  }

  // Candles for chart timeframe switching
  m = path.match(/^\/v1\/ohlcv\/([^/]+)$/)
  if (m) {
    const pool = m[1]
    if (!MINT_RE.test(pool)) return json({ error: 'invalid_pool' }, 400)
    const tf = ({ '1h': ['minute', 1, 60], '1d': ['minute', 15, 96], '1w': ['hour', 4, 42], '1m': ['day', 1, 30] } as const)[
      url.searchParams.get('range') ?? '1d'
    ] ?? (['minute', 15, 96] as const)
    const raw = await cg.get(
      `/onchain/networks/${NET}/pools/${pool}/ohlcv/${tf[0]}?aggregate=${tf[1]}&limit=${tf[2]}&currency=usd`,
      60,
    )
    const list: number[][] = raw?.data?.attributes?.ohlcv_list ?? []
    return json({ candles: list.map((c) => c.map(Number)).sort((a, b) => a[0] - b[0]), attribution: 'Data by CoinGecko API' }, 200, 60)
  }

  // Lightweight quotes for background watchlist alerts
  if (path === '/v1/watch') {
    const mints = parseMints(url.searchParams.get('mints'), 30)
    if (!mints.length) return json({ quotes: [] })
    const raw = await cg.get(`/onchain/networks/${NET}/tokens/multi/${mints.join(',')}?include=top_pools`, 30)
    const pools = new Map<string, Json>((raw?.included ?? []).map((p: Json) => [p.id, p]))
    const quotes: WatchQuote[] = (raw?.data ?? []).map((t: Json) => {
      const a = t.attributes ?? {}
      const topId = t.relationships?.top_pools?.data?.[0]?.id
      const top = topId ? pools.get(topId) : null
      return {
        mint: a.address,
        symbol: a.symbol ?? null,
        priceUsd: a.price_usd != null ? Number(a.price_usd) : null,
        liquidityUsd: a.total_reserve_in_usd != null ? Number(a.total_reserve_in_usd) : null,
        change1hPct: top?.attributes?.price_change_percentage?.h1 != null ? Number(top.attributes.price_change_percentage.h1) : null,
      }
    })
    return json({ quotes, attribution: 'Data by CoinGecko API' }, 200, 30)
  }

  // Bag health: quick score for every token in a connected wallet
  if (path === '/v1/holdings') {
    const mints = parseMints(url.searchParams.get('mints'), 20)
    if (!mints.length) return json({ holdings: [] })
    const multi = await cg.get(`/onchain/networks/${NET}/tokens/multi/${mints.join(',')}?include=top_pools`, 30)
    const included = new Map<string, Json>((multi?.included ?? []).map((p: Json) => [p.id, p]))
    const infos = await Promise.all(mints.map((mt) => cg.get(`/onchain/networks/${NET}/tokens/${mt}/info`, 300)))
    const holdings = mints.map((mint, i) => {
      const tokenRaw = (multi?.data ?? []).find((t: Json) => t?.attributes?.address === mint) ?? null
      const poolData = (tokenRaw?.relationships?.top_pools?.data ?? []).map((r: Json) => included.get(r.id)).filter(Boolean)
      const r = buildReport({
        mint,
        info: infos[i],
        token: tokenRaw ? { data: tokenRaw } : null,
        pools: { data: poolData },
        holders: null,
        trades: null,
        ohlcv: null,
      })
      return {
        mint,
        name: r.token.name,
        symbol: r.token.symbol,
        image: r.token.image,
        priceUsd: r.token.priceUsd,
        score: r.score,
        verdict: r.verdict,
        headline: r.headline,
        known: !!(infos[i] || tokenRaw),
      }
    })
    return json({ holdings, attribution: 'Data by CoinGecko API' }, 200, 30)
  }

  // Search by name / symbol / address
  if (path === '/v1/search') {
    const q = (url.searchParams.get('q') ?? '').trim().slice(0, 64)
    if (q.length < 2) return json({ results: [] })
    const raw = await cg.get(`/onchain/search/pools?query=${encodeURIComponent(q)}&network=${NET}&include=base_token`, 60)
    return json({ results: poolList(raw), attribution: 'Data by CoinGecko API' }, 200, 60)
  }

  // Trending pools for the empty state
  if (path === '/v1/trending') {
    const raw = await cg.get(`/onchain/networks/${NET}/trending_pools?include=base_token&duration=1h`, 120)
    return json({ results: poolList(raw), attribution: 'Data by CoinGecko API' }, 200, 120)
  }

  return json({ error: 'not_found' }, 404)
}

function poolList(raw: Json | null) {
  const tokens = new Map<string, Json>((raw?.included ?? []).map((t: Json) => [t.id, t.attributes]))
  const seen = new Set<string>()
  const out: Json[] = []
  for (const p of raw?.data ?? []) {
    const baseId = p?.relationships?.base_token?.data?.id
    const mint = mintFromId(baseId)
    if (!mint || seen.has(mint) || mint === 'So11111111111111111111111111111111111111112') continue
    seen.add(mint)
    const t = tokens.get(baseId) ?? {}
    out.push({
      mint,
      name: t.name ?? p.attributes?.name,
      symbol: t.symbol ?? null,
      image: t.image_url && t.image_url !== 'missing.png' ? t.image_url : null,
      priceUsd: p.attributes?.base_token_price_usd != null ? Number(p.attributes.base_token_price_usd) : null,
      change24hPct: p.attributes?.price_change_percentage?.h24 != null ? Number(p.attributes.price_change_percentage.h24) : null,
      liquidityUsd: Number(p.attributes?.reserve_in_usd ?? 0),
    })
    if (out.length >= 20) break
  }
  return out
}

export { scoreChecks }

export default {
  fetch(req: Request, env: Env, ctx: { waitUntil(p: Promise<unknown>): void }) {
    return handle(req, env, ctx)
  },
}
