import * as Haptics from 'expo-haptics'
import { useMemo, useState } from 'react'
import { StyleSheet, Text, View, type LayoutChangeEvent } from 'react-native'
import Svg, { Defs, Line, LinearGradient, Path, Stop } from 'react-native-svg'

import { fmtPct, fmtPrice } from '@/features/core/format'
import { colors } from '@/features/core/theme'
import type { Candle } from '@/features/scan/scan-types'

const H = 160

/** Area chart of close prices. Drag a finger across it to read any point. */
export function PriceChart({ candles }: { candles: Candle[] }) {
  const [width, setWidth] = useState(0)
  const [index, setIndex] = useState<number | null>(null)

  const { path, area, points, min, max } = useMemo(() => {
    const closes = candles.map((c) => c[4])
    const min = Math.min(...closes)
    const max = Math.max(...closes)
    const span = max - min || max || 1
    const pts = closes.map((v, i) => ({
      x: closes.length > 1 ? (i / (closes.length - 1)) * width : width / 2,
      y: 8 + (1 - (v - min) / span) * (H - 16),
    }))
    const path = pts.map((p, i) => `${i ? 'L' : 'M'}${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ')
    const area = pts.length ? `${path} L${width},${H} L0,${H} Z` : ''
    return { path, area, points: pts, min, max }
  }, [candles, width])

  if (candles.length < 2) {
    return (
      <View style={[st.empty, { height: H }]}>
        <Text style={st.emptyText}>Not enough trading history to chart yet.</Text>
      </View>
    )
  }

  const first = candles[0][4]
  const last = candles[candles.length - 1][4]
  const up = last >= first
  const color = up ? colors.pass : colors.fail
  const active = index !== null ? candles[index] : null
  const activePoint = index !== null ? points[index] : null

  const pick = (x: number) => {
    const i = Math.round((x / Math.max(1, width)) * (candles.length - 1))
    const clamped = Math.max(0, Math.min(candles.length - 1, i))
    if (clamped !== index) {
      setIndex(clamped)
      void Haptics.selectionAsync()
    }
  }

  return (
    <View>
      <View style={st.readout}>
        <Text style={st.readoutPrice}>{fmtPrice(active ? active[4] : last)}</Text>
        <Text style={[st.readoutChange, { color: active ? colors.muted : color }]}>
          {active
            ? new Date(active[0] * 1000).toLocaleString([], { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })
            : fmtPct(((last - first) / first) * 100)}
        </Text>
      </View>
      <View
        style={{ height: H }}
        onLayout={(e: LayoutChangeEvent) => setWidth(e.nativeEvent.layout.width)}
        onStartShouldSetResponder={() => true}
        onMoveShouldSetResponder={() => true}
        onResponderTerminationRequest={() => false}
        onResponderGrant={(e) => pick(e.nativeEvent.locationX)}
        onResponderMove={(e) => pick(e.nativeEvent.locationX)}
        onResponderRelease={() => setIndex(null)}
      >
        {width > 0 && (
          <Svg width={width} height={H}>
            <Defs>
              <LinearGradient id="fill" x1="0" y1="0" x2="0" y2="1">
                <Stop offset="0" stopColor={color} stopOpacity={0.35} />
                <Stop offset="1" stopColor={color} stopOpacity={0} />
              </LinearGradient>
            </Defs>
            <Path d={area} fill="url(#fill)" />
            <Path d={path} stroke={color} strokeWidth={2} fill="none" strokeLinejoin="round" />
            {activePoint && (
              <Line x1={activePoint.x} x2={activePoint.x} y1={0} y2={H} stroke={colors.muted} strokeWidth={1} strokeDasharray="3 3" />
            )}
          </Svg>
        )}
      </View>
      <View style={st.axis}>
        <Text style={st.axisText}>L {fmtPrice(min)}</Text>
        <Text style={st.axisText}>H {fmtPrice(max)}</Text>
      </View>
    </View>
  )
}

const st = StyleSheet.create({
  empty: { alignItems: 'center', justifyContent: 'center' },
  emptyText: { color: colors.muted, fontSize: 13 },
  readout: { flexDirection: 'row', alignItems: 'baseline', gap: 10, marginBottom: 6 },
  readoutPrice: { color: colors.text, fontSize: 22, fontWeight: '700', fontVariant: ['tabular-nums'] },
  readoutChange: { fontSize: 13, fontWeight: '600' },
  axis: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 4 },
  axisText: { color: colors.faint, fontSize: 11, fontVariant: ['tabular-nums'] },
})
