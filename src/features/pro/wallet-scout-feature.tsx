import Ionicons from '@expo/vector-icons/Ionicons'
import { useStore } from '@nanostores/react'
import { getPrimarySkrDomain } from '@solana-mobile/skr-domain'
import { hasSeekerGenesisToken } from '@solana-mobile/skr-genesis-token'
import { address } from '@solana/kit'
import { useMutation, useQuery } from '@tanstack/react-query'
import type { Account, useMobileWallet } from '@wallet-ui/react-native-kit'
import { useRouter } from 'expo-router'
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native'

import { useAppCluster } from '@/features/cluster/data-access/cluster-provider'
import { fmtUsd } from '@/features/core/format'
import { $pro } from '@/features/core/storage'
import { colors, verdictMeta } from '@/features/core/theme'
import { scoutApi } from '@/features/scan/scout-api'
import { Attribution, Card, PrimaryButton, SectionTitle, TokenAvatar, VerdictBadge } from '@/features/scan/ui/scan-ui'
import { mainnetRpc } from '@/features/wallet/data-access/mainnet-rpc'
import { useWalletSignIn } from '@/features/wallet/data-access/use-wallet-sign-in'
import { formatError } from '@/features/wallet/util/format-error'

const TOKEN_PROGRAMS = ['TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA', 'TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb']

/**
 * Seeker Pro: Sign In With Solana proves you own the wallet (free, no transaction), then we check
 * for the Seeker Genesis Token on mainnet. Holders get unlimited watchlist alerts.
 */
export function SeekerProCard({ account, wallet }: { account: Account; wallet: ReturnType<typeof useMobileWallet> }) {
  const pro = useStore($pro)
  const { cluster } = useAppCluster()
  const signIn = useWalletSignIn({ account, cluster: cluster.id, signIn: wallet.signIn })
  const verify = useMutation({
    mutationFn: async () => {
      await signIn.mutateAsync('Sign in to Scout to verify your Seeker Genesis Token. This is free and sends no transaction.')
      const [hasToken, domain] = await Promise.all([
        hasSeekerGenesisToken(mainnetRpc, account.address),
        getPrimarySkrDomain(mainnetRpc, account.address).catch(() => null),
      ])
      $pro.set({ address: account.address, hasGenesisToken: !!hasToken, verifiedAt: Date.now(), skrDomain: domain ?? null })
      return !!hasToken
    },
  })
  const verifiedHere = pro.address === account.address && pro.verifiedAt

  return (
    <Card style={pro.hasGenesisToken && verifiedHere ? { borderColor: `${colors.accent}88` } : undefined}>
      <View style={st.row}>
        <View style={st.icon}>
          <Ionicons name="phone-portrait" size={18} color={colors.accent} />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={st.title}>Seeker Pro</Text>
          <Text style={st.sub}>
            {verifiedHere
              ? pro.hasGenesisToken
                ? `Active${pro.skrDomain ? ` · ${pro.skrDomain}` : ''} · unlimited alerts`
                : 'No Seeker Genesis Token in this wallet'
              : 'Seeker Genesis Token holders get unlimited watchlist alerts.'}
          </Text>
        </View>
        {verifiedHere && pro.hasGenesisToken && <Ionicons name="checkmark-circle" size={22} color={colors.accent} />}
      </View>
      {!(verifiedHere && pro.hasGenesisToken) && (
        <PrimaryButton
          label={verifiedHere ? 'Verify again' : 'Verify with Sign In With Solana'}
          icon="finger-print"
          tone={verifiedHere ? 'ghost' : 'accent'}
          loading={verify.isPending}
          onPress={() => verify.mutate()}
        />
      )}
      {verify.isError && <Text style={st.err}>{formatError(verify.error)}</Text>}
    </Card>
  )
}

interface Holding {
  mint: string
  uiAmount: number
}

