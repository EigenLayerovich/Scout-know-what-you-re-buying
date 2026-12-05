import { useLocalSearchParams } from 'expo-router'

import { ScanFeatureReport } from '@/features/scan/scan-feature-report'

export default function TokenReport() {
  const { mint } = useLocalSearchParams<{ mint: string }>()
  return <ScanFeatureReport key={mint} mint={mint} />
}
