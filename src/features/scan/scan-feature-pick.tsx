import Ionicons from '@expo/vector-icons/Ionicons'
import { useRouter } from 'expo-router'
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native'

import { colors } from '@/features/core/theme'
import { parseInput, shortAddress } from '@/features/scan/parse-input'
import { Card } from '@/features/scan/ui/scan-ui'

/** A shared message contained several addresses (e.g. a Telegram "calls" post): let the user choose. */
export function ScanFeaturePick({ text }: { text: string }) {
  const router = useRouter()
  const { candidates } = parseInput(text)
  return (
    <ScrollView style={{ flex: 1, backgroundColor: colors.bg }} contentContainerStyle={{ padding: 16, gap: 12 }}>
      <Text style={st.lead}>Found {candidates.length} addresses in what you shared. Which one should Scout check?</Text>
      <Card>
        {candidates.map((c) => (
          <Pressable key={c.address} style={st.row} onPress={() => router.replace({ pathname: '/token/[mint]', params: { mint: c.address } })}>
            <Ionicons name={c.hint === 'pool' ? 'water-outline' : 'ellipse-outline'} size={18} color={colors.accent} />
            <View style={{ flex: 1 }}>
              <Text style={st.addr}>{shortAddress(c.address, 8)}</Text>
              <Text style={st.sub}>
                from {c.source}
                {c.hint === 'pool' ? ' · trading pool' : c.hint === 'token' ? ' · token' : ''}
              </Text>
            </View>
            <Ionicons name="chevron-forward" size={16} color={colors.faint} />
          </Pressable>
        ))}
      </Card>
    </ScrollView>
  )
}

const st = StyleSheet.create({
  lead: { color: colors.muted, fontSize: 14, lineHeight: 20 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 8 },
  addr: { color: colors.text, fontFamily: 'monospace', fontSize: 14 },
  sub: { color: colors.muted, fontSize: 12 },
})
