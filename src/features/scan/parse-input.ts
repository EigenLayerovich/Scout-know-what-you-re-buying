/**
 * Pulls Solana token candidates out of whatever the user shared, selected, scanned or pasted:
 * tweets, Telegram messages, explorer / DEX / launchpad links, Solana Pay URIs and raw addresses.
 * Pure TypeScript (no React Native imports) so it is unit tested with `node --test`.
 */

export type CandidateHint = 'token' | 'pool' | 'unknown'

export interface Candidate {
  address: string
  /** Where we found it, shown to the user when there is more than one */
  source: string
  hint: CandidateHint
}

export interface ParsedInput {
  candidates: Candidate[]
  /** Fallback search query ($CASHTAG or a short name) when no address was found */
  query: string | null
}

const B58 = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz'
const B58_RE = /[1-9A-HJ-NP-Za-km-z]{32,44}/g

/** True when the string decodes to exactly 32 bytes (a Solana public key). */
export function isSolanaAddress(s: string): boolean {
  if (!/^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(s)) return false
  const bytes: number[] = [0]
  for (const ch of s) {
    let carry = B58.indexOf(ch)
    for (let i = 0; i < bytes.length; i++) {
      carry += bytes[i] * 58
      bytes[i] = carry & 0xff
      carry >>= 8
    }
    while (carry > 0) {
      bytes.push(carry & 0xff)
      carry >>= 8
    }
  }
  let leadingZeros = 0
  for (const ch of s) {
    if (ch !== '1') break
    leadingZeros++
  }
  // trim the most-significant zero bytes produced by the algorithm
  while (bytes.length > 0 && bytes[bytes.length - 1] === 0) bytes.pop()
  return bytes.length + leadingZeros === 32
}

/** Known non-token program / system addresses that show up in links and messages. */
const IGNORE = new Set([
  'So11111111111111111111111111111111111111112', // wSOL: scanning SOL itself is not useful
  '11111111111111111111111111111111',
  'TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA',
  'TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb',
  'ATokenGPvbdGVxr1b2hvZbsiqW5xWH25efTNsLJA8knL',
])

interface UrlRule {
  host: RegExp
  path: RegExp
  hint: CandidateHint
  source: string
}

/** Path patterns per site. Capture group 1 is the address. */
const URL_RULES: UrlRule[] = [
  { host: /(^|\.)dexscreener\.com$/, path: /^\/solana\/([1-9A-HJ-NP-Za-km-z]{32,44})/i, hint: 'pool', source: 'DexScreener' },
  { host: /(^|\.)geckoterminal\.com$/, path: /^\/solana\/pools\/([1-9A-HJ-NP-Za-km-z]{32,44})/, hint: 'pool', source: 'GeckoTerminal' },
  { host: /(^|\.)geckoterminal\.com$/, path: /^\/solana\/tokens\/([1-9A-HJ-NP-Za-km-z]{32,44})/, hint: 'token', source: 'GeckoTerminal' },
  { host: /(^|\.)birdeye\.so$/, path: /^\/(?:token|solana\/token)\/([1-9A-HJ-NP-Za-km-z]{32,44})/, hint: 'token', source: 'Birdeye' },
  { host: /(^|\.)pump\.fun$/, path: /^\/(?:coin\/)?([1-9A-HJ-NP-Za-km-z]{32,44})/, hint: 'token', source: 'pump.fun' },
  { host: /(^|\.)solscan\.io$/, path: /^\/token\/([1-9A-HJ-NP-Za-km-z]{32,44})/, hint: 'token', source: 'Solscan' },
  { host: /(^|\.)solscan\.io$/, path: /^\/account\/([1-9A-HJ-NP-Za-km-z]{32,44})/, hint: 'unknown', source: 'Solscan' },
  { host: /(^|\.)jup\.ag$/, path: /^\/(?:tokens|swap\/[^-/]+-)\/?([1-9A-HJ-NP-Za-km-z]{32,44})/, hint: 'token', source: 'Jupiter' },
  { host: /(^|\.)gmgn\.ai$/, path: /^\/sol\/token\/(?:[A-Za-z0-9]+_)?([1-9A-HJ-NP-Za-km-z]{32,44})/, hint: 'token', source: 'GMGN' },
  { host: /(^|\.)axiom\.trade$/, path: /^\/(?:meme|t)\/([1-9A-HJ-NP-Za-km-z]{32,44})/, hint: 'pool', source: 'Axiom' },
  { host: /(^|\.)photon-sol\.tinyastro\.io$/, path: /^\/[a-z]{2}\/lp\/([1-9A-HJ-NP-Za-km-z]{32,44})/, hint: 'pool', source: 'Photon' },
  { host: /(^|\.)raydium\.io$/, path: /./, hint: 'token', source: 'Raydium' }, // address lives in the query string
  { host: /(^|\.)coingecko\.com$/, path: /./, hint: 'token', source: 'CoinGecko' },
]

