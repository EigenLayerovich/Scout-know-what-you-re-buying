import * as BackgroundTask from 'expo-background-task'
import * as Notifications from 'expo-notifications'
import * as TaskManager from 'expo-task-manager'
import { Platform } from 'react-native'

import { fmtPrice, fmtUsd } from '@/features/core/format'
import { $settings, $watchlist, KEYS, readPersisted, type AppSettings, type WatchItem } from '@/features/core/storage'
import { scoutApi } from '@/features/scan/scout-api'

export const ALERT_TASK = 'scout-watchlist-alerts'
const CHANNEL = 'scout-alerts'
const COOLDOWN_MS = 60 * 60 * 1000

Notifications.setNotificationHandler({
  handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: true, shouldSetBadge: false }),
})

export interface AlertDecision {
  kind: 'liquidity' | 'price'
  title: string
  body: string
}

/** Pure rule evaluation, shared by the background task and the "check now" button. */
export function evaluate(item: WatchItem, priceUsd: number | null, liquidityUsd: number | null, s: AppSettings, now = Date.now()): AlertDecision | null {
  if (item.lastAlertAt && now - item.lastAlertAt < COOLDOWN_MS) return null
  if (item.baseLiquidityUsd && liquidityUsd !== null) {
    const drop = (1 - liquidityUsd / item.baseLiquidityUsd) * 100
    if (drop >= s.liquidityDropPct) {
      return {
        kind: 'liquidity',
        title: `🚨 $${item.symbol}: liquidity pulled ${drop.toFixed(0)}%`,
        body: `Pool liquidity fell from ${fmtUsd(item.baseLiquidityUsd)} to ${fmtUsd(liquidityUsd)}. Tap to re-scan and exit.`,
      }
    }
  }
  if (item.basePriceUsd && priceUsd !== null) {
    const move = (priceUsd / item.basePriceUsd - 1) * 100
    if (Math.abs(move) >= s.priceMovePct) {
      return {
        kind: 'price',
        title: `${move > 0 ? '📈' : '📉'} $${item.symbol} ${move > 0 ? '+' : ''}${move.toFixed(0)}%`,
        body: `Now ${fmtPrice(priceUsd)} (was ${fmtPrice(item.basePriceUsd)}). Tap for a fresh safety check.`,
      }
    }
  }
  return null
}

async function notify(d: AlertDecision, mint: string) {
  await ensureChannel()
  await Notifications.scheduleNotificationAsync({
    content: { title: d.title, body: d.body, data: { mint }, sound: 'default' },
    trigger: Platform.OS === 'android' ? { channelId: CHANNEL, seconds: 1, type: Notifications.SchedulableTriggerInputTypes.TIME_INTERVAL } : null,
  })
}

async function ensureChannel() {
  if (Platform.OS !== 'android') return
  await Notifications.setNotificationChannelAsync(CHANNEL, {
    name: 'Watchlist alerts',
    // eslint-disable-next-line import/namespace -- re-exported enum the resolver misses
    importance: Notifications.AndroidImportance.HIGH,
    vibrationPattern: [0, 200, 120, 200],
    lightColor: '#B7F34A',
  })
}

/** Poll CoinGecko (through the proxy) for every watched token and fire alerts. */
export async function checkWatchlist(): Promise<number> {
  const list = readPersisted<WatchItem[]>(KEYS.watchlist, [])
  if (!list.length) return 0
  const settings = readPersisted<AppSettings>(KEYS.settings, $settings.get())
  const { quotes } = await scoutApi.watch(list.map((w) => w.mint))
  const now = Date.now()
  let fired = 0
  const updates = new Map<string, Partial<WatchItem>>()
  for (const item of list) {
    const q = quotes.find((x) => x.mint === item.mint)
    if (!q) continue
    const patch: Partial<WatchItem> = { lastPriceUsd: q.priceUsd, lastLiquidityUsd: q.liquidityUsd, lastCheckedAt: now }
    const decision = settings.alertsEnabled ? evaluate(item, q.priceUsd, q.liquidityUsd, settings, now) : null
    if (decision) {
      await notify(decision, item.mint)
      fired++
      // Re-baseline so the same move does not alert again.
      Object.assign(patch, { lastAlertAt: now, baseLiquidityUsd: q.liquidityUsd, basePriceUsd: q.priceUsd })
    }
    updates.set(item.mint, patch)
  }
  // Merge onto the latest list in case the user edited it while we were fetching.
  $watchlist.set(readPersisted<WatchItem[]>(KEYS.watchlist, list).map((w) => ({ ...w, ...updates.get(w.mint) })))
  return fired
}

TaskManager.defineTask(ALERT_TASK, async () => {
  try {
    await checkWatchlist()
    return BackgroundTask.BackgroundTaskResult.Success
  } catch {
    return BackgroundTask.BackgroundTaskResult.Failed
  }
})

export async function enableAlerts(): Promise<boolean> {
  const perm = await Notifications.requestPermissionsAsync()
  if (!perm.granted) return false
  await ensureChannel()
  if (!(await TaskManager.isTaskRegisteredAsync(ALERT_TASK))) {
    // Android's WorkManager runs this at most every 15 minutes, also when Scout is closed.
    await BackgroundTask.registerTaskAsync(ALERT_TASK, { minimumInterval: 15 })
  }
  $settings.set({ ...$settings.get(), alertsEnabled: true })
  return true
}

export async function disableAlerts() {
  if (await TaskManager.isTaskRegisteredAsync(ALERT_TASK)) await BackgroundTask.unregisterTaskAsync(ALERT_TASK)
  $settings.set({ ...$settings.get(), alertsEnabled: false })
}

/** Demo helper: shows exactly what a liquidity-pull alert looks like, using live numbers. */
export async function sendTestAlert(item: WatchItem) {
  const perm = await Notifications.requestPermissionsAsync()
  if (!perm.granted) return false
  const liq = item.lastLiquidityUsd ?? item.baseLiquidityUsd
  await notify(
    {
      kind: 'liquidity',
      title: `🚨 $${item.symbol}: liquidity pulled 62% (test)`,
      body: `Test alert. Live liquidity is ${fmtUsd(liq)}. Tap to re-scan with fresh CoinGecko data.`,
    },
    item.mint,
  )
  return true
}
