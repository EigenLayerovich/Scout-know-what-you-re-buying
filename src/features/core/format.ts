export function fmtUsd(v: number | null | undefined, opts: { compact?: boolean } = {}): string {
  if (v === null || v === undefined || !Number.isFinite(v)) return '—'
  const a = Math.abs(v)
  const compact = opts.compact ?? true
  if (compact && a >= 1e9) return `$${(v / 1e9).toFixed(2)}B`
  if (compact && a >= 1e6) return `$${(v / 1e6).toFixed(2)}M`
  if (compact && a >= 1e4) return `$${(v / 1e3).toFixed(1)}K`
  if (a >= 1) return `$${v.toLocaleString('en-US', { maximumFractionDigits: 2, minimumFractionDigits: 2 })}`
  return fmtPrice(v)
}

/** Memecoin prices: $0.0₅1643 style subscript zeros keeps tiny prices readable. */
export function fmtPrice(v: number | null | undefined): string {
  if (v === null || v === undefined || !Number.isFinite(v)) return '—'
  if (v >= 1) return `$${v.toLocaleString('en-US', { maximumFractionDigits: 4 })}`
  if (v === 0) return '$0'
  const s = v.toFixed(20)
  const m = s.match(/^0\.(0*)(\d{1,4})/)
  if (!m) return `$${v.toPrecision(4)}`
  const zeros = m[1].length
  if (zeros < 4) return `$${v.toPrecision(4).replace(/0+$/, '')}`
  const sub = String(zeros)
    .split('')
    .map((d) => '₀₁₂₃₄₅₆₇₈₉'[Number(d)])
    .join('')
  return `$0.0${sub}${m[2]}`
}

export function fmtPct(v: number | null | undefined, digits = 1, signed = true): string {
  if (v === null || v === undefined || !Number.isFinite(v)) return '—'
  return `${signed && v > 0 ? '+' : ''}${v.toFixed(digits)}%`
}

export function timeAgo(iso: string | number): string {
  const t = typeof iso === 'number' ? iso : Date.parse(iso)
  if (!Number.isFinite(t)) return ''
  const s = Math.max(0, (Date.now() - t) / 1000)
  if (s < 60) return `${Math.round(s)}s`
  if (s < 3600) return `${Math.round(s / 60)}m`
  if (s < 86400) return `${Math.round(s / 3600)}h`
  return `${Math.round(s / 86400)}d`
}

export function fmtAmount(v: number, maxDigits = 4): string {
  if (!Number.isFinite(v)) return '—'
  const a = Math.abs(v)
  if (a >= 1e9) return `${(v / 1e9).toFixed(2)}B`
  if (a >= 1e6) return `${(v / 1e6).toFixed(2)}M`
  if (a >= 1e3) return `${(v / 1e3).toFixed(1)}K`
  return v.toLocaleString('en-US', { maximumFractionDigits: maxDigits })
}
