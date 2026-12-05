import Ionicons from '@expo/vector-icons/Ionicons'
import { address, getBase58Decoder, signature as toSignature } from '@solana/kit'
import { useMutation, useQuery } from '@tanstack/react-query'
import { useMobileWallet } from '@wallet-ui/react-native-kit'
import * as Haptics from 'expo-haptics'
import { Stack, useRouter } from 'expo-router'
import * as WebBrowser from 'expo-web-browser'
import { useEffect, useMemo, useRef, useState } from 'react'
import { ActivityIndicator, Animated, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'

import { buyPolicy, clampSol } from '@/features/buy/guardrails'
import { buildSwapTransaction, checkExitRoute, getQuote, LAMPORTS, routeLabel, SOL_MINT, type JupQuote } from '@/features/buy/jupiter'
import { useAppCluster } from '@/features/cluster/data-access/cluster-provider'
import type { SolanaClient } from '@/features/cluster/data-access/create-solana-client'
import { fmtAmount, fmtPct } from '@/features/core/format'
import { colors, verdictMeta } from '@/features/core/theme'
import { shortAddress } from '@/features/scan/parse-input'
import type { ScanReport } from '@/features/scan/scan-types'
import { scoutApi } from '@/features/scan/scout-api'
import { Attribution, Card, Pill, PrimaryButton, SectionTitle, TokenAvatar, VerdictBadge } from '@/features/scan/ui/scan-ui'
import { WalletUiConnectButton } from '@/features/wallet/ui/wallet-ui-connect-button'
import { formatError } from '@/features/wallet/util/format-error'

type Side = 'buy' | 'sell'
const BUY_PRESETS = [0.05, 0.1, 0.25, 0.5, 1]
const SELL_PRESETS = [25, 50, 100]

export function BuyFeature({ mint, initialSide }: { mint: string; initialSide: Side }) {
  const scan = useQuery({ queryKey: ['scan', mint], queryFn: () => scoutApi.scan(mint), staleTime: 60_000 })
  if (!scan.data) {
    return (
      <View style={st.center}>
        <ActivityIndicator color={colors.accent} />
      </View>
    )
  }
  return <Trade report={scan.data} initialSide={initialSide} />
}

function Trade({ report, initialSide }: { report: ScanReport; initialSide: Side }) {
  const insets = useSafeAreaInsets()
  const { account, connect, signAndSendTransactions } = useMobileWallet()
  const { client, cluster, setCluster } = useAppCluster()
  const [side, setSide] = useState<Side>(initialSide)
  const onMainnet = cluster.id === 'solana:mainnet'
  const t = report.token

  return (
    <ScrollView style={{ flex: 1, backgroundColor: colors.bg }} contentContainerStyle={{ padding: 16, gap: 14, paddingBottom: insets.bottom + 24 }}>
      <Stack.Screen options={{ title: side === 'buy' ? `Buy $${t.symbol}` : `Sell $${t.symbol}` }} />
      <View style={st.head}>
        <TokenAvatar uri={t.image} symbol={t.symbol} size={36} />
        <View style={{ flex: 1 }}>
          <Text style={st.sym}>${t.symbol}</Text>
          <Text style={st.sub}>{verdictMeta[report.verdict].label} · score {report.score}</Text>
        </View>
        <VerdictBadge verdict={report.verdict} />
      </View>

      <View style={st.tabs}>
        {(['buy', 'sell'] as const).map((s) => (
          <Pressable key={s} onPress={() => setSide(s)} style={[st.tab, side === s && st.tabActive]}>
            <Text style={[st.tabText, side === s && st.tabTextActive]}>{s === 'buy' ? 'Buy' : 'Sell'}</Text>
          </Pressable>
        ))}
      </View>

      {!onMainnet && (
        <Card style={{ borderColor: `${colors.warn}66` }}>
          <Text style={st.warnText}>Jupiter swaps run on mainnet. You are on {cluster.label}.</Text>
          <PrimaryButton label="Switch to Mainnet" tone="ghost" onPress={() => setCluster('solana:mainnet' as typeof cluster.id)} />
        </Card>
      )}

      {!account ? (
        <Card>
          <Text style={st.body}>Connect a wallet through Mobile Wallet Adapter. Scout never sees your keys: every swap is signed in your wallet app.</Text>
          <WalletUiConnectButton connect={connect} size="lg">
            Connect wallet
          </WalletUiConnectButton>
        </Card>
      ) : side === 'buy' ? (
        <BuyPanel
          report={report}
          owner={account.address}
          client={client}
          enabled={onMainnet}
          send={(tx, slot) => signAndSendTransactions(tx, slot)}
        />
      ) : (
        <SellPanel report={report} owner={account.address} client={client} enabled={onMainnet} send={(tx, slot) => signAndSendTransactions(tx, slot)} />
      )}

      <Text style={st.footnote}>Routing by Jupiter. Signing via Mobile Wallet Adapter. Risk data:</Text>
      <Attribution />
    </ScrollView>
  )
}

type SendFn = (tx: Awaited<ReturnType<typeof buildSwapTransaction>>['transaction'], minContextSlot: bigint) => Promise<Uint8Array>

/* ------------------------------------------------------------------ BUY */

function BuyPanel({ report, owner, client, enabled, send }: { report: ScanReport; owner: string; client: SolanaClient; enabled: boolean; send: SendFn }) {
  const router = useRouter()
  const [amount, setAmount] = useState(0.05)
  const [custom, setCustom] = useState('')
  const [ack, setAck] = useState(false)
  const [override, setOverride] = useState(false)

  const balance = useQuery({
    queryKey: ['sol-balance', owner],
    queryFn: async () => Number((await client.rpc.getBalance(address(owner), { commitment: 'confirmed' }).send()).value) / LAMPORTS,
    enabled,
  })

  // Policy is computed twice: once from the report alone (for slippage), then with the exit check.
  const basePolicy = useMemo(() => buyPolicy(report, null), [report])
  const lamports = Math.round(clampSol(amount, override ? { ...basePolicy, maxSol: 0.05 } : basePolicy, balance.data ?? null) * LAMPORTS)

  const quote = useQuery({
    queryKey: ['quote', 'buy', report.mint, lamports, basePolicy.slippageBps],
    queryFn: () => getQuote({ inputMint: SOL_MINT, outputMint: report.mint, amount: String(lamports), slippageBps: basePolicy.slippageBps }),
    enabled: enabled && lamports > 0,
    refetchInterval: 15_000,
    retry: false,
  })
  const exit = useQuery({
    queryKey: ['exit', report.mint, quote.data?.outAmount],
    queryFn: () => checkExitRoute(quote.data!),
    enabled: !!quote.data,
    staleTime: 15_000,
  })
  const noRoute = quote.isError
  const policy = useMemo(
    () => buyPolicy(report, noRoute ? { ok: false, roundTripLossPct: null } : (exit.data ?? null)),
    [report, exit.data, noRoute],
  )
  const blocked = policy.blocked && !(policy.overridable && override)

  const swap = useSwap({ client, owner, send })
  const decimals = report.token.decimals ?? 6
  const out = quote.data ? Number(quote.data.outAmount) / 10 ** decimals : null
  const minOut = quote.data ? Number(quote.data.otherAmountThreshold) / 10 ** decimals : null
  const impact = quote.data ? Number(quote.data.priceImpactPct) * 100 : null
  const redFlags = report.checks.filter((c) => c.status === 'fail')

  if (swap.data) return <Success sig={swap.data} report={report} onDone={() => router.back()} />

  return (
    <>
      <Card>
        <SectionTitle title="Amount" right={<Text style={st.sub}>Balance {balance.data != null ? `${balance.data.toFixed(4)} SOL` : '…'}</Text>} />
        <View style={st.presets}>
          {BUY_PRESETS.map((p) => {
            const locked = policy.maxSol !== null && p > policy.maxSol
            return (
              <Pressable
                key={p}
                disabled={locked}
                onPress={() => {
                  setAmount(p)
                  setCustom('')
                }}
                style={[st.preset, amount === p && !custom && st.presetActive, locked && { opacity: 0.35 }]}
              >
                {locked && <Ionicons name="lock-closed" size={11} color={colors.muted} />}
                <Text style={[st.presetText, amount === p && !custom && st.presetTextActive]}>{p} SOL</Text>
              </Pressable>
            )
          })}
        </View>
        <TextInput
          value={custom}
          onChangeText={setCustom}
          onEndEditing={() => {
            const v = Number(custom.replace(',', '.'))
            if (Number.isFinite(v) && v > 0) setAmount(v)
          }}
          keyboardType="decimal-pad"
          placeholder="Custom amount (SOL)"
          placeholderTextColor={colors.faint}
          style={st.input}
        />
        {lamports / LAMPORTS < amount && (
          <Text style={st.warnText}>
            Capped at {(lamports / LAMPORTS).toFixed(4)} SOL by {policy.maxSol !== null && amount > policy.maxSol ? 'Scout risk limits' : 'your balance (0.01 SOL kept for fees)'}.
          </Text>
        )}
      </Card>

      <Card>
        <SectionTitle title="Quote" right={quote.isFetching ? <ActivityIndicator size="small" color={colors.accent} /> : null} />
        {lamports === 0 ? (
          <Text style={st.body}>Add SOL to this wallet to buy.</Text>
        ) : quote.isError ? (
          <Text style={[st.body, { color: colors.fail }]}>{formatError(quote.error)}</Text>
        ) : quote.data ? (
          <>
            <Row label="You pay" value={`${(lamports / LAMPORTS).toFixed(4)} SOL`} />
            <Row label="You receive" value={`≈ ${fmtAmount(out!)} ${report.token.symbol}`} strong />
            <Row label="Minimum received" value={`${fmtAmount(minOut!)} ${report.token.symbol}`} />
            <Row label="Price impact" value={fmtPct(impact, 2, false)} color={impact! > 5 ? colors.fail : impact! > 1 ? colors.warn : undefined} />
            <Row label="Max slippage" value={`${policy.slippageBps / 100}%`} />
            <Row label="Route" value={routeLabel(quote.data)} />
          </>
        ) : (
          <ActivityIndicator color={colors.accent} />
        )}
      </Card>

      {/* The exit simulation */}
      {quote.data && (
        <Card style={{ borderColor: exit.data && !exit.data.ok ? `${colors.fail}88` : colors.border }}>
          <SectionTitle title="Exit check" right={exit.isFetching ? <ActivityIndicator size="small" color={colors.accent} /> : null} />
          {exit.data ? (
            exit.data.ok ? (
              <>
                <View style={st.exitRow}>
                  <Ionicons name="checkmark-circle" size={20} color={colors.pass} />
                  <Text style={st.body}>You can sell back via {exit.data.route}.</Text>
                </View>
                <Row
                  label="Instant round-trip cost"
                  value={fmtPct(exit.data.roundTripLossPct, 1, false)}
                  color={(exit.data.roundTripLossPct ?? 0) > 8 ? colors.fail : (exit.data.roundTripLossPct ?? 0) > 3 ? colors.warn : colors.pass}
                />
                <Text style={st.footnote}>Scout quoted selling everything you would receive. A high cost means a hidden tax or thin liquidity.</Text>
              </>
            ) : (
              <View style={st.exitRow}>
                <Ionicons name="close-circle" size={20} color={colors.fail} />
                <Text style={[st.body, { color: colors.fail }]}>No route to sell this token back.</Text>
              </View>
            )
          ) : (
            <Text style={st.body}>Simulating the sell…</Text>
          )}
        </Card>
      )}

      {policy.notes.map((n) => (
        <Text key={n} style={st.warnText}>
          • {n}
        </Text>
      ))}

      {policy.requireAck && !blocked && redFlags.length > 0 && (
        <Pressable style={st.ack} onPress={() => setAck((a) => !a)}>
          <Ionicons name={ack ? 'checkbox' : 'square-outline'} size={22} color={ack ? colors.accent : colors.muted} />
          <Text style={[st.body, { flex: 1 }]}>
            I read the red flags: {redFlags.map((c) => c.label.toLowerCase()).join(', ')}.
          </Text>
        </Pressable>
      )}

      {blocked ? (
        <Card style={{ borderColor: `${colors.fail}88` }}>
          <View style={st.exitRow}>
            <Ionicons name="hand-left" size={20} color={colors.fail} />
            <Text style={[st.sym, { color: colors.fail, fontSize: 16 }]}>Scout blocked this buy</Text>
          </View>
          <Text style={st.body}>{policy.blocked}</Text>
          {policy.overridable && (
            <HoldButton
              label="Hold to override (max 0.05 SOL)"
              onComplete={() => {
                setOverride(true)
                setAck(true)
                void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning)
              }}
            />
          )}
        </Card>
      ) : (
        <PrimaryButton
          label={swap.isPending ? 'Confirm in your wallet…' : `Buy with wallet`}
          icon="wallet"
          loading={swap.isPending}
          disabled={!enabled || !quote.data || !exit.data || (policy.requireAck && redFlags.length > 0 && !ack)}
          onPress={() => quote.data && swap.mutate(quote.data)}
        />
      )}
      {swap.isError && <Text style={[st.body, { color: colors.fail }]}>{formatError(swap.error)}</Text>}
    </>
  )
}

