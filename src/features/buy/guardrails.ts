import type { ScanReport } from '../scan/scan-types.ts'

export interface ExitSummary {
  ok: boolean
  roundTripLossPct: number | null
}

export interface BuyPolicy {
  slippageBps: number
  /** Largest position Scout lets you open, in SOL (null = no cap beyond balance) */
  maxSol: number | null
  /** User must tick "I've read the red flags" */
  requireAck: boolean
  /** Reason the buy is blocked, if it is */
  blocked: string | null
  /** A blocked buy can be overridden with a long press (never for honeypots / freezes / no exit) */
  overridable: boolean
  notes: string[]
}

const failed = (r: ScanReport, id: string) => r.checks.some((c) => c.id === id && c.status === 'fail')

export function buyPolicy(report: ScanReport, exit: ExitSummary | null): BuyPolicy {
  const notes: string[] = []
  let p: BuyPolicy
  switch (report.verdict) {
    case 'clean':
      p = { slippageBps: 100, maxSol: null, requireAck: false, blocked: null, overridable: false, notes }
      break
    case 'caution':
      p = { slippageBps: 200, maxSol: 1, requireAck: false, blocked: null, overridable: false, notes }
      notes.push('Caution: position capped at 1 SOL.')
      break
    case 'high':
      p = { slippageBps: 500, maxSol: 0.1, requireAck: true, blocked: null, overridable: false, notes }
      notes.push('High risk: position capped at 0.1 SOL.')
      break
    default:
      p = {
        slippageBps: 800,
        maxSol: 0.05,
        requireAck: true,
        blocked: `Scout scored this ${report.score}/100: ${report.headline}`,
        overridable: true,
        notes,
      }
  }

  // Hard stops: no override, ever.
  if (failed(report, 'honeypot')) return { ...p, blocked: 'Flagged as a honeypot. You would not be able to sell.', overridable: false }
  if (failed(report, 'freeze')) return { ...p, blocked: 'Freeze authority is active. The creator can lock your tokens.', overridable: false }
  if (exit && !exit.ok) return { ...p, blocked: 'There is no route to sell this token back. Buying would trap your SOL.', overridable: false }

  if (exit?.roundTripLossPct != null) {
    if (exit.roundTripLossPct > 25) {
      return {
        ...p,
        blocked: `Buying and selling right away would lose ${exit.roundTripLossPct.toFixed(0)}%: a hidden tax or almost no liquidity.`,
        overridable: true,
        maxSol: Math.min(p.maxSol ?? 0.05, 0.05),
        requireAck: true,
      }
    }
    if (exit.roundTripLossPct > 8) {
      notes.push(`Round trip costs ${exit.roundTripLossPct.toFixed(1)}%, so the price must rise that much before you break even.`)
      p = { ...p, requireAck: true }
    }
  }
  if (failed(report, 'mint')) notes.push('Mint authority is active: supply can be inflated.')
  return p
}

/** Clamp an amount to the policy and the wallet balance (keeps 0.01 SOL for fees and rent). */
export function clampSol(amount: number, policy: BuyPolicy, balanceSol: number | null): number {
  let a = amount
  if (policy.maxSol !== null) a = Math.min(a, policy.maxSol)
  if (balanceSol !== null) a = Math.min(a, Math.max(0, balanceSol - 0.01))
  return Math.max(0, Math.floor(a * 1e4) / 1e4)
}