function push(out: Candidate[], c: Candidate) {
  if (IGNORE.has(c.address) || !isSolanaAddress(c.address)) return
  const existing = out.find((x) => x.address === c.address)
  if (existing) {
    if (existing.hint === 'unknown' && c.hint !== 'unknown') existing.hint = c.hint
    return
  }
  out.push(c)
}

function fromUrl(raw: string, out: Candidate[]) {
  let url: URL
  try {
    url = new URL(raw)
  } catch {
    return
  }
  const host = url.hostname.toLowerCase()
  for (const rule of URL_RULES) {
    if (!rule.host.test(host)) continue
    const m = url.pathname.match(rule.path)
    if (m?.[1]) {
      push(out, { address: m[1], source: rule.source, hint: rule.hint })
      return
    }
    // Some sites put the mint in the query string (?outputMint=, ?inputCurrency=, ?address=)
    for (const [, v] of url.searchParams) {
      for (const a of v.match(B58_RE) ?? []) push(out, { address: a, source: rule.source, hint: 'token' })
    }
    for (const a of url.pathname.match(B58_RE) ?? []) push(out, { address: a, source: rule.source, hint: 'unknown' })
    return
  }
  // Unknown site: any address in the path or query
  for (const a of `${url.pathname} ${url.search}`.match(B58_RE) ?? []) push(out, { address: a, source: host, hint: 'unknown' })
}

/** solana:<recipient>?amount=1&spl-token=<mint>  (Solana Pay) */
function fromSolanaPay(raw: string, out: Candidate[]) {
  const m = raw.match(/^solana:([1-9A-HJ-NP-Za-km-z]{32,44})(\?.*)?$/)
  if (!m) return false
  const params = new URLSearchParams(m[2]?.slice(1) ?? '')
  const mint = params.get('spl-token')
  if (mint) push(out, { address: mint, source: 'Solana Pay', hint: 'token' })
  else push(out, { address: m[1], source: 'Solana Pay', hint: 'unknown' })
  return true
}

export function parseInput(input: string | null | undefined): ParsedInput {
  const text = (input ?? '').trim()
  const out: Candidate[] = []
  if (!text) return { candidates: [], query: null }

  if (fromSolanaPay(text, out)) return { candidates: out, query: null }

  // 1. URLs first: they tell us whether an address is a pool or a token
  const urls = text.match(/https?:\/\/[^\s<>"')\]]+/gi) ?? []
  for (const u of urls) fromUrl(u.replace(/[.,!?]+$/, ''), out)

  // 2. Bare addresses anywhere in the remaining text
  const rest = urls.reduce((t, u) => t.replace(u, ' '), text)
  for (const a of rest.match(B58_RE) ?? []) push(out, { address: a, source: 'text', hint: 'unknown' })

  // Launchpad suffixes are a strong token signal
  for (const c of out) if (c.hint === 'unknown' && /(pump|bonk|moon)$/.test(c.address)) c.hint = 'token'

  if (out.length) return { candidates: out, query: null }

  // 3. Fallback: a $CASHTAG, or a short phrase we can search for
  const cashtag = text.match(/\$([A-Za-z][A-Za-z0-9]{1,15})\b/)
  if (cashtag) return { candidates: [], query: cashtag[1] }
  if (text.length <= 40 && !/\s{2,}/.test(text) && !urls.length) return { candidates: [], query: text }
  return { candidates: [], query: null }
}

export const shortAddress = (a: string, n = 4) => (a.length > 2 * n + 1 ? `${a.slice(0, n)}…${a.slice(-n)}` : a)