/* ------------------------------------------------------------------ SELL */

function SellPanel({ report, owner, client, enabled, send }: { report: ScanReport; owner: string; client: SolanaClient; enabled: boolean; send: SendFn }) {
  const router = useRouter()
  const [pct, setPct] = useState(100)
  const holding = useQuery({
    queryKey: ['token-balance', owner, report.mint],
    queryFn: async () => {
      const res = await client.rpc.getTokenAccountsByOwner(address(owner), { mint: address(report.mint) }, { encoding: 'jsonParsed' }).send()
      let raw = 0n
      let decimals = report.token.decimals ?? 0
      for (const a of res.value) {
        const info = (a.account.data as { parsed: { info: { tokenAmount: { amount: string; decimals: number } } } }).parsed.info
        raw += BigInt(info.tokenAmount.amount)
        decimals = info.tokenAmount.decimals
      }
      return { raw, decimals }
    },
    enabled,
  })
  const amountRaw = holding.data ? (holding.data.raw * BigInt(pct)) / 100n : 0n
  const quote = useQuery({
    queryKey: ['quote', 'sell', report.mint, amountRaw.toString()],
    queryFn: () => getQuote({ inputMint: report.mint, outputMint: SOL_MINT, amount: amountRaw.toString(), slippageBps: 300 }),
    enabled: enabled && amountRaw > 0n,
    refetchInterval: 15_000,
    retry: false,
  })
  const swap = useSwap({ client, owner, send })
  const ui = holding.data ? Number(holding.data.raw) / 10 ** holding.data.decimals : 0
  const impact = quote.data ? Number(quote.data.priceImpactPct) * 100 : null

  if (swap.data) return <Success sig={swap.data} report={report} onDone={() => router.back()} sold />

  return (
    <>
      <Card>
        <SectionTitle title="You hold" right={holding.isFetching ? <ActivityIndicator size="small" color={colors.accent} /> : null} />
        <Text style={st.big}>
          {fmtAmount(ui)} {report.token.symbol}
        </Text>
        <View style={st.presets}>
          {SELL_PRESETS.map((p) => (
            <Pill key={p} label={p === 100 ? 'Max' : `${p}%`} active={pct === p} onPress={() => setPct(p)} />
          ))}
        </View>
      </Card>
      {ui === 0 && !holding.isPending ? (
        <Text style={st.body}>This wallet holds none of this token.</Text>
      ) : (
        <Card>
          <SectionTitle title="Quote" />
          {quote.isError ? (
            <Text style={[st.body, { color: colors.fail }]}>{formatError(quote.error)}</Text>
          ) : quote.data ? (
            <>
              <Row label="You sell" value={`${fmtAmount((ui * pct) / 100)} ${report.token.symbol}`} />
              <Row label="You receive" value={`≈ ${(Number(quote.data.outAmount) / LAMPORTS).toFixed(4)} SOL`} strong />
              <Row label="Price impact" value={fmtPct(impact, 2, false)} color={impact! > 5 ? colors.fail : undefined} />
              <Row label="Route" value={routeLabel(quote.data)} />
            </>
          ) : (
            <ActivityIndicator color={colors.accent} />
          )}
        </Card>
      )}
      <PrimaryButton
        label={swap.isPending ? 'Confirm in your wallet…' : 'Sell with wallet'}
        icon="exit-outline"
        tone="danger"
        loading={swap.isPending}
        disabled={!enabled || !quote.data}
        onPress={() => quote.data && swap.mutate(quote.data)}
      />
      {swap.isError && <Text style={[st.body, { color: colors.fail }]}>{formatError(swap.error)}</Text>}
    </>
  )
}

