import * as WebBrowser from 'expo-web-browser'
import { useState } from 'react'
import { Pressable, StyleSheet, Text, View } from 'react-native'

import { fmtUsd, timeAgo } from '@/features/core/format'
import { colors } from '@/features/core/theme'
import { shortAddress } from '@/features/scan/parse-input'
import type { FlowWindow, ScanReport } from '@/features/scan/scan-types'
import { Card, Pill, SectionTitle } from '@/features/scan/ui/scan-ui'

const solscan = (path: string) => void WebBrowser.openBrowserAsync(`https://solscan.io/${path}`)

export function HoldersSection({ report }: { report: ScanReport }) {
  const d = report.distribution
  const segments = [
    { label: 'Top 10', v: d.top10, color: colors.fail },
    { label: '11–20', v: d.top11to20, color: colors.warn },
    { label: '21–40', v: d.top21to40, color: '#60A5FA' },
    { label: 'Rest', v: d.rest, color: colors.pass },
  ].filter((x) => x.v !== null) as { label: string; v: number; color: string }[]
  const holders = report.holders.slice(0, 8)
  if (!segments.length && !holders.length) return null
  return (
    <Card>
      <SectionTitle
        title="Who holds it"
        right={report.token.holderCount ? <Text style={st.meta}>{report.token.holderCount.toLocaleString('en-US')} holders</Text> : null}
      />
      {segments.length > 0 && (
        <>
          <View style={st.bar}>
            {segments.map((x) => (
              <View key={x.label} style={{ flex: Math.max(0.5, x.v), backgroundColor: x.color }} />
            ))}
          </View>
          <View style={st.legend}>
            {segments.map((x) => (
              <View key={x.label} style={st.legendItem}>
                <View style={[st.dot, { backgroundColor: x.color }]} />
                <Text style={st.legendText}>
                  {x.label} {x.v.toFixed(1)}%
                </Text>
              </View>
            ))}
          </View>
        </>
      )}
      {holders.map((h) => (
        <Pressable key={h.address} style={st.row} onPress={() => solscan(`account/${h.address}`)}>
          <Text style={st.rank}>#{h.rank}</Text>
          <Text style={st.addr} numberOfLines={1}>
            {h.label ?? shortAddress(h.address, 5)}
          </Text>
          {h.isLiquidity && <Text style={st.tag}>LP</Text>}
          <Text style={st.pct}>{h.percentage.toFixed(2)}%</Text>
        </Pressable>
      ))}
    </Card>
  )
}

const WINDOWS = ['m5', 'h1', 'h6', 'h24'] as const
const WINDOW_LABEL = { m5: '5m', h1: '1h', h6: '6h', h24: '24h' }

export function FlowSection({ report }: { report: ScanReport }) {
  const [w, setW] = useState<(typeof WINDOWS)[number]>('h1')
  const f: FlowWindow | null = report.flow[w]
  if (!report.flow.h24) return null
  const wallets = f ? f.buyers + f.sellers : 0
  const buyShare = wallets ? f!.buyers / wallets : 0.5
  return (
    <Card>
      <SectionTitle
        title="Buyers vs sellers"
        right={
          <View style={{ flexDirection: 'row', gap: 6 }}>
            {WINDOWS.map((k) => (
              <Pill key={k} label={WINDOW_LABEL[k]} active={k === w} onPress={() => setW(k)} />
            ))}
          </View>
        }
      />
      {f ? (
        <>
          <View style={st.flowBar}>
            <View style={{ flex: Math.max(0.02, buyShare), backgroundColor: colors.buy }} />
            <View style={{ flex: Math.max(0.02, 1 - buyShare), backgroundColor: colors.sell }} />
          </View>
          <View style={st.flowRow}>
            <Text style={[st.flowText, { color: colors.buy }]}>
              {f.buyers.toLocaleString('en-US')} buyers · {f.buys.toLocaleString('en-US')} buys
            </Text>
            <Text style={[st.flowText, { color: colors.sell }]}>
              {f.sellers.toLocaleString('en-US')} sellers · {f.sells.toLocaleString('en-US')} sells
            </Text>
          </View>
          <Text style={st.meta}>
            Volume {fmtUsd(f.volumeUsd)} across all pools
            {f.priceChangePct !== null ? ` · price ${f.priceChangePct > 0 ? '+' : ''}${f.priceChangePct.toFixed(1)}%` : ''}
          </Text>
        </>
      ) : (
        <Text style={st.meta}>No activity in this window.</Text>
      )}
    </Card>
  )
}

export function TradesSection({ report }: { report: ScanReport }) {
  const t = report.trades
  if (!t || !t.recent.length) return null
  return (
    <Card>
      <SectionTitle title="Latest trades" right={<Text style={st.meta}>{t.uniqueWallets} wallets in last {t.count}</Text>} />
      {t.recent.slice(0, 8).map((x) => (
        <Pressable key={x.tx} style={st.row} onPress={() => solscan(`tx/${x.tx}`)}>
          <Text style={[st.kind, { color: x.kind === 'buy' ? colors.buy : colors.sell }]}>{x.kind.toUpperCase()}</Text>
          <Text style={st.addr}>{shortAddress(x.wallet, 4)}</Text>
          <Text style={st.pct}>{fmtUsd(x.usd)}</Text>
          <Text style={st.ago}>{timeAgo(x.at)}</Text>
        </Pressable>
      ))}
    </Card>
  )
}

export function PoolsSection({ report }: { report: ScanReport }) {
  if (!report.pools.length) return null
  return (
    <Card>
      <SectionTitle title="Where it trades" right={<Text style={st.meta}>{fmtUsd(report.totalLiquidityUsd)} total</Text>} />
      {report.pools.map((p) => (
        <Pressable key={p.address} style={st.row} onPress={() => solscan(`account/${p.address}`)}>
          <Text style={st.addr} numberOfLines={1}>
            {p.name}
          </Text>
          <Text style={st.tag}>{p.dex}</Text>
          <Text style={st.pct}>{fmtUsd(p.liquidityUsd)}</Text>
        </Pressable>
      ))}
    </Card>
  )
}

const st = StyleSheet.create({
  meta: { color: colors.muted, fontSize: 12 },
  bar: { flexDirection: 'row', height: 10, borderRadius: 5, overflow: 'hidden', gap: 2 },
  legend: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  legendText: { color: colors.muted, fontSize: 12 },
  dot: { width: 8, height: 8, borderRadius: 4 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 7 },
  rank: { color: colors.faint, width: 28, fontSize: 12, fontVariant: ['tabular-nums'] },
  addr: { color: colors.text, flex: 1, fontSize: 13, fontFamily: 'monospace' },
  tag: { color: colors.muted, fontSize: 10, backgroundColor: colors.cardHi, paddingHorizontal: 6, paddingVertical: 2, borderRadius: 6, overflow: 'hidden' },
  pct: { color: colors.text, fontSize: 13, fontWeight: '600', fontVariant: ['tabular-nums'] },
  kind: { width: 38, fontSize: 11, fontWeight: '800' },
  ago: { color: colors.faint, width: 30, textAlign: 'right', fontSize: 12 },
  flowBar: { flexDirection: 'row', height: 12, borderRadius: 6, overflow: 'hidden', gap: 2 },
  flowRow: { flexDirection: 'row', justifyContent: 'space-between' },
  flowText: { fontSize: 12, fontWeight: '600' },
})
