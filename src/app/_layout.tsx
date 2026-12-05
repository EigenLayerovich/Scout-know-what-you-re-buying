import '../global.css'
// Registers the background alert task at module load, as expo-task-manager requires.
import '@/features/watchlist/alerts'

import Ionicons from '@expo/vector-icons/Ionicons'
import * as Notifications from 'expo-notifications'
import { useRootNavigationState, useRouter } from 'expo-router'
import { Tabs } from 'expo-router/js-tabs'
import { useEffect, useRef } from 'react'
import { Uniwind } from 'uniwind'

import { AppProviders } from '@/features/core/data-access/app-providers'
import { routeInput } from '@/features/scan/route-input'
import { useTheme } from '@/features/shell/data-access/use-theme'
import { addSharedTextListener, getInitialSharedText } from '../../modules/scout-intent'

Uniwind.setTheme('dark')

export default function Layout() {
  return (
    <AppProviders>
      <AppTabs />
      <IncomingHandlers />
    </AppProviders>
  )
}

/**
 * Phone-native entry points:
 *  - Android share sheet and text-selection menu (native module scout-intent)
 *  - Tapping a watchlist alert notification
 */
function IncomingHandlers() {
  const router = useRouter()
  const nav = useRootNavigationState()
  const ready = !!nav?.key
  const handledInitial = useRef(false)
  const handledNotification = useRef<string | null>(null)
  const lastNotification = Notifications.useLastNotificationResponse()

  useEffect(() => {
    if (!ready) return
    if (!handledInitial.current) {
      handledInitial.current = true
      const initial = getInitialSharedText()
      if (initial) routeInput(initial, router)
    }
    return addSharedTextListener((text) => routeInput(text, router))
  }, [ready, router])

  useEffect(() => {
    if (!ready || !lastNotification) return
    const id = lastNotification.notification.request.identifier
    const mint = lastNotification.notification.request.content.data?.mint
    if (handledNotification.current === id || typeof mint !== 'string') return
    handledNotification.current = id
    router.push({ pathname: '/token/[mint]', params: { mint } })
  }, [ready, lastNotification, router])

  return null
}

function AppTabs() {
  const { backgroundColor, mutedColor, tintColor } = useTheme()

  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        sceneStyle: { backgroundColor },
        tabBarActiveTintColor: tintColor,
        tabBarHideOnKeyboard: true,
        tabBarInactiveTintColor: mutedColor,
        tabBarStyle: { backgroundColor, borderTopColor: '#1E2733' },
      }}
    >
      <Tabs.Screen
        name="(scan)"
        options={{
          tabBarIcon: ({ color, focused, size }) => (
            <Ionicons color={color as string} name={focused ? 'scan-circle' : 'scan-circle-outline'} size={size + 2} />
          ),
          title: 'Scan',
        }}
      />
      <Tabs.Screen
        name="watchlist"
        options={{
          tabBarIcon: ({ color, focused, size }) => (
            <Ionicons color={color as string} name={focused ? 'notifications' : 'notifications-outline'} size={size} />
          ),
          title: 'Watchlist',
        }}
      />
      <Tabs.Screen
        name="wallet"
        options={{
          tabBarIcon: ({ color, focused, size }) => (
            <Ionicons color={color as string} name={focused ? 'wallet' : 'wallet-outline'} size={size} />
          ),
          title: 'Wallet',
        }}
      />
      <Tabs.Screen
        name="settings"
        options={{
          tabBarIcon: ({ color, focused, size }) => (
            <Ionicons color={color as string} name={focused ? 'settings' : 'settings-outline'} size={size} />
          ),
          title: 'Settings',
        }}
      />
    </Tabs>
  )
}