/* ------------------------------------------------------------------ shared */

function useSwap({ client, owner, send }: { client: SolanaClient; owner: string; send: SendFn }) {
  return useMutation({
    mutationFn: async (quote: JupQuote) => {
      const [{ transaction }, slot] = await Promise.all([
        buildSwapTransaction(quote, owner),
        client.rpc.getSlot({ commitment: 'confirmed' }).send(),
      ])
      // Mobile Wallet Adapter: the wallet app shows the transaction, signs it and submits it.
      const sigBytes = await send(transaction, slot)
      const sig = getBase58Decoder().decode(sigBytes)
      await waitForConfirmation(client, sig)
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success)
      return sig
    },
  })
}

async function waitForConfirmation(client: SolanaClient, sig: string) {
  for (let i = 0; i < 45; i++) {
    const { value } = await client.rpc.getSignatureStatuses([toSignature(sig)]).send()
    const s = value[0]
    if (s?.err) throw new Error('The transaction failed on-chain (slippage or the price moved). Nothing was swapped.')
    if (s?.confirmationStatus === 'confirmed' || s?.confirmationStatus === 'finalized') return
    await new Promise((r) => setTimeout(r, 1500))
  }
  throw new Error(`Submitted, but not confirmed yet. Check ${shortAddress(sig, 6)} on Solscan.`)
}

