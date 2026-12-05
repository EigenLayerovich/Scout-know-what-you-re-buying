// Run with: node --test src/features/buy/guardrails.test.ts
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { buyPolicy, clampSol } from './guardrails.ts'
import type { RiskCheck, ScanReport, Verdict } from '../scan/scan-types.ts'

function report(verdict: Verdict, fails: string[] = []): ScanReport {
  const checks = fails.map((id) => ({ id, label: id, status: 'fail', value: '', detail: '', source: '' }) as RiskCheck)
  return { verdict, score: verdict === 'danger' ? 10 : 80, headline: 'x', checks } as unknown as ScanReport
}

test('clean tokens trade freely with tight slippage', () => {
  const p = buyPolicy(report('clean'), { ok: true, roundTripLossPct: 1.2 })
  assert.equal(p.blocked, null)
  assert.equal(p.maxSol, null)
  assert.equal(p.slippageBps, 100)
})

test('high risk caps size and requires acknowledgement', () => {
  const p = buyPolicy(report('high'), { ok: true, roundTripLossPct: 3 })
  assert.equal(p.maxSol, 0.1)
  assert.ok(p.requireAck)
})

test('danger is blocked but overridable', () => {
  const p = buyPolicy(report('danger'), { ok: true, roundTripLossPct: 3 })
  assert.ok(p.blocked)
  assert.ok(p.overridable)
  assert.equal(p.maxSol, 0.05)
})

test('honeypot, freeze authority and no exit route can never be overridden', () => {
  for (const r of [report('clean', ['honeypot']), report('caution', ['freeze'])]) {
    const p = buyPolicy(r, null)
    assert.ok(p.blocked)
    assert.equal(p.overridable, false)
  }
  const noExit = buyPolicy(report('clean'), { ok: false, roundTripLossPct: null })
  assert.match(noExit.blocked!, /no route/)
  assert.equal(noExit.overridable, false)
})

test('hidden tax detected by the round trip blocks a clean-looking token', () => {
  const p = buyPolicy(report('clean'), { ok: true, roundTripLossPct: 40 })
  assert.match(p.blocked!, /40%/)
  assert.ok(p.overridable)
  const mild = buyPolicy(report('clean'), { ok: true, roundTripLossPct: 12 })
  assert.equal(mild.blocked, null)
  assert.ok(mild.requireAck)
})

test('clampSol respects the cap and keeps fee headroom', () => {
  const p = buyPolicy(report('high'), null)
  assert.equal(clampSol(1, p, 5), 0.1)
  assert.equal(clampSol(1, buyPolicy(report('clean'), null), 0.25), 0.24)
  assert.equal(clampSol(1, p, 0.005), 0)
})
