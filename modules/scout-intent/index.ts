import { requireOptionalNativeModule } from 'expo'
import type { EventSubscription } from 'expo-modules-core'

interface ScoutIntentNative {
  getInitialText(): string | null
  addListener(event: 'onSharedText', listener: (e: { text: string }) => void): EventSubscription
}

// Optional so the JS bundle still runs where the native module is absent (web, Expo Go).
const native = requireOptionalNativeModule<ScoutIntentNative>('ScoutIntent')

/** Text the app was launched with via the share sheet or the text-selection menu. */
export function getInitialSharedText(): string | null {
  return native?.getInitialText() ?? null
}

/** Fires when text is shared to / selected into the app while it is already running. */
export function addSharedTextListener(listener: (text: string) => void): () => void {
  const sub = native?.addListener('onSharedText', (e) => listener(e.text))
  return () => sub?.remove()
}
