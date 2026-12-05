import { Stack } from 'expo-router/stack'

import { colors } from '@/features/core/theme'

export default function ScanLayout() {
  return (
    <Stack
      screenOptions={{
        headerStyle: { backgroundColor: colors.bg },
        headerTintColor: colors.text,
        headerTitleStyle: { color: colors.text, fontWeight: '700' },
        headerShadowVisible: false,
        contentStyle: { backgroundColor: colors.bg },
      }}
    >
      <Stack.Screen name="index" options={{ headerShown: false }} />
      <Stack.Screen name="token/[mint]" options={{ title: '' }} />
      <Stack.Screen name="buy/[mint]" options={{ presentation: 'modal', title: 'Trade' }} />
      <Stack.Screen name="camera" options={{ presentation: 'fullScreenModal', headerShown: false, animation: 'fade' }} />
      <Stack.Screen name="pick" options={{ title: 'Pick a token' }} />
    </Stack>
  )
}
