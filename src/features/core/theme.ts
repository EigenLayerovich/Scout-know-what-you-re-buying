import type { Verdict } from '@/features/scan/scan-types'

export const colors = {
  bg: '#0B0F14',
  card: '#121821',
  cardHi: '#18202B',
  border: '#1E2733',
  text: '#E6EDF3',
  muted: '#8B98A5',
  faint: '#5B6672',
  accent: '#B7F34A',
  accentInk: '#0B0F14',
  pass: '#34D399',
  warn: '#FBBF24',
  fail: '#F87171',
  unknown: '#5B6672',
  buy: '#34D399',
  sell: '#F87171',
} as const

export const verdictMeta: Record<Verdict, { label: string; color: string; icon: 'shield-checkmark' | 'alert-circle' | 'warning' | 'skull'; advice: string }> = {
  clean: { label: 'Lower risk', color: colors.pass, icon: 'shield-checkmark', advice: 'No red flags in the onchain data. Still size positions sensibly.' },
  caution: { label: 'Caution', color: colors.warn, icon: 'alert-circle', advice: 'Some warnings. Only use money you are ready to lose.' },
  high: { label: 'High risk', color: '#FB923C', icon: 'warning', advice: 'Several red flags. Scout limits position size for you.' },
  danger: { label: 'Avoid', color: colors.fail, icon: 'skull', advice: 'Strong signs of a rug or an untradeable token.' },
}

export const statusColor = (s: 'pass' | 'warn' | 'fail' | 'unknown') => colors[s]
