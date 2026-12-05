import Ionicons from '@expo/vector-icons/Ionicons'
import { CameraView, useCameraPermissions, type BarcodeScanningResult } from 'expo-camera'
import * as Haptics from 'expo-haptics'
import { useRouter } from 'expo-router'
import { useRef, useState } from 'react'
import { Pressable, StyleSheet, Text, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'

import { colors } from '@/features/core/theme'
import { parseInput } from '@/features/scan/parse-input'
import { routeInput } from '@/features/scan/route-input'
import { PrimaryButton } from '@/features/scan/ui/scan-ui'

export function ScanFeatureCamera() {
  const router = useRouter()
  const insets = useSafeAreaInsets()
  const [permission, requestPermission] = useCameraPermissions()
  const [torch, setTorch] = useState(false)
  const [message, setMessage] = useState<string | null>(null)
  const handled = useRef(false)
  const lastRejected = useRef<string | null>(null)

  const onScanned = ({ data }: BarcodeScanningResult) => {
    if (handled.current || data === lastRejected.current) return
    const parsed = parseInput(data)
    if (!parsed.candidates.length) {
      lastRejected.current = data
      setMessage('That QR code has no Solana address in it.')
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning)
      return
    }
    handled.current = true
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success)
    routeInput(data, router, { replace: true })
  }

  if (!permission) return <View style={st.fill} />

  if (!permission.granted) {
    return (
      <View style={[st.fill, st.center, { padding: 24, gap: 16 }]}>
        <Ionicons name="camera-outline" size={48} color={colors.muted} />
        <Text style={st.title}>Camera access</Text>
        <Text style={st.body}>Scout uses the camera only to read token QR codes and Solana Pay codes. Nothing is recorded.</Text>
        <View style={{ alignSelf: 'stretch' }}>
          <PrimaryButton label="Allow camera" icon="camera" onPress={() => void requestPermission()} />
        </View>
        <Pressable onPress={() => router.back()}>
          <Text style={st.link}>Not now</Text>
        </Pressable>
      </View>
    )
  }

  return (
    <View style={st.fill}>
      <CameraView
        style={StyleSheet.absoluteFill}
        facing="back"
        enableTorch={torch}
        barcodeScannerSettings={{ barcodeTypes: ['qr'] }}
        onBarcodeScanned={onScanned}
      />
      <View style={[st.top, { paddingTop: insets.top + 8 }]}>
        <Pressable onPress={() => router.back()} style={st.roundBtn} accessibilityLabel="Close">
          <Ionicons name="close" size={24} color="#fff" />
        </Pressable>
        <Pressable onPress={() => setTorch((t) => !t)} style={st.roundBtn} accessibilityLabel="Toggle flashlight">
          <Ionicons name={torch ? 'flash' : 'flash-off'} size={22} color="#fff" />
        </Pressable>
      </View>
      <View style={st.center} pointerEvents="none">
        <View style={st.frame} />
      </View>
      <View style={[st.bottom, { paddingBottom: insets.bottom + 32 }]}>
        <Text style={st.overlayTitle}>Point at a token QR code</Text>
        <Text style={st.overlayBody}>{message ?? 'Addresses, explorer links and Solana Pay codes are supported.'}</Text>
      </View>
    </View>
  )
}

const st = StyleSheet.create({
  fill: { flex: 1, backgroundColor: '#000' },
  center: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, alignItems: 'center', justifyContent: 'center' },
  title: { color: colors.text, fontSize: 20, fontWeight: '700' },
  body: { color: colors.muted, fontSize: 14, textAlign: 'center', lineHeight: 20 },
  link: { color: colors.muted, fontSize: 14 },
  top: { position: 'absolute', left: 16, right: 16, flexDirection: 'row', justifyContent: 'space-between' },
  roundBtn: { width: 44, height: 44, borderRadius: 22, backgroundColor: '#0008', alignItems: 'center', justifyContent: 'center' },
  frame: { width: 250, height: 250, borderRadius: 28, borderWidth: 3, borderColor: colors.accent },
  bottom: { position: 'absolute', left: 24, right: 24, bottom: 0, alignItems: 'center', gap: 6 },
  overlayTitle: { color: '#fff', fontSize: 18, fontWeight: '700' },
  overlayBody: { color: '#ddd', fontSize: 13, textAlign: 'center' },
})