function Success({ sig, report, onDone, sold }: { sig: string; report: ScanReport; onDone: () => void; sold?: boolean }) {
  return (
    <Card style={{ borderColor: `${colors.pass}88`, alignItems: 'center' }}>
      <Ionicons name="checkmark-circle" size={56} color={colors.pass} />
      <Text style={st.sym}>{sold ? 'Sold' : 'Bought'} ${report.token.symbol}</Text>
      <Pressable onPress={() => void WebBrowser.openBrowserAsync(`https://solscan.io/tx/${sig}`)}>
        <Text style={st.link}>View on Solscan · {shortAddress(sig, 6)}</Text>
      </Pressable>
      {!sold && <Text style={st.body}>Tip: tap the bell on the report to get an alert if liquidity is pulled.</Text>}
      <View style={{ alignSelf: 'stretch' }}>
        <PrimaryButton label="Done" onPress={onDone} />
      </View>
    </Card>
  )
}

function Row({ label, value, strong, color }: { label: string; value: string; strong?: boolean; color?: string }) {
  return (
    <View style={st.row}>
      <Text style={st.rowLabel}>{label}</Text>
      <Text style={[st.rowValue, strong && { fontSize: 16, fontWeight: '800' }, color ? { color } : null]} numberOfLines={1}>
        {value}
      </Text>
    </View>
  )
}

