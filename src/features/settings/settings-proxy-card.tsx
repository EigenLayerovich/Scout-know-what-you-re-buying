import { useStore } from '@nanostores/react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { StyleSheet, Text, TextInput, View } from 'react-native'

import { $proxyOverride } from '@/features/core/storage'
import { colors } from '@/features/core/theme'
import { PROXY_URL, scoutApi } from '@/features/scan/scout-api'
import { Card, PrimaryButton } from '@/features/scan/ui/scan-ui'
import { formatError } from '@/features/wallet/util/format-error'

/** Lets one APK point at a different Scout proxy without rebuilding. */
export function SettingsProxyCard() {
  const override = useStore($proxyOverride)
  const [value, setValue] = useState(override)
  const [invalid, setInvalid] = useState(false)
  const qc = useQueryClient()
  const test = useMutation({ mutationFn: scoutApi.health })

  const save = () => {
    const v = value.trim()
    setInvalid(false)
    if (v && !/^https:\/\/[^\s]+$/.test(v)) {
      setInvalid(true)
      return
    }
    $proxyOverride.set(v)
    void qc.invalidateQueries()
    test.mutate()
  }

  return (
    <Card>
      <Text style={st.title}>Data source</Text>
      <Text style={st.sub}>
        Token data by CoinGecko API, via the Scout proxy. Swaps are routed by Jupiter and signed in your wallet via Mobile Wallet Adapter.
      </Text>
      <TextInput
        value={value}
        onChangeText={setValue}
        placeholder={PROXY_URL}
        placeholderTextColor={colors.faint}
        autoCapitalize="none"
        autoCorrect={false}
        keyboardType="url"
        style={st.input}
      />
      <View style={{ flexDirection: 'row', gap: 10 }}>
        <View style={{ flex: 1 }}>
          <PrimaryButton label="Save & test" tone="ghost" onPress={save} loading={test.isPending} />
        </View>
        {override ? (
          <View style={{ flex: 1 }}>
            <PrimaryButton label="Use default" tone="ghost" onPress={() => { setValue(''); $proxyOverride.set(''); void qc.invalidateQueries() }} />
          </View>
        ) : null}
      </View>
      {invalid && <Text style={{ color: colors.fail }}>Enter a full https:// URL.</Text>}
      {test.isSuccess && <Text style={{ color: colors.pass }}>Connected ✓</Text>}
      {test.isError && <Text style={{ color: colors.fail }}>{formatError(test.error)}</Text>}
    </Card>
  )
}

const st = StyleSheet.create({
  title: { color: colors.text, fontSize: 18, fontWeight: '700' },
  sub: { color: colors.muted, fontSize: 13, lineHeight: 18 },
  input: { backgroundColor: colors.cardHi, color: colors.text, borderRadius: 10, paddingHorizontal: 12, height: 44, fontSize: 14 },
})
