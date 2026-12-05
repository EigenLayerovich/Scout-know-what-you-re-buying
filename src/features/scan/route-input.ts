import type { useRouter } from 'expo-router'

import { parseInput } from '@/features/scan/parse-input'

type Router = ReturnType<typeof useRouter>

export type RouteOutcome = 'token' | 'pick' | 'search' | 'nothing'

/** Single entry point for text from the share sheet, text selection, QR codes, paste and typing. */
export function routeInput(text: string, router: Router, opts: { replace?: boolean } = {}): RouteOutcome {
  const parsed = parseInput(text)
  const go = opts.replace ? router.replace : router.push
  if (parsed.candidates.length === 1) {
    go({ pathname: '/token/[mint]', params: { mint: parsed.candidates[0].address } })
    return 'token'
  }
  if (parsed.candidates.length > 1) {
    go({ pathname: '/pick', params: { text: text.slice(0, 2000) } })
    return 'pick'
  }
  if (parsed.query) {
    router.navigate({ pathname: '/', params: { q: parsed.query } })
    return 'search'
  }
  return 'nothing'
}
