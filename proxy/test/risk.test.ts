import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { buildReport } from '../src/risk.ts'
import { handle } from '../src/index.ts'

const fx = (n: string) => JSON.parse(readFileSync(new URL(`./fixtures/${n}.json`, import.meta.url), 'utf8'))
const BONK = 'DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263'
const NOW = Date.parse('2026-12-05T17:00:00Z')

const rugInfo = (over: Record<string, unknown>) => ({
  data: {
    attributes: {
      name: 'Rug',
      symbol: 'RUG',
      gt_score: 12,
      holders: { count: 40, distribution_percentage: { top_10: '88', '11_20': '6', '21_40': '3', rest: '3' } },
      mint_authority: 'no',
      freeze_authority: 'no',
      is_honeypot: 'no',
      developer_holding_percentage: '35',
      websites: [],
      ...over,
    },
  },
})
const tinyPool = {
  data: [
    {
      attributes: {
        address: 'PooL1111111111111111111111111111111111111111',
        name: 'RUG / SOL',
        reserve_in_usd: '4200',
        market_cap_usd: '900000',
        pool_created_at: '2026-12-05T16:40:00Z',
        price_change_percentage: { h1: '-55', h24: '-55' },
        transactions: {
          h1: { buys: 10, sells: 60, buyers: 5, sellers: 20 },
          h24: { buys: 12, sells: 61, buyers: 6, sellers: 20 },
        },
        volume_usd: { h1: '30000', h24: '400000' },
      },
      relationships: { dex: { data: { id: 'pumpswap' } } },
    },
  ],
}

test('real BONK data scores as a healthy token', () => {
  const r = buildReport({
    mint: BONK,
    info: fx('info'),
    token: null,
    pools: fx('pools'),
    holders: null,
    trades: fx('trades'),
    ohlcv: fx('ohlcv'),
    now: NOW,
  })
  assert.equal(r.token.symbol, 'Bonk')
  assert.equal(r.attribution, 'Data by CoinGecko API')
  assert.ok(r.score >= 55, `score ${r.score}`)
  assert.ok(['clean', 'caution'].includes(r.verdict))
  assert.equal(r.checks.find((c) => c.id === 'freeze')?.status, 'pass')
  assert.equal(r.checks.find((c) => c.id === 'mint')?.status, 'pass')
  assert.ok(r.pools.length > 0 && r.totalLiquidityUsd > 0)
  assert.ok(r.trades && r.trades.count > 0)
  assert.ok(r.candles.length > 0 && r.candles[0][0] < r.candles.at(-1)![0], 'candles sorted ascending')
})

test('active freeze authority caps the score at danger', () => {
  const r = buildReport({ mint: BONK, info: rugInfo({ freeze_authority: 'yes', gt_score: 90 }), token: null, pools: fx('pools'), holders: null, trades: null, ohlcv: null, now: NOW })
  assert.ok(r.score <= 15)
  assert.equal(r.verdict, 'danger')
  assert.match(r.headline, /freeze authority/)
})

test('honeypot is critical', () => {
  const r = buildReport({ mint: BONK, info: rugInfo({ is_honeypot: 'yes' }), token: null, pools: fx('pools'), holders: null, trades: null, ohlcv: null, now: NOW })
  assert.equal(r.verdict, 'danger')
})

test('active mint authority caps at 40', () => {
  const r = buildReport({ mint: BONK, info: { data: { attributes: { ...fx('info').data.attributes, mint_authority: 'yes' } } }, token: null, pools: fx('pools'), holders: null, trades: null, ohlcv: null, now: NOW })
  assert.ok(r.score <= 40, `score ${r.score}`)
})

test('fresh, thin, concentrated, dumping token is flagged on every axis', () => {
  const r = buildReport({ mint: BONK, info: rugInfo({}), token: null, pools: tinyPool, holders: null, trades: null, ohlcv: null, now: NOW })
  const status = Object.fromEntries(r.checks.map((c) => [c.id, c.status]))
  assert.equal(status.liquidity, 'fail')
  assert.equal(status.liq_ratio, 'fail')
  assert.equal(status.concentration, 'fail')
  assert.equal(status.dev, 'fail')
  assert.equal(status.age, 'fail')
  assert.equal(status.pressure, 'fail')
  assert.equal(status.traders, 'fail')
  assert.equal(status.gt, 'fail')
  assert.equal(r.verdict, 'danger')
})