function HoldButton({ label, onComplete, ms = 2000 }: { label: string; onComplete: () => void; ms?: number }) {
  const [progress] = useState(() => new Animated.Value(0))
  const anim = useRef<Animated.CompositeAnimation | null>(null)
  useEffect(() => () => anim.current?.stop(), [])
  return (
    <Pressable
      onPressIn={() => {
        void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light)
        anim.current = Animated.timing(progress, { toValue: 1, duration: ms, useNativeDriver: false })
        anim.current.start(({ finished }) => finished && onComplete())
      }}
      onPressOut={() => {
        anim.current?.stop()
        Animated.timing(progress, { toValue: 0, duration: 150, useNativeDriver: false }).start()
      }}
      style={st.hold}
    >
      <Animated.View
        style={[StyleSheet.absoluteFill, { backgroundColor: `${colors.fail}55`, width: progress.interpolate({ inputRange: [0, 1], outputRange: ['0%', '100%'] }) }]}
      />
      <Text style={[st.body, { color: colors.text, fontWeight: '700' }]}>{label}</Text>
    </Pressable>
  )
}

const st = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.bg },
  head: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  sym: { color: colors.text, fontSize: 18, fontWeight: '800' },
  sub: { color: colors.muted, fontSize: 12 },
  big: { color: colors.text, fontSize: 24, fontWeight: '800', fontVariant: ['tabular-nums'] },
  body: { color: colors.muted, fontSize: 14, lineHeight: 20 },
  warnText: { color: colors.warn, fontSize: 13, lineHeight: 18 },
  footnote: { color: colors.faint, fontSize: 11, lineHeight: 15, textAlign: 'center' },
  link: { color: colors.accent, fontSize: 14, fontWeight: '600' },
  tabs: { flexDirection: 'row', backgroundColor: colors.card, borderRadius: 12, padding: 4, borderWidth: 1, borderColor: colors.border },
  tab: { flex: 1, alignItems: 'center', paddingVertical: 10, borderRadius: 9 },
  tabActive: { backgroundColor: colors.cardHi },
  tabText: { color: colors.muted, fontWeight: '700' },
  tabTextActive: { color: colors.text },
  presets: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  preset: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 12, paddingVertical: 9, borderRadius: 10, backgroundColor: colors.cardHi },
  presetActive: { backgroundColor: colors.accent },
  presetText: { color: colors.text, fontWeight: '700', fontSize: 13 },
  presetTextActive: { color: colors.accentInk },
  input: { backgroundColor: colors.cardHi, color: colors.text, borderRadius: 10, paddingHorizontal: 12, height: 44, fontSize: 15 },
  row: { flexDirection: 'row', justifyContent: 'space-between', gap: 12 },
  rowLabel: { color: colors.muted, fontSize: 13 },
  rowValue: { color: colors.text, fontSize: 13, fontWeight: '600', flexShrink: 1, textAlign: 'right', fontVariant: ['tabular-nums'] },
  exitRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  ack: { flexDirection: 'row', alignItems: 'flex-start', gap: 10, padding: 12, backgroundColor: colors.card, borderRadius: 12, borderWidth: 1, borderColor: colors.border },
  hold: { height: 52, borderRadius: 14, borderWidth: 1, borderColor: colors.fail, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
})
