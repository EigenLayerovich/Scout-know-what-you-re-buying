// Run with: node --test src/features/scan/parse-input.test.ts
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { isSolanaAddress, parseInput } from './parse-input.ts'

const BONK = 'DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263'
const PUMP = '8qaUqpEvLPLL7Yy8Qrh9U3Bm2XfQgaHRRSc3iDe7pump'
const POOL = '5zpyutJu9ee6jFymDGoK7F6S5Kczqtc9FomP3ueKuyA9'
const USDC = 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v'

test('validates 32-byte base58 keys', () => {
  assert.ok(isSolanaAddress(BONK))
  assert.ok(isSolanaAddress(PUMP))
  assert.ok(isSolanaAddress('11111111111111111111111111111111'))
  assert.ok(!isSolanaAddress('ThisIsNotAnAddressButLooksLongEnough123'))
  assert.ok(!isSolanaAddress(BONK + 'abc'))
})

test('raw address', () => {
  assert.deepEqual(parseInput(BONK).candidates.map((c) => c.address), [BONK])
})

test('tweet with CA and cashtag', () => {
  const r = parseInput(`$PNIS is sending 🚀🚀\nCA: ${PUMP}\nNFA dyor`)
  assert.equal(r.candidates[0].address, PUMP)
  assert.equal(r.candidates[0].hint, 'token')
})

test('dexscreener link is a pool', () => {
  const r = parseInput(`look at this https://dexscreener.com/solana/${POOL.toLowerCase()}`)
  // dexscreener lowercases pool addresses: lowercase is not valid base58 of the same key, so it must not crash
  assert.ok(Array.isArray(r.candidates))
  const r2 = parseInput(`https://dexscreener.com/solana/${POOL}?maker=x`)
  assert.deepEqual(r2.candidates[0], { address: POOL, source: 'DexScreener', hint: 'pool' })
})

test('explorer, launchpad and terminal links', () => {
  assert.equal(parseInput(`https://pump.fun/coin/${PUMP}`).candidates[0].source, 'pump.fun')
  assert.equal(parseInput(`https://birdeye.so/token/${BONK}?chain=solana`).candidates[0].hint, 'token')
  assert.equal(parseInput(`https://solscan.io/token/${BONK}#holders`).candidates[0].address, BONK)
  assert.equal(parseInput(`https://jup.ag/swap/SOL-${BONK}`).candidates[0].address, BONK)
  assert.equal(parseInput(`https://gmgn.ai/sol/token/abc123_${PUMP}`).candidates[0].address, PUMP)
  assert.equal(parseInput(`https://www.geckoterminal.com/solana/pools/${POOL}`).candidates[0].hint, 'pool')
  assert.equal(parseInput(`https://raydium.io/swap/?inputMint=sol&outputMint=${BONK}`).candidates[0].address, BONK)
})

test('Solana Pay URI uses spl-token', () => {
  const r = parseInput(`solana:${POOL}?amount=5&spl-token=${USDC}&label=Coffee`)
  assert.deepEqual(r.candidates, [{ address: USDC, source: 'Solana Pay', hint: 'token' }])
})

test('multiple addresses in a Telegram message are all offered, wSOL ignored', () => {
  const r = parseInput(`new calls:\n1) ${PUMP}\n2) ${BONK}\nquote: So11111111111111111111111111111111111111112`)
  assert.deepEqual(r.candidates.map((c) => c.address), [PUMP, BONK])
})

test('falls back to search query', () => {
  assert.equal(parseInput('gm, what do you think of $WIF today?').query, 'WIF')
  assert.equal(parseInput('bonk').query, 'bonk')
  assert.equal(parseInput('').query, null)
})
