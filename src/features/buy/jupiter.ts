import { getBase64Encoder, getTransactionDecoder, type Transaction } from '@solana/kit'

/** Jupiter's keyless Swap API. Override with EXPO_PUBLIC_JUPITER_API_URL (e.g. https://api.jup.ag/swap/v1). */
const JUP = (process.env.EXPO_PUBLIC_JUPITER_API_URL || 'https://lite-api.jup.ag/swap/v1').replace(/\/$/, '')

export const SOL_MINT = 'So11111111111111111111111111111111111111112'
export const LAMPORTS = 1_000_000_000

export interface JupQuote {
  inputMint: string
  inAmount: string
  outputMint: string
  outAmount: string
  otherAmountThreshold: string
  slippageBps: number
  priceImpactPct: string
  routePlan: { swapInfo: { label?: string; ammKey: string } }[]
  contextSlot?: number
  swapUsdValue?: string
}

export class JupiterError extends Error {
  code: string
  constructor(code: string, message: string) {
    super(message)
    this.code = code
  }
}

export async function getQuote(p: { inputMint: string; outputMint: string; amount: string; slippageBps: number }): Promise<JupQuote> {
  const qs = new URLSearchParams({
    inputMint: p.inputMint,
    outputMint: p.outputMint,
    amount: p.amount,
    slippageBps: String(p.slippageBps),
    restrictIntermediateTokens: 'true',
  })
  const res = await fetch(`${JUP}/quote?${qs}`)
  const body = await res.json().catch(() => ({}))
  if (!res.ok || body.error) {
    const code = String(body.errorCode ?? body.error ?? res.status)
    throw new JupiterError(
      code,
      /NO_ROUTE|COULD_NOT_FIND|TOKEN_NOT_TRADABLE/i.test(code) ? 'No swap route exists for this token.' : `Jupiter: ${body.error ?? res.status}`,
    )
  }
  return body as JupQuote
}

/** Builds the swap transaction for the user's wallet to sign. */
export async function buildSwapTransaction(quote: JupQuote, userPublicKey: string): Promise<{ transaction: Transaction; lastValidBlockHeight: number }> {
  const res = await fetch(`${JUP}/swap`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      quoteResponse: quote,
      userPublicKey,
      wrapAndUnwrapSol: true,
      dynamicComputeUnitLimit: true,
      dynamicSlippage: false,
      prioritizationFeeLamports: { priorityLevelWithMaxLamports: { maxLamports: 1_000_000, priorityLevel: 'high' } },
    }),
  })
  const body = await res.json().catch(() => ({}))
  if (!res.ok || !body.swapTransaction) throw new JupiterError('SWAP_BUILD', `Could not build the swap: ${body.error ?? res.status}`)
  const transaction = getTransactionDecoder().decode(getBase64Encoder().encode(body.swapTransaction))
  return { transaction, lastValidBlockHeight: Number(body.lastValidBlockHeight ?? 0) }
}

export interface ExitCheck {
  ok: boolean
  /** What you lose buying and immediately selling: price impact + fees + hidden transfer taxes */
  roundTripLossPct: number | null
  solBack: number | null
  route: string
  error?: string
}

/**
 * Simulates the exit before you enter: quote selling the tokens you are about to receive.
 * No route = you could not get out. A big round-trip loss = hidden tax or very thin liquidity.
 */
export async function checkExitRoute(buy: JupQuote): Promise<ExitCheck> {
  try {
    const sell = await getQuote({ inputMint: buy.outputMint, outputMint: SOL_MINT, amount: buy.outAmount, slippageBps: buy.slippageBps })
    const solIn = Number(buy.inAmount)
    const solBack = Number(sell.outAmount)
    return {
      ok: true,
      roundTripLossPct: solIn > 0 ? Math.max(0, (1 - solBack / solIn) * 100) : null,
      solBack: solBack / LAMPORTS,
      route: routeLabel(sell),
    }
  } catch (e) {
    return { ok: false, roundTripLossPct: null, solBack: null, route: '', error: e instanceof Error ? e.message : String(e) }
  }
}

export const routeLabel = (q: JupQuote) =>
  Array.from(new Set(q.routePlan.map((r) => r.swapInfo.label).filter(Boolean))).join(' → ') || 'Jupiter'
