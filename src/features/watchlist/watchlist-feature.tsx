import Ionicons from '@expo/vector-icons/Ionicons'
import { useStore } from '@nanostores/react'
import { useMutation } from '@tanstack/react-query'
import { useRouter } from 'expo-router'
import { useEffect } from 'react'
import { Alert, AppState, Pressable, RefreshControl, ScrollView, StyleSheet, Switch, Text, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'

import { fmtPct, fmtPrice, fmtUsd, timeAgo } from '@/features/core/format'
import { $pro, $settings, $watchlist, FREE_WATCH_LIMIT } from '@/features/core/storage'
import { colors } from '@/features/core/theme'
import { Attribution, Card, Pill, PrimaryButton, SectionTitle, TokenAvatar, VerdictBadge } from '@/features/scan/ui/scan-ui'
import { checkWatchlist, disableAlerts, enableAlerts, sendTestAlert } from '@/features/watchlist/alerts'
import { removeWatch } from '@/features/watchlist/watchlist-store'

export function WatchlistFeature() {
  const router = useRouter()
  const insets = useSafeAreaInsets()
  const list = useStore($watchlist)
  const settings = useStore($settings)
  const pro = useStore($pro)
  const check = useMutation({ mutationFn: checkWatchlist })

  // Refresh whenever the app comes back to the foreground.
  useEffect(() => {
    if (list.length) check.mutate()
    const sub = AppState.addEventListener('change', (s) => s === 'active' && $watchlist.get().length && check.mutate())
    return () => sub.remove()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const toggleAlerts = async (on: boolean) => {
    if (!on) return disableAlerts()
    const ok = await enableAlerts()
    if (!ok) Alert.alert('Notifications are off', 'Allow notifications for Scout in Android settings to get alerts.')
  }

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: colors.bg }}
      contentContainerStyle={{ padding: 16, paddingTop: insets.top + 12, gap: 14, paddingBottom: 32 }}
      refreshControl={<RefreshControl refreshing={check.isPending} onRefresh={() => check.mutate()} tintColor={colors.accent} />}
    >
      <Text style={st.title}>Watchlist</Text>

      <Card>
        <View style={st.row}>
          <Ionicons name="notifications" size={20} color={colors.accent} />
          <View style={{ flex: 1 }}>
            <Text style={st.rowTitle}>Background alerts</Text>
            <Text style={st.rowSub}>Checked about every 15 minutes, even when Scout is closed.</Text>
          </View>
          <Switch
            value={settings.alertsEnabled}
            onValueChange={(v) => void toggleAlerts(v)}
            trackColor={{ true: colors.accent, false: colors.border }}
            thumbColor={colors.text}
          />
        </View>
        {settings.alertsEnabled && (
          <>
            <Text style={st.label}>Alert when liquidity drops by</Text>
            <View style={st.pills}>
              {[20, 30, 50].map((v) => (
                <Pill key={v} label={`${v}%`} active={settings.liquidityDropPct === v} onPress={() => $settings.set({ ...settings, liquidityDropPct: v })} />
              ))}
            </View>
            <Text style={st.label}>Alert when price moves by</Text>
            <View style={st.pills}>
              {[15, 25, 50].map((v) => (
                <Pill key={v} label={`±${v}%`} active={settings.priceMovePct === v} onPress={() => $settings.set({ ...settings, priceMovePct: v })} />
              ))}
            </View>
          </>
        )}
      </Card>

      {list.length === 0 ? (
        <Card style={{ alignItems: 'center', paddingVertical: 28 }}>
          <Ionicons name="notifications-outline" size={36} color={colors.faint} />
          <Text style={st.rowTitle}>Nothing watched yet</Text>
          <Text style={[st.rowSub, { textAlign: 'center' }]}>Scan a token and tap the bell to get alerts if liquidity is pulled or the price moves fast.</Text>
          <PrimaryButton label="Scan a token" icon="search" onPress={() => router.navigate('/')} />
        </Card>
      ) : (
        <Card>
          <SectionTitle
            title={`${list.length} watched`}
            right={<Text style={st.rowSub}>{pro.hasGenesisToken ? 'Seeker Pro · unlimited' : `${list.length}/${FREE_WATCH_LIMIT} free`}</Text>}
          />
          {list.map((w) => {
            const move = w.basePriceUsd && w.lastPriceUsd ? (w.lastPriceUsd / w.basePriceUsd - 1) * 100 : null
            const liq = w.baseLiquidityUsd && w.lastLiquidityUsd ? (w.lastLiquidityUsd / w.baseLiquidityUsd - 1) * 100 : null
            return (
              <Pressable
                key={w.mint}
                style={st.item}
                onPress={() => router.push({ pathname: '/token/[mint]', params: { mint: w.mint } })}
                onLongPress={() =>
                  Alert.alert(`$${w.symbol}`, undefined, [
                    { text: 'Send test alert', onPress: () => void sendTestAlert(w) },
                    { text: 'Remove', style: 'destructive', onPress: () => removeWatch(w.mint) },
                    { text: 'Cancel', style: 'cancel' },
                  ])
                }
              >
                <TokenAvatar uri={w.image} symbol={w.symbol} size={36} />
                <View style={{ flex: 1, gap: 2 }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                    <Text style={st.rowTitle}>${w.symbol}</Text>
                    <VerdictBadge verdict={w.verdict} score={w.score} compact />
                  </View>
                  <Text style={st.rowSub}>
                    Liq {fmtUsd(w.lastLiquidityUsd)}{' '}
                    <Text style={{ color: liq !== null && liq < -10 ? colors.fail : colors.muted }}>({fmtPct(liq, 0)})</Text>
                    {w.lastCheckedAt ? ` · ${timeAgo(w.lastCheckedAt)} ago` : ''}
                  </Text>
                </View>
                <View style={{ alignItems: 'flex-end' }}>
                  <Text style={st.rowTitle}>{fmtPrice(w.lastPriceUsd)}</Text>
                  <Text style={[st.rowSub, move !== null && { color: move >= 0 ? colors.pass : colors.fail }]}>{fmtPct(move)}</Text>
                </View>
              </Pressable>
            )
          })}
          <Text style={st.hint}>Changes are since you started watching. Long-press a token to remove it or send a test alert.</Text>
          <Attribution />
        </Card>
      )}
    </ScrollView>
  )
}

const st = StyleSheet.create({
  title: { color: colors.text, fontSize: 28, fontWeight: '800' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  rowTitle: { color: colors.text, fontSize: 15, fontWeight: '600' },
  rowSub: { color: colors.muted, fontSize: 12 },
  label: { color: colors.muted, fontSize: 12, marginTop: 4 },
  pills: { flexDirection: 'row', gap: 8 },
  item: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 6 },
  hint: { color: colors.faint, fontSize: 11 },
})
