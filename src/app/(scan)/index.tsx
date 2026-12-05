import { useLocalSearchParams } from 'expo-router'

import { ScanFeatureHome } from '@/features/scan/scan-feature-home'

export default function ScanHome() {
  const { q } = useLocalSearchParams<{ q?: string }>()
  return <ScanFeatureHome key={q ?? ''} />
}
