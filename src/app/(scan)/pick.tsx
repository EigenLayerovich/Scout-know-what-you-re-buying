import { useLocalSearchParams } from 'expo-router'

import { ScanFeaturePick } from '@/features/scan/scan-feature-pick'

export default function Pick() {
  const { text } = useLocalSearchParams<{ text: string }>()
  return <ScanFeaturePick text={text ?? ''} />
}
