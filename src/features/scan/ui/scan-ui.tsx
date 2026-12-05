import Ionicons from '@expo/vector-icons/Ionicons'
import { Image } from 'expo-image'
import * as WebBrowser from 'expo-web-browser'
import { useState, type PropsWithChildren, type ReactNode } from 'react'
import { Pressable, StyleSheet, Text, View, type ViewStyle } from 'react-native'
import Svg, { Circle } from 'react-native-svg'

import { colors, statusColor, verdictMeta } from '@/features/core/theme'
import type { RiskCheck, Verdict } from '@/features/scan/scan-types'

export function Card({ children, style }: PropsWithChildren<{ style?: ViewStyle }>) {
  return <View style={[s.card, style]}>{children}</View>
}

export function SectionTitle({ title, right }: { title: string; right?: ReactNode }) {
  return (
    <View style={s.sectionTitleRow}>
      <Text style={s.sectionTitle}>{title}</Text>
      {right}
    </View>
  )
}

/** Required by the CoinGecko attribution guide wherever API data is displayed. */
export function Attribution({ style }: { style?: ViewStyle }) {
  return (
    <Pressable
      accessibilityRole="link"
      onPress={() => void WebBrowser.openBrowserAsync('https://www.coingecko.com/en/api')}
      style={[s.attribution, style]}
    >
      <Text style={s.attributionText}>
        Data by <Text style={s.attributionBrand}>CoinGecko API</Text>
      </Text>
    </Pressable>
  )
}

export function TokenAvatar({ uri, symbol, size = 40 }: { uri: string | null; symbol: string; size?: number }) {
  const [failed, setFailed] = useState(false)
  if (!uri || failed) {
    return (
      <View style={[s.avatarFallback, { width: size, height: size, borderRadius: size / 2 }]}>
        <Text style={[s.avatarText, { fontSize: size * 0.38 }]}>{symbol.slice(0, 2).toUpperCase()}</Text>
      </View>
    )
  }
  return (
    <Image
      source={{ uri }}
      style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: colors.cardHi }}
      onError={() => setFailed(true)}
      contentFit="cover"
    />
  )
}

export function VerdictBadge({ verdict, score, compact }: { verdict: Verdict; score?: number; compact?: boolean }) {
  const m = verdictMeta[verdict]
  return (
    <View style={[s.badge, { backgroundColor: `${m.color}22`, borderColor: `${m.color}55` }]}>
      {!compact && <Ionicons name={m.icon} size={12} color={m.color} />}
      <Text style={[s.badgeText, { color: m.color }]}>{score !== undefined ? `${score}` : m.label}</Text>
    </View>
  )
}

export function ScoreRing({ score, verdict, size = 112 }: { score: number; verdict: Verdict; size?: number }) {
  const stroke = 10
  const r = (size - stroke) / 2
  const c = 2 * Math.PI * r
  const color = verdictMeta[verdict].color
  return (
    <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
      <Svg width={size} height={size} style={StyleSheet.absoluteFill}>
        <Circle cx={size / 2} cy={size / 2} r={r} stroke={colors.border} strokeWidth={stroke} fill="none" />
        <Circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          stroke={color}
          strokeWidth={stroke}
          fill="none"
          strokeDasharray={`${(c * Math.max(2, score)) / 100} ${c}`}
          strokeLinecap="round"
          transform={`rotate(-90 ${size / 2} ${size / 2})`}
        />
      </Svg>
      <Text style={[s.scoreNum, { color }]}>{score}</Text>
      <Text style={s.scoreOf}>/ 100</Text>
    </View>
  )
}

const statusIcon = {
  pass: 'checkmark-circle',
  warn: 'alert-circle',
  fail: 'close-circle',
  unknown: 'help-circle',
} as const

export function CheckRow({ check }: { check: RiskCheck }) {
  const [open, setOpen] = useState(check.status === 'fail')
  const color = statusColor(check.status)
  return (
    <Pressable onPress={() => setOpen((o) => !o)} style={s.checkRow} accessibilityRole="button">
      <View style={s.checkTop}>
        <Ionicons name={statusIcon[check.status]} size={20} color={color} />
        <Text style={s.checkLabel}>{check.label}</Text>
        <Text style={[s.checkValue, { color: check.status === 'pass' ? colors.text : color }]}>{check.value}</Text>
      </View>
      {open && (
        <View style={s.checkDetail}>
          <Text style={s.checkDetailText}>{check.detail}</Text>
          <Text style={s.checkSource}>{check.source}</Text>
        </View>
      )}
    </Pressable>
  )
}

