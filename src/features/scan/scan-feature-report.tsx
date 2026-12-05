import Ionicons from '@expo/vector-icons/Ionicons'
import { useStore } from '@nanostores/react'
import { useQuery } from '@tanstack/react-query'
import * as Clipboard from 'expo-clipboard'
import * as Haptics from 'expo-haptics'
import { Stack, useRouter } from 'expo-router'
import { useEffect, useMemo, useRef, useState } from 'react'
import { ActivityIndicator, Alert, Pressable, RefreshControl, ScrollView, Share, StyleSheet, Text, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'

import { fmtPct, fmtPrice, fmtUsd } from '@/features/core/format'
import { $watchlist, addRecent, FREE_WATCH_LIMIT } from '@/features/core/storage'
import { colors, verdictMeta } from '@/features/core/theme'
import { shortAddress } from '@/features/scan/parse-input'
import type { RiskCheck, ScanReport } from '@/features/scan/scan-types'
import { friendlyError, scoutApi, type ChartRange } from '@/features/scan/scout-api'
import { PriceChart } from '@/features/scan/ui/price-chart'
import { FlowSection, HoldersSection, PoolsSection, TradesSection } from '@/features/scan/ui/report-sections'
import { Attribution, Card, CheckRow, Pill, PrimaryButton, ScoreRing, SectionTitle, Stat, TokenAvatar } from '@/features/scan/ui/scan-ui'
import { toggleWatch } from '@/features/watchlist/watchlist-store'

const RANGES: { key: ChartRange; label: string }[] = [
  { key: '1h', label: '1H' },
  { key: '1d', label: '1D' },
  { key: '1w', label: '1W' },
  { key: '1m', label: '1M' },
]

export function ScanFeatureReport({ mint }: { mint: string }) {
  const router = useRouter()
  const insets = useSafeAreaInsets()
  const query = useQuery({ queryKey: ['scan', mint], queryFn: () => scoutApi.scan(mint), staleTime: 20_000, retry: 1 })
  const report = query.data

  // A shared pool link was resolved to its token: continue on the token's own route.
  useEffect(() => {
    if (report?.resolvedFrom && report.mint !== mint) router.replace(`/token/${report.mint}`)
  }, [report, mint, router])

  const announced = useRef<string | null>(null)
  useEffect(() => {
    if (!report || announced.current === report.mint) return
    announced.current = report.mint
    addRecent({
      mint: report.mint,
      symbol: report.token.symbol,
      name: report.token.name,
      image: report.token.image,
      score: report.score,
      verdict: report.verdict,
      at: Date.now(),
    })
    void Haptics.notificationAsync(
      report.verdict === 'clean'
        ? Haptics.NotificationFeedbackType.Success
        : report.verdict === 'caution'
          ? Haptics.NotificationFeedbackType.Warning
          : Haptics.NotificationFeedbackType.Error,
    )
  }, [report])

  if (query.isPending) return <Scanning mint={mint} />
  if (query.isError || !report) {
    return (
      <View style={[st.center, { padding: 24 }]}>
        <Stack.Screen options={{ title: 'Scan failed' }} />
        <Ionicons name="cloud-offline-outline" size={40} color={colors.muted} />
        <Text style={st.errorText}>{friendlyError(query.error)}</Text>
        <Text style={st.mono}>{shortAddress(mint, 8)}</Text>
        <PrimaryButton label="Try again" icon="refresh" onPress={() => void query.refetch()} />
      </View>
    )
  }
  return <Report report={report} refreshing={query.isRefetching} onRefresh={() => void query.refetch()} bottomInset={insets.bottom} />
}

function Scanning({ mint }: { mint: string }) {
  const steps = ['Token security', 'Holders', 'Liquidity pools', 'Recent trades', 'Price history']
  const [i, setI] = useState(0)
  useEffect(() => {
    const t = setInterval(() => setI((x) => Math.min(steps.length - 1, x + 1)), 450)
    return () => clearInterval(t)
  }, [steps.length])
  return (
    <View style={st.center}>
      <Stack.Screen options={{ title: 'Scanning…' }} />
      <ActivityIndicator color={colors.accent} size="large" />
      <Text style={st.scanTitle}>Scouting {shortAddress(mint, 4)}</Text>
      {steps.map((x, k) => (
        <View key={x} style={st.scanStep}>
          <Ionicons name={k < i ? 'checkmark-circle' : k === i ? 'ellipse' : 'ellipse-outline'} size={16} color={k <= i ? colors.accent : colors.faint} />
          <Text style={[st.scanStepText, k <= i && { color: colors.text }]}>{x}</Text>
        </View>
      ))}
      <Attribution style={{ marginTop: 24 }} />
    </View>
  )
}

function Report({ report, refreshing, onRefresh, bottomInset }: { report: ScanReport; refreshing: boolean; onRefresh: () => void; bottomInset: number }) {
  const router = useRouter()
  const watchlist = useStore($watchlist)
  const watching = watchlist.some((w) => w.mint === report.mint)
  const [range, setRange] = useState<ChartRange>('1d')
  const chart = useQuery({
    queryKey: ['ohlcv', report.topPool, range],
    queryFn: () => scoutApi.ohlcv(report.topPool!, range),
    enabled: !!report.topPool && range !== '1d',
    staleTime: 60_000,
  })
  const candles = range === '1d' ? report.candles : (chart.data?.candles ?? [])
  const meta = verdictMeta[report.verdict]
  const t = report.token
  const change24 = report.flow.h24?.priceChangePct ?? null

  const groups = useMemo(() => {
    const by = (s: RiskCheck['status']) => report.checks.filter((c) => c.status === s)
    return { fail: by('fail'), warn: by('warn'), pass: by('pass'), unknown: by('unknown') }
  }, [report.checks])

  const onWatch = () => {
    const r = toggleWatch(report)
    if (!r.ok) {
      Alert.alert(
        'Watchlist full',
        `Free accounts can watch ${FREE_WATCH_LIMIT} tokens. Verify a Seeker Genesis Token in the Wallet tab for unlimited alerts.`,
        [{ text: 'Not now' }, { text: 'Open Wallet', onPress: () => router.navigate('/wallet') }],
      )
      return
    }
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium)
  }

  const onShare = () => {
    const flags = groups.fail.map((c) => `✗ ${c.label}: ${c.value}`).concat(groups.warn.slice(0, 3).map((c) => `! ${c.label}: ${c.value}`))
    void Share.share({
      message: [
        `$${t.symbol} scored ${report.score}/100 on Scout: ${meta.label}`,
        report.headline,
        ...flags,
        `CA: ${report.mint}`,
        'Data by CoinGecko API',
      ].join('\n'),
    })
  }

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <Stack.Screen
        options={{
          title: `$${t.symbol}`,
          headerRight: () => (
            <View style={{ flexDirection: 'row', gap: 18 }}>
              <Pressable onPress={onWatch} hitSlop={10} accessibilityLabel={watching ? 'Stop watching' : 'Watch'}>
                <Ionicons name={watching ? 'notifications' : 'notifications-outline'} size={22} color={watching ? colors.accent : colors.text} />
              </Pressable>
              <Pressable onPress={onShare} hitSlop={10} accessibilityLabel="Share report">
                <Ionicons name="share-social-outline" size={22} color={colors.text} />
              </Pressable>
            </View>
          ),
        }}
      />
      <ScrollView
        contentContainerStyle={{ padding: 16, gap: 14, paddingBottom: 110 + bottomInset }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.accent} />}
      >
        {/* Verdict hero */}
        <Card style={{ borderColor: `${meta.color}66` }}>
          <View style={st.heroTop}>
            <TokenAvatar uri={t.image} symbol={t.symbol} size={44} />
            <View style={{ flex: 1 }}>
              <Text style={st.name} numberOfLines={1}>
                {t.name} {t.gtVerified && <Ionicons name="checkmark-circle" size={14} color={colors.accent} />}
              </Text>
              <Pressable
                onPress={() => {
                  void Clipboard.setStringAsync(report.mint)
                  void Haptics.selectionAsync()
                }}
              >
                <Text style={st.mono}>
                  {shortAddress(report.mint, 6)} <Ionicons name="copy-outline" size={11} color={colors.faint} />
                </Text>
              </Pressable>
            </View>
          </View>
          <View style={st.heroRow}>
            <ScoreRing score={report.score} verdict={report.verdict} />
            <View style={{ flex: 1, gap: 6 }}>
              <View style={[st.verdictChip, { backgroundColor: `${meta.color}22` }]}>
                <Ionicons name={meta.icon} size={16} color={meta.color} />
                <Text style={[st.verdictText, { color: meta.color }]}>{meta.label}</Text>
              </View>
              <Text style={st.headline}>{report.headline}</Text>
              <Text style={st.advice}>{meta.advice}</Text>
            </View>
          </View>
          <View style={st.stats}>
            <Stat label="Price" value={fmtPrice(t.priceUsd)} />
            <Stat label="24h" value={fmtPct(change24)} color={change24 === null ? undefined : change24 >= 0 ? colors.pass : colors.fail} />
            <Stat label="Mkt cap" value={fmtUsd(t.marketCapUsd ?? t.fdvUsd)} />
            <Stat label="Liquidity" value={fmtUsd(report.totalLiquidityUsd)} />
          </View>
        </Card>

        {/* Chart */}
        <Card>
          <SectionTitle
            title="Price"
            right={
              <View style={{ flexDirection: 'row', gap: 6 }}>
                {RANGES.map((r) => (
                  <Pill key={r.key} label={r.label} active={r.key === range} onPress={() => setRange(r.key)} />
                ))}
              </View>
            }
          />
          {range !== '1d' && chart.isPending ? (
            <View style={[st.center, { height: 190 }]}>
              <ActivityIndicator color={colors.accent} />
            </View>
          ) : (
            <PriceChart candles={candles} />
          )}
          <Attribution />
        </Card>

        {/* Checks: red flags first */}
        <Card>
          <SectionTitle title="Safety checks" right={<Text style={st.meta}>{report.checks.length} checks · tap for detail</Text>} />
          {[...groups.fail, ...groups.warn, ...groups.pass, ...groups.unknown].map((c) => (
            <CheckRow key={c.id} check={c} />
          ))}
        </Card>

        <FlowSection report={report} />
        <HoldersSection report={report} />
        <TradesSection report={report} />
        <PoolsSection report={report} />

        {t.description ? (
          <Card>
            <SectionTitle title="About" />
            <Text style={st.advice} numberOfLines={6}>
              {t.description}
            </Text>
          </Card>
        ) : null}

        <Text style={st.disclaimer}>
          Scout reads onchain signals. It cannot catch every scam and is not financial advice. Updated{' '}
          {new Date(report.fetchedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}.
        </Text>
        <Attribution />
      </ScrollView>

      {/* Sticky trade bar */}
      <View style={[st.tradeBar, { paddingBottom: 12 + bottomInset }]}>
        <View style={{ flex: 1 }}>
          <PrimaryButton
            label={report.verdict === 'danger' ? 'Buy (blocked)' : `Buy $${t.symbol}`}
            icon={report.verdict === 'danger' ? 'lock-closed' : 'flash'}
            tone={report.verdict === 'danger' ? 'ghost' : 'accent'}
            onPress={() => router.push({ pathname: '/buy/[mint]', params: { mint: report.mint, side: 'buy' } })}
          />
        </View>
        <View style={{ width: 110 }}>
          <PrimaryButton
            label="Sell"
            tone="ghost"
            icon="exit-outline"
            onPress={() => router.push({ pathname: '/buy/[mint]', params: { mint: report.mint, side: 'sell' } })}
          />
        </View>
      </View>
    </View>
  )
}