test('no pools means you cannot exit', () => {
  const r = buildReport({ mint: BONK, info: fx('info'), token: null, pools: { data: [] }, holders: null, trades: null, ohlcv: null, now: NOW })
  assert.equal(r.checks.find((c) => c.id === 'liquidity')?.status, 'fail')
  assert.ok(r.score < 30)
})

test('top_holders excludes liquidity accounts from concentration', () => {
  const holders = {
    data: {
      attributes: {
        holders: [
          { rank: 1, address: 'A', label: 'Raydium Authority V4', percentage: '60' },
          { rank: 2, address: 'B', label: null, percentage: '4' },
          { rank: 3, address: 'C', label: null, percentage: '3' },
        ],
      },
    },
  }
  const r = buildReport({ mint: BONK, info: fx('info'), token: null, pools: fx('pools'), holders, trades: null, ohlcv: null, now: NOW })
  const c = r.checks.find((x) => x.id === 'concentration')!
  assert.equal(c.value, '7.0%')
  assert.equal(c.status, 'pass')
  assert.equal(r.checks.find((x) => x.id === 'whale')?.value, '4.0%')
})

/* ---------- HTTP handler ---------- */

const env = { COINGECKO_API_KEY: 'test-key' }

function mockFetch(routes: Record<string, unknown>) {
  const calls: { url: string; key: string | null }[] = []
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input)
    const headers = new Headers(init?.headers)
    calls.push({ url, key: headers.get('x-cg-pro-api-key') })
    const hit = Object.entries(routes).find(([k]) => url.includes(k))
    return hit ? new Response(JSON.stringify(hit[1]), { status: 200 }) : new Response('{}', { status: 404 })
  }) as typeof fetch
  return calls
}

test('GET /v1/scan returns an attributed report and sends the key upstream only', async () => {
  const pools = fx('pools')
  const top = [...pools.data].sort((a: any, b: any) => Number(b.attributes.volume_usd.h24) - Number(a.attributes.volume_usd.h24))[0].attributes.address
  const calls = mockFetch({
    [`/tokens/${BONK}/info`]: fx('info'),
    [`/tokens/${BONK}/pools`]: pools,
    [`/pools/${top}/trades`]: fx('trades'),
    [`/pools/${top}/ohlcv`]: fx('ohlcv'),
  })
  const res = await handle(new Request(`https://proxy.test/v1/scan/${BONK}`), env)
  assert.equal(res.status, 200)
  const body = await res.json()
  assert.equal(body.attribution, 'Data by CoinGecko API')
  assert.ok(body.checks.length >= 10)
  assert.ok(calls.every((c) => c.url.startsWith('https://pro-api.coingecko.com/api/v3/onchain/') && c.key === 'test-key'))
  assert.ok(!JSON.stringify(body).includes('test-key'))
})

test('rejects bad mints, other methods and missing config', async () => {
  mockFetch({})
  assert.equal((await handle(new Request('https://p.test/v1/scan/not-a-mint'), env)).status, 400)
  assert.equal((await handle(new Request(`https://p.test/v1/scan/${BONK}`, { method: 'POST' }), env)).status, 405)
  assert.equal((await handle(new Request(`https://p.test/v1/scan/${BONK}`), { COINGECKO_API_KEY: '' })).status, 500)
  assert.equal((await handle(new Request('https://p.test/v1/anything/else'), env)).status, 404)
})

test('unknown token returns 404', async () => {
  mockFetch({})
  assert.equal((await handle(new Request(`https://p.test/v1/scan/${BONK}`), env)).status, 404)
})

test('a pool address resolves to its base token', async () => {
  const pools = fx('pools')
  const POOL = '5zpyutJu9ee6jFymDGoK7F6S5Kczqtc9FomP3ueKuyA9'
  mockFetch({
    [`/pools/${POOL}`]: {
      data: {
        relationships: {
          base_token: { data: { id: `solana_${BONK}` } },
          quote_token: { data: { id: 'solana_So11111111111111111111111111111111111111112' } },
        },
      },
    },
    [`/tokens/${BONK}/info`]: fx('info'),
    [`/tokens/${BONK}/pools`]: pools,
  })
  const res = await handle(new Request(`https://p.test/v1/scan/${POOL}`), env)
  assert.equal(res.status, 200)
  const body = await res.json()
  assert.equal(body.mint, BONK)
  assert.equal(body.resolvedFrom, POOL)
})
