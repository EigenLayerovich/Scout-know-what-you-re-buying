# Scout: know what you're buying

**Share any Solana token to Scout and get a rug check in about two seconds. Then buy with guardrails, signed in your own wallet.**

Memecoin calls reach you on your phone: an X post, a Telegram group, a friend's DexScreener link. Scout works where those calls arrive. Tap **Share → Scout**, or long-press a contract address in *any* app and tap **Scout** in the text-selection menu. You get a plain-English safety report built from CoinGecko onchain data. If you still want in, Scout checks that you can *exit* before letting you enter, sizes your position by risk, and hands the swap to your wallet through Mobile Wallet Adapter.

> Built for the **Long Tail** hackathon (CoinGecko API × Solana Mobile, Seeker track). New project, built from scratch during the hackathon (Dec 2026).

📱 **APK:** [Releases → scout.apk](../../releases/latest) · 🎬 **Demo video (3 min):** _link_ · 🧪 Judges: see [Try it in 60 seconds](#try-it-in-60-seconds)

| Share to Scout | Safety report | Guarded buy | Watchlist alerts |
|---|---|---|---|
| ![share](docs/screenshots/1-share.png) | ![report](docs/screenshots/2-report.png) | ![buy](docs/screenshots/3-buy.png) | ![alerts](docs/screenshots/4-alerts.png) |

---

## Why it only makes sense on a phone

| Phone-native surface | What Scout does with it |
|---|---|
| **Android share sheet** (`ACTION_SEND`) | Share a tweet, Telegram message or any DexScreener / pump.fun / Birdeye / GMGN / Solscan / Jupiter link. Scout extracts the token (pool links resolve to the token) and scans it. |
| **Text-selection menu** (`ACTION_PROCESS_TEXT`) | Long-press a contract address in any app → **Scout**. No copy, no app switch, no paste. |
| **Camera** | Scan token QR codes and Solana Pay codes (`spl-token=` is read). |
| **Background work + notifications** | Watched tokens are checked about every 15 minutes, even when Scout is closed. You get a push alert when liquidity is pulled or the price moves sharply. Tapping the alert opens a fresh scan. |
| **Haptics** | The verdict is felt as well as seen: success, warning or error. |
| **Mobile Wallet Adapter** | Every trade and sign-in is approved in the user's wallet app. Scout never touches keys. |
| **Seeker Genesis Token** | Verified with Sign In With Solana (free, no transaction) and unlocks Seeker Pro (unlimited alerts). `.skr` domains are shown. |

## Features

- **Scan from anywhere:** share sheet, text selection, QR, paste, or search by name or `$TICKER`. If a Telegram post contains several addresses, Scout lets you pick one.
- **Explainable risk score (0–100)** across 17 checks. Each row says in one sentence why it matters and which CoinGecko endpoint it came from.
  Honeypot · freeze authority · mint authority · liquidity · liquidity/market cap · top-10 concentration (LP accounts excluded) · largest holder · creator holdings · pool age · sell pressure (unique wallets) · wash-trading turnover · active traders · biggest recent sell vs pool depth · market cap · holder count · GT Score · project info.
  Critical flags cap the score, so a token with active freeze authority can never look "fine".
- **Live chart** (1H / 1D / 1W / 1M) you can scrub with a finger, plus buyer vs seller flow per window, top holders with LP tags, latest trades and every pool.
- **Guarded buy** (Jupiter → MWA):
  - **Exit check:** before you buy, Scout quotes *selling* the exact tokens you'd receive. No route = blocked. A big instant round-trip loss reveals hidden transfer taxes or fake liquidity.
  - **Risk-based limits:** *Caution* caps at 1 SOL, *High risk* caps at 0.1 SOL and needs you to acknowledge the red flags, *Avoid* is blocked (hold for 2 s to override, max 0.05 SOL). Honeypots, freeze authority and no-exit tokens can never be overridden.
  - Slippage set by risk, price impact and minimum received shown, on-chain confirmation, Solscan link.
- **One-tap exit:** sell 25 / 50 / 100% of a position from the report.
- **Bag health:** connect a wallet and every token you hold is scored. Dangerous ones get an **Exit** button.
- **Watchlist alerts:** liquidity-pull and price-move thresholds, background checks, deep-linked notifications.
- **Share the verdict:** send a text summary of the report back to the group chat that shilled the token.

## How the CoinGecko API is used

CoinGecko onchain data is the product: every score, chart and alert comes from it. All calls go through our proxy ([`proxy/`](proxy)), which holds the key, exposes only fixed routes and caches at the edge. Analyst plan endpoints (Solana network id `solana`):

| Endpoint | Used for |
|---|---|
| `/onchain/networks/solana/tokens/{address}/info` | Honeypot, mint and freeze authority, GT Score and its breakdown, holder count and distribution, creator holding %, socials, logo |
| `/onchain/networks/solana/tokens/{address}/top_holders` | Concentration and largest holder, with liquidity-pool accounts excluded |
| `/onchain/networks/solana/tokens/{address}` | Price, market cap, FDV, total reserve |
| `/onchain/networks/solana/tokens/{address}/pools` | Liquidity, pool age, per-window buys/sells/buyers/sellers, volume, price change (summed across pools) |
| `/onchain/networks/solana/pools/{pool}/trades` | Latest trades, biggest recent sell vs pool depth, unique wallets |
| `/onchain/networks/solana/pools/{pool}/ohlcv/{timeframe}` | Price chart (minute / hour / day) |
| `/onchain/networks/solana/pools/{pool}` | Resolving a shared pool link (DexScreener, GeckoTerminal, Axiom) to its token |
| `/onchain/networks/solana/tokens/multi/{addresses}?include=top_pools` | Watchlist alert polling and bag-health scoring (batched) |
| `/onchain/search/pools?network=solana` | Search by name or ticker |
| `/onchain/networks/solana/trending_pools` | "Trending on Solana" on the home screen |

**Attribution:** "Data by CoinGecko API" (linking to coingecko.com/en/api) appears under every chart, list and report that shows CoinGecko data, per the [attribution guide](https://brand.coingecko.com/resources/attribution-guide).

**Risk engine:** [`proxy/src/risk.ts`](proxy/src/risk.ts) is a pure, unit-tested function from raw CoinGecko responses to the report. It is calibrated against live data: BONK scores 95, while fresh micro-cap pump.fun tokens land in *Caution* with specific reasons.

## How Solana Mobile is used

- **Scaffolded** from the official template: `solana-mobile/templates` → `expo-kit-wallet` (Expo SDK 58, React Native 0.88, Solana Kit, `@wallet-ui/react-native-kit`).
- **Mobile Wallet Adapter** for every wallet interaction:
  - `connect`: authorize the wallet.
  - `signIn` (**Sign In With Solana**): proves wallet ownership before granting Seeker Pro. Free, no transaction.
  - `signAndSendTransactions`: Jupiter swap transactions (buy and sell). The wallet signs and submits, and Scout waits for confirmation via RPC.
- **Seeker-specific:** `@solana-mobile/skr-genesis-token` checks for the Seeker Genesis Token (unlocks Seeker Pro), and `@solana-mobile/skr-domain` shows the user's `.skr` name.
- **Native Android module** ([`modules/scout-intent`](modules/scout-intent)): Kotlin Expo module receiving `ACTION_SEND` and `ACTION_PROCESS_TEXT`, on both cold start and warm start (`onNewIntent`).
- **Mainnet by default** (real tokens, real Jupiter routes). Devnet and testnet remain available in Settings → Cluster for testing the sign-in flow.

## Architecture

```mermaid
flowchart LR
  subgraph Phone[Android / Seeker]
    S[Share sheet / text selection / QR] --> P[parse-input.ts]
    P --> R[Report screen]
    R --> B[Guarded buy]
    W[Background task, every 15 min] --> N[Notification]
  end
  R -- /v1/scan --> X[Scout proxy<br/>Cloudflare Worker]
  W -- /v1/watch --> X
  X -- x-cg-pro-api-key --> CG[(CoinGecko API<br/>onchain)]
  B -- quote + exit quote --> J[Jupiter]
  B -- signAndSendTransactions --> MWA[Wallet app<br/>Mobile Wallet Adapter]
  MWA --> SOL[(Solana mainnet)]
```

## Try it in 60 seconds

1. Install the APK from [Releases](../../releases/latest) on an Android phone or Seeker. You need a Solana wallet app (Seed Vault Wallet, Phantom, Solflare) or [Fake Wallet](https://github.com/solana-mobile/mobile-wallet-adapter/releases) on an emulator.
2. Open X or Telegram, long-press any Solana contract address → **Scout**. Or tap **Share → Scout** on a DexScreener link.
3. Read the report, tap the 🔔 to watch it, then open **Watchlist** → turn on alerts → long-press the token → **Send test alert**.
4. **Wallet** tab → Connect → **Verify with Sign In With Solana** (free, no SOL needed).
5. On a token report, tap **Buy**. The quote and exit check load without a wallet. Approving in your wallet needs a little mainnet SOL (0.05 SOL is enough).

## Setup (developers)

```bash
git clone <this repo> && cd scout
npm install
cp .env.example .env            # set EXPO_PUBLIC_SCOUT_PROXY_URL
npm test                         # risk engine, parser, guardrails, proxy handler
npm run android                  # dev build on a device or emulator
./scripts/build-apk.sh           # release APK → dist/scout.apk
```

### Deploy the proxy (keeps the CoinGecko key out of the APK)

```bash
cd proxy
npm install
npx wrangler login
npx wrangler secret put COINGECKO_API_KEY   # paste your Analyst key
npx wrangler deploy                          # prints https://scout-proxy.<you>.workers.dev
COINGECKO_API_KEY=... npm run smoke -- DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263   # optional live check
```

Routes: `GET /v1/scan/:mint`, `/v1/ohlcv/:pool?range=1h|1d|1w|1m`, `/v1/watch?mints=`, `/v1/holdings?mints=`, `/v1/search?q=`, `/v1/trending`, `/health`. There is no open passthrough: mint and pool inputs are validated, and every upstream response is cached at the edge (15 s–1 h by endpoint).

## Security and honesty notes

- No secrets in the repo or the APK. `.env`, `.dev.vars` and Wrangler secrets are gitignored, and `EXPO_PUBLIC_*` holds only URLs.
- Scout never holds keys. Every transaction is built by Jupiter and approved in the user's wallet.
- The score is a heuristic over public onchain data. It is not financial advice and cannot catch every scam. The app says so on every report.

## Project layout

```
src/app/                 expo-router screens (scan, token/[mint], buy/[mint], camera, pick, watchlist, wallet, settings)
src/features/scan/       input parsing, API client, report UI, chart
src/features/buy/        Jupiter client, exit check, guardrail policy
src/features/watchlist/  alert rules, background task, notifications
src/features/pro/        Seeker Pro (SIWS + Genesis Token), bag health
modules/scout-intent/    Kotlin Expo module: share sheet + text-selection intents
proxy/                   Cloudflare Worker: CoinGecko aggregator + risk engine + tests
```

## License

Apache-2.0 (see [LICENSE](LICENSE), inherited from the Solana Mobile template).