const st = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 12, backgroundColor: colors.bg },
  errorText: { color: colors.text, fontSize: 15, textAlign: 'center', lineHeight: 21 },
  scanTitle: { color: colors.text, fontSize: 18, fontWeight: '700', marginBottom: 8 },
  scanStep: { flexDirection: 'row', alignItems: 'center', gap: 8, width: 200 },
  scanStepText: { color: colors.faint, fontSize: 14 },
  heroTop: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  name: { color: colors.text, fontSize: 18, fontWeight: '700' },
  mono: { color: colors.faint, fontSize: 12, fontFamily: 'monospace' },
  heroRow: { flexDirection: 'row', alignItems: 'center', gap: 16 },
  verdictChip: { flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: 'flex-start', paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999 },
  verdictText: { fontSize: 15, fontWeight: '800' },
  headline: { color: colors.text, fontSize: 14, fontWeight: '600', lineHeight: 19 },
  advice: { color: colors.muted, fontSize: 13, lineHeight: 18 },
  stats: { flexDirection: 'row', gap: 8, paddingTop: 4 },
  meta: { color: colors.muted, fontSize: 12 },
  disclaimer: { color: colors.faint, fontSize: 11, textAlign: 'center', lineHeight: 16, paddingHorizontal: 12 },
  tradeBar: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    flexDirection: 'row',
    gap: 10,
    paddingHorizontal: 16,
    paddingTop: 12,
    backgroundColor: `${colors.bg}F2`,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.border,
  },
})
