import Ionicons from '@expo/vector-icons/Ionicons'
import { useStore } from '@nanostores/react'
import { useQuery } from '@tanstack/react-query'
import * as Clipboard from 'expo-clipboard'
import { useLocalSearchParams, useRouter } from 'expo-router'
import { useState } from 'react'
import { ActivityIndicator, Keyboard, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'

import { fmtPct, fmtPrice, fmtUsd, timeAgo } from '@/features/core/format'
import { $pro, $recents } from '@/features/core/storage'
import { colors } from '@/features/core/theme'
import { routeInput } from '@/features/scan/route-input'
import { scoutApi, type PoolListItem } from '@/features/scan/scout-api'
import { Attribution, Card, SectionTitle, TokenAvatar, VerdictBadge } from '@/features/scan/ui/scan-ui'

export function ScanFeatureHome() {
  const router = useRouter()
  const insets = useSafeAreaInsets()
  const params = useLocalSearchParams<{ q?: string }>()
  const recents = useStore($recents)
  const pro = useStore($pro)
  // The route re-keys this screen when ?q= changes, so initial state is enough.
  const [text, setText] = useState(params.q ?? '')
  const [search, setSearch] = useState<string | null>(params.q ?? null)
  const [hint, setHint] = useState<string | null>(null)

  const trending = useQuery({ queryKey: ['trending'], queryFn: scoutApi.trending, staleTime: 120_000 })
  const results = useQuery({
    queryKey: ['search', search],
    queryFn: () => scoutApi.search(search!),
    enabled: !!search && search.length >= 2,
    staleTime: 60_000,
  })

  const submit = (value: string) => {
    Keyboard.dismiss()
    setHint(null)
    const outcome = routeInput(value, router)
    if (outcome === 'search') setSearch(value.replace(/^\$/, '').trim())
    if (outcome === 'nothing') setHint('Paste a token address, a DexScreener / pump.fun / Birdeye link, or a $TICKER.')
  }

  const paste = async () => {
    const value = (await Clipboard.getStringAsync()).trim()
    if (!value) {
      setHint('Your clipboard is empty.')
      return
    }
    setText(value)
    submit(value)
  }

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: colors.bg }}
      contentContainerStyle={{ padding: 16, paddingTop: insets.top + 12, gap: 16, paddingBottom: 32 }}
      keyboardShouldPersistTaps="handled"
    >
      <View style={st.header}>
        <View>
          <Text style={st.brand}>Scout</Text>
          <Text style={st.tagline}>Know what you are buying.</Text>
        </View>
        {pro.hasGenesisToken && (
          <View style={st.proChip}>
            <Ionicons name="phone-portrait" size={12} color={colors.accentInk} />
            <Text style={st.proText}>Seeker Pro</Text>
          </View>
        )}
      </View>

      {/* Input */}
      <View style={st.inputRow}>
        <Ionicons name="search" size={18} color={colors.muted} />
        <TextInput
          value={text}
          onChangeText={(v) => {
            setText(v)
            if (!v) setSearch(null)
          }}
          onSubmitEditing={() => submit(text)}
          placeholder="Address, link or $TICKER"
          placeholderTextColor={colors.faint}
          style={st.input}
          autoCapitalize="none"
          autoCorrect={false}
          returnKeyType="search"
        />
        <Pressable onPress={() => void paste()} hitSlop={8} accessibilityLabel="Paste from clipboard">
          <Ionicons name="clipboard-outline" size={22} color={colors.text} />
        </Pressable>
        <Pressable onPress={() => router.push('/camera')} hitSlop={8} style={st.qrBtn} accessibilityLabel="Scan QR code">
          <Ionicons name="qr-code" size={20} color={colors.accentInk} />
        </Pressable>
      </View>
      {hint && <Text style={st.hint}>{hint}</Text>}

      {search ? (
        <Card>
          <SectionTitle title={`Results for “${search}”`} right={<Pressable onPress={() => { setSearch(null); setText('') }}><Text style={st.link}>Clear</Text></Pressable>} />
          {results.isPending ? (
            <ActivityIndicator color={colors.accent} />
          ) : results.data?.results.length ? (
            results.data.results.map((r) => <PoolRow key={r.mint} item={r} onPress={() => router.push({ pathname: '/token/[mint]', params: { mint: r.mint } })} />)
          ) : (
            <Text style={st.muted}>No Solana pools match. Try the contract address.</Text>
          )}
          <Attribution />
        </Card>
      ) : null}

      {/* How to scout: the phone-native entry points */}
      {!search && (
        <Card>
          <SectionTitle title="Scout from anywhere" />
          <Way icon="share-social" title="Share to Scout" body="In X, Telegram, DexScreener or pump.fun, tap Share and pick Scout." />
          <Way icon="text" title="Select any address" body="Long-press a contract address in any app, then tap Scout in the menu." />
          <Way icon="qr-code" title="Scan a QR code" body="Token QR codes and Solana Pay codes work." onPress={() => router.push('/camera')} />
        </Card>
      )}

      {recents.length > 0 && !search && (
        <Card>
          <SectionTitle title="Recent scans" right={<Pressable onPress={() => $recents.set([])}><Text style={st.link}>Clear</Text></Pressable>} />
          {recents.slice(0, 6).map((r) => (
            <Pressable key={r.mint} style={st.row} onPress={() => router.push({ pathname: '/token/[mint]', params: { mint: r.mint } })}>
              <TokenAvatar uri={r.image} symbol={r.symbol} size={32} />
              <View style={{ flex: 1 }}>
                <Text style={st.rowTitle}>${r.symbol}</Text>
                <Text style={st.rowSub} numberOfLines={1}>
                  {r.name} · {timeAgo(r.at)} ago
                </Text>
              </View>
              <VerdictBadge verdict={r.verdict} score={r.score} />
            </Pressable>
          ))}
        </Card>
      )}

      {!search && (
        <Card>
          <SectionTitle title="Trending on Solana" right={<Text style={st.muted}>last hour</Text>} />
          {trending.isPending ? (
            <ActivityIndicator color={colors.accent} />
          ) : trending.isError ? (
            <Text style={st.muted}>Could not load trending tokens. Is the proxy URL configured?</Text>
          ) : (
            trending.data.results.slice(0, 8).map((r) => (
              <PoolRow key={r.mint} item={r} onPress={() => router.push({ pathname: '/token/[mint]', params: { mint: r.mint } })} />
            ))
          )}
          <Attribution />
        </Card>
      )}
    </ScrollView>
  )
}