async function loadHoldings(owner: string): Promise<Holding[]> {
  const results = await Promise.all(
    TOKEN_PROGRAMS.map((programId) =>
      mainnetRpc.getTokenAccountsByOwner(address(owner), { programId: address(programId) }, { encoding: 'jsonParsed' }).send(),
    ),
  )
  const byMint = new Map<string, number>()
  for (const r of results) {
    for (const a of r.value) {
      const info = (a.account.data as { parsed: { info: { mint: string; tokenAmount: { uiAmount: number | null; decimals: number } } } }).parsed.info
      const amt = info.tokenAmount.uiAmount ?? 0
      // Skip NFTs (decimals 0, amount 1) and empty accounts
      if (amt <= 0 || (info.tokenAmount.decimals === 0 && amt === 1)) continue
      byMint.set(info.mint, (byMint.get(info.mint) ?? 0) + amt)
    }
  }
  return [...byMint.entries()].map(([mint, uiAmount]) => ({ mint, uiAmount }))
}

/** Bag health: a risk score for every token in the connected wallet. */
export function BagHealthCard({ owner }: { owner: string }) {
  const router = useRouter()
  const health = useQuery({
    queryKey: ['bag-health', owner],
    queryFn: async () => {
      const holdings = await loadHoldings(owner)
      if (!holdings.length) return { rows: [], total: 0 }
      const { holdings: scores } = await scoutApi.holdings(holdings.slice(0, 20).map((h) => h.mint))
      const rows = scores
        .filter((s) => s.known)
        .map((s) => {
          const amt = holdings.find((h) => h.mint === s.mint)?.uiAmount ?? 0
          return { ...s, amount: amt, valueUsd: s.priceUsd !== null ? s.priceUsd * amt : null }
        })
        .sort((a, b) => a.score - b.score)
      return { rows, total: holdings.length }
    },
    staleTime: 60_000,
  })

  const flagged = health.data?.rows.filter((r) => r.verdict === 'danger' || r.verdict === 'high') ?? []

  return (
    <Card>
      <SectionTitle title="Bag health" right={health.isFetching ? <ActivityIndicator size="small" color={colors.accent} /> : null} />
      {health.isPending ? (
        <Text style={st.sub}>Scanning every token in your wallet…</Text>
      ) : health.isError ? (
        <Text style={st.err}>{formatError(health.error)}</Text>
      ) : !health.data.rows.length ? (
        <Text style={st.sub}>No tradeable tokens found in this wallet on mainnet.</Text>
      ) : (
        <>
          <Text style={[st.summary, { color: flagged.length ? colors.fail : colors.pass }]}>
            {flagged.length
              ? `${flagged.length} of ${health.data.rows.length} tokens need attention`
              : `All ${health.data.rows.length} tokens look okay`}
          </Text>
          {health.data.rows.map((r) => (
            <Pressable key={r.mint} style={st.item} onPress={() => router.push({ pathname: '/token/[mint]', params: { mint: r.mint } })}>
              <TokenAvatar uri={r.image} symbol={r.symbol} size={34} />
              <View style={{ flex: 1 }}>
                <Text style={st.title}>${r.symbol}</Text>
                <Text style={st.sub} numberOfLines={1}>
                  {fmtUsd(r.valueUsd)} · {r.headline}
                </Text>
              </View>
              {r.verdict === 'danger' || r.verdict === 'high' ? (
                <Pressable
                  style={[st.exit, { borderColor: verdictMeta[r.verdict].color }]}
                  onPress={() => router.push({ pathname: '/buy/[mint]', params: { mint: r.mint, side: 'sell' } })}
                >
                  <Text style={[st.exitText, { color: verdictMeta[r.verdict].color }]}>Exit</Text>
                </Pressable>
              ) : null}
              <VerdictBadge verdict={r.verdict} score={r.score} compact />
            </Pressable>
          ))}
          {health.data.total > 20 && <Text style={st.sub}>Showing the first 20 of {health.data.total} tokens.</Text>}
          <Attribution />
        </>
      )}
    </Card>
  )
}

const st = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  icon: { width: 36, height: 36, borderRadius: 10, backgroundColor: `${colors.accent}1A`, alignItems: 'center', justifyContent: 'center' },
  title: { color: colors.text, fontSize: 15, fontWeight: '700' },
  sub: { color: colors.muted, fontSize: 12, lineHeight: 17 },
  err: { color: colors.fail, fontSize: 13 },
  summary: { fontSize: 14, fontWeight: '700' },
  item: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 5 },
  exit: { borderWidth: 1, borderRadius: 8, paddingHorizontal: 8, paddingVertical: 3 },
  exitText: { fontSize: 12, fontWeight: '700' },
})