export function Pill({ label, active, onPress }: { label: string; active?: boolean; onPress?: () => void }) {
  return (
    <Pressable onPress={onPress} style={[s.pill, active && s.pillActive]} accessibilityRole="button">
      <Text style={[s.pillText, active && s.pillTextActive]}>{label}</Text>
    </Pressable>
  )
}

export function PrimaryButton({
  label,
  onPress,
  disabled,
  icon,
  tone = 'accent',
  loading,
}: {
  label: string
  onPress?: () => void
  disabled?: boolean
  icon?: keyof typeof Ionicons.glyphMap
  tone?: 'accent' | 'danger' | 'ghost'
  loading?: boolean
}) {
  const bg = tone === 'accent' ? colors.accent : tone === 'danger' ? colors.fail : colors.cardHi
  const fg = tone === 'ghost' ? colors.text : colors.accentInk
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled || loading}
      accessibilityRole="button"
      style={({ pressed }) => [s.button, { backgroundColor: bg, opacity: disabled ? 0.4 : pressed ? 0.85 : 1 }]}
    >
      {icon && <Ionicons name={icon} size={18} color={fg} />}
      <Text style={[s.buttonText, { color: fg }]}>{loading ? 'Working…' : label}</Text>
    </Pressable>
  )
}

export function Stat({ label, value, color }: { label: string; value: string; color?: string }) {
  return (
    <View style={s.stat}>
      <Text style={s.statLabel}>{label}</Text>
      <Text style={[s.statValue, color ? { color } : null]} numberOfLines={1}>
        {value}
      </Text>
    </View>
  )
}

export const s = StyleSheet.create({
  card: { backgroundColor: colors.card, borderRadius: 18, borderWidth: 1, borderColor: colors.border, padding: 16, gap: 12 },
  sectionTitleRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  sectionTitle: { color: colors.text, fontSize: 16, fontWeight: '700' },
  attribution: { alignSelf: 'center', paddingVertical: 6 },
  attributionText: { color: colors.muted, fontSize: 11 },
  attributionBrand: { color: '#8DC63F', fontWeight: '700' },
  avatarFallback: { backgroundColor: colors.cardHi, alignItems: 'center', justifyContent: 'center' },
  avatarText: { color: colors.muted, fontWeight: '700' },
  badge: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 8, paddingVertical: 3, borderRadius: 999, borderWidth: 1 },
  badgeText: { fontSize: 12, fontWeight: '700' },
  scoreNum: { fontSize: 34, fontWeight: '800', lineHeight: 38 },
  scoreOf: { color: colors.muted, fontSize: 11, marginTop: -2 },
  checkRow: { paddingVertical: 10, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
  checkTop: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  checkLabel: { color: colors.text, fontSize: 14, flex: 1 },
  checkValue: { fontSize: 14, fontWeight: '600', fontVariant: ['tabular-nums'] },
  checkDetail: { paddingLeft: 30, paddingTop: 6, gap: 4 },
  checkDetailText: { color: colors.muted, fontSize: 13, lineHeight: 18 },
  checkSource: { color: colors.faint, fontSize: 10, fontFamily: 'monospace' },
  pill: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: 999, backgroundColor: colors.cardHi },
  pillActive: { backgroundColor: colors.accent },
  pillText: { color: colors.muted, fontSize: 13, fontWeight: '600' },
  pillTextActive: { color: colors.accentInk },
  button: { height: 52, borderRadius: 14, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, paddingHorizontal: 16 },
  buttonText: { fontSize: 16, fontWeight: '700' },
  stat: { flex: 1, gap: 2 },
  statLabel: { color: colors.muted, fontSize: 11, textTransform: 'uppercase', letterSpacing: 0.5 },
  statValue: { color: colors.text, fontSize: 15, fontWeight: '600', fontVariant: ['tabular-nums'] },
})