function Way({ icon, title, body, onPress }: { icon: keyof typeof Ionicons.glyphMap; title: string; body: string; onPress?: () => void }) {
  return (
    <Pressable style={st.way} onPress={onPress} disabled={!onPress}>
      <View style={st.wayIcon}>
        <Ionicons name={icon} size={18} color={colors.accent} />
      </View>
      <View style={{ flex: 1 }}>
        <Text style={st.rowTitle}>{title}</Text>
        <Text style={st.rowSub}>{body}</Text>
      </View>
    </Pressable>
  )
}

function PoolRow({ item, onPress }: { item: PoolListItem; onPress: () => void }) {
  const ch = item.change24hPct
  return (
    <Pressable style={st.row} onPress={onPress}>
      <TokenAvatar uri={item.image} symbol={item.symbol ?? item.name} size={32} />
      <View style={{ flex: 1 }}>
        <Text style={st.rowTitle} numberOfLines={1}>
          {item.symbol ? `$${item.symbol}` : item.name}
        </Text>
        <Text style={st.rowSub}>Liq {fmtUsd(item.liquidityUsd)}</Text>
      </View>
      <View style={{ alignItems: 'flex-end' }}>
        <Text style={st.rowTitle}>{fmtPrice(item.priceUsd)}</Text>
        <Text style={[st.rowSub, ch !== null && { color: ch >= 0 ? colors.pass : colors.fail }]}>{fmtPct(ch)}</Text>
      </View>
      <Ionicons name="chevron-forward" size={16} color={colors.faint} />
    </Pressable>
  )
}

const st = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  brand: { color: colors.text, fontSize: 32, fontWeight: '800', letterSpacing: -0.5 },
  tagline: { color: colors.muted, fontSize: 14 },
  proChip: { flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: colors.accent, paddingHorizontal: 10, paddingVertical: 5, borderRadius: 999 },
  proText: { color: colors.accentInk, fontWeight: '800', fontSize: 12 },
  inputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 16,
    paddingLeft: 14,
    paddingRight: 6,
    height: 56,
  },
  input: { flex: 1, color: colors.text, fontSize: 15 },
  qrBtn: { backgroundColor: colors.accent, width: 44, height: 44, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  hint: { color: colors.warn, fontSize: 13, marginTop: -8 },
  link: { color: colors.accent, fontSize: 13, fontWeight: '600' },
  muted: { color: colors.muted, fontSize: 13 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 4 },
  rowTitle: { color: colors.text, fontSize: 15, fontWeight: '600' },
  rowSub: { color: colors.muted, fontSize: 12 },
  way: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  wayIcon: { width: 36, height: 36, borderRadius: 10, backgroundColor: `${colors.accent}1A`, alignItems: 'center', justifyContent: 'center' },
})
