/**
 * Live smoke test of the proxy handler.
 *   COINGECKO_API_KEY=... node test/smoke.ts <mint> [<mint> ...]
 * Without a key it maps calls onto GeckoTerminal's public API (same schema, lower rate limit,
 * no top_holders) so the scoring can be eyeballed before your key arrives.
 */
import { handle } from '../src/index.ts'

const key = process.env.COINGECKO_API_KEY
const mints = process.argv.slice(2)
if (!mints.length) {
  console.error('usage: node test/smoke.ts <mint> [...]')
  process.exit(1)
}

if (!key) {
  const real = globalThis.fetch
  globalThis.fetch = ((input: RequestInfo | URL, init?: RequestInit) =>
    real(String(input).replace('https://pro-api.coingecko.com/api/v3/onchain', 'https://api.geckoterminal.com/api/v2'), {
      headers: { accept: 'application/json' },
    })) as typeof fetch
  console.log('(no COINGECKO_API_KEY: using GeckoTerminal public API)\n')
}

for (const mint of mints) {
  const res = await handle(new Request(`https://local/v1/scan/${mint}`), { COINGECKO_API_KEY: key ?? 'public' })
  const r = await res.json()
  if (res.status !== 200) {
    console.log(mint, res.status, r)
    continue
  }
  console.log(`${r.token.symbol} (${r.token.name})  score ${r.score}  ${r.verdict.toUpperCase()}  — ${r.headline}`)
  for (const c of r.checks) console.log(`  ${c.status.padEnd(7)} ${c.label.padEnd(26)} ${c.value}`)
  console.log(`  candles: ${r.candles.length}, trades: ${r.trades?.count ?? 0}, holders listed: ${r.holders.length}\n`)
}
