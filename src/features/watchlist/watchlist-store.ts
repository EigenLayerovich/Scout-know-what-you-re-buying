import { $watchlist, watchLimit, type WatchItem } from '@/features/core/storage'
import type { ScanReport } from '@/features/scan/scan-types'

export type ToggleResult = { ok: true; watching: boolean } | { ok: false; reason: 'limit' }

export function toggleWatch(report: ScanReport): ToggleResult {
  const list = $watchlist.get()
  if (list.some((w) => w.mint === report.mint)) {
    $watchlist.set(list.filter((w) => w.mint !== report.mint))
    return { ok: true, watching: false }
  }
  if (list.length >= watchLimit()) return { ok: false, reason: 'limit' }
  const item: WatchItem = {
    mint: report.mint,
    symbol: report.token.symbol,
    name: report.token.name,
    image: report.token.image,
    score: report.score,
    verdict: report.verdict,
    addedAt: Date.now(),
    baseLiquidityUsd: report.totalLiquidityUsd || null,
    basePriceUsd: report.token.priceUsd,
    lastPriceUsd: report.token.priceUsd,
    lastLiquidityUsd: report.totalLiquidityUsd || null,
    lastCheckedAt: Date.now(),
    lastAlertAt: null,
  }
  $watchlist.set([item, ...list])
  return { ok: true, watching: true }
}

export function removeWatch(mint: string) {
  $watchlist.set($watchlist.get().filter((w) => w.mint !== mint))
}
