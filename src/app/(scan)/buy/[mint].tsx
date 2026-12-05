import { useLocalSearchParams } from 'expo-router'

import { BuyFeature } from '@/features/buy/buy-feature'

export default function Trade() {
  const { mint, side } = useLocalSearchParams<{ mint: string; side?: string }>()
  return <BuyFeature mint={mint} initialSide={side === 'sell' ? 'sell' : 'buy'} />
}
