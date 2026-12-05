# Submission checklist: Long Tail · Seeker Mobile Apps with CoinGecko Data

**Deadline:** 15 Dec 2026, 23:59 UTC (results 22 Dec). Claim the free Analyst key before **12 Dec 23:59 UTC**: https://tally.so/r/4arjxO

## Must-haves (from the listing)

- [ ] Public GitHub repo (this one), with no keys in history: `git log -p | grep -i "x-cg-pro-api-key\|CG-"` should return nothing sensitive
- [ ] Release APK attached to a GitHub Release and linked from the README (`dist/scout.apk`)
- [ ] Demo video ≤ 3:00 showing the wallet flow on a device, public or unlisted ([script](DEMO_SCRIPT.md))
- [ ] README: setup steps, `.env.example`, "How CoinGecko API is used", "How Solana Mobile is used", 2–4 screenshots ✅ (add screenshots to `docs/screenshots/`)
- [ ] "Data by CoinGecko API" shown wherever data appears ✅ (in the app)
- [ ] Native Android from an official template ✅ (`expo-kit-wallet`); not a PWA or webview ✅
- [ ] MWA connect and sign works from a fresh APK install. Test on a second phone or an emulator with Fake Wallet
- [ ] Works against mainnet ✅
- [ ] Build in public: post on X tagging @solanamobile @coingecko_api @superteam

## Before you build the final APK

1. Deploy the proxy (README → "Deploy the proxy") and run `npm run smoke` against it.
2. Put the proxy URL in `.env` → `EXPO_PUBLIC_SCOUT_PROXY_URL=...`.
3. `./scripts/build-apk.sh` → `dist/scout.apk`.
4. Install on the phone and run through [Try it in 60 seconds](../README.md#try-it-in-60-seconds).
5. `gh release create v1.0.0 dist/scout.apk --title "Scout v1.0.0" --notes "Hackathon build"`.

## How Scout maps to the judging criteria

| Criterion | Where it shows |
|---|---|
| Usefulness ("would someone use it next week?") | Every memecoin trader gets calls on their phone daily. Scout sits in the share sheet and the selection menu, where those calls arrive. |
| CoinGecko data at work | 10 onchain endpoints. Data drives the score, the buy limits, the alerts and bag health. The risk engine is unit tested on real responses. |
| Execution | Judges install the APK → select text → report → MWA connect + SIWS (free) → swap. Errors are handled: no route, slippage failure, unconfirmed transaction. |
| Solana integration | MWA `connect`, `signIn`, `signAndSendTransactions`; Jupiter swaps; on-chain confirmation; Seeker Genesis Token + `.skr`. |
| Design and demo | Dark UI, haptics, scrubbable chart, 3-minute script focused on the select → scan → exit-check story. |
| Bonus: Seeker-specific | SGT-gated Seeker Pro, `.skr` display. |
| Bonus: dApp Store ready | Unique package id `app.scout.seeker`, release build, permission rationales. |

## X posts (build in public)

**Launch:**
> Most memecoin calls land on your phone. So we built the rug check into Android itself.
>
> Select any Solana CA in Telegram or X → tap "Scout" → a CoinGecko onchain safety score in about 2s. Then buy with guardrails via Mobile Wallet Adapter.
>
> Built for #LongTail with @coingecko_api × @solanamobile × @superteam 🧵

**Feature thread:**
> 1/ Exit check: before you buy, Scout quotes *selling* the tokens you'd receive on Jupiter. No route out, or a 25%+ round-trip loss (hidden tax)? Blocked.
>
> 2/ Risk-based limits: High risk caps you at 0.1 SOL. "Avoid" is blocked. Honeypots and freeze authority can't be overridden.
>
> 3/ Background alerts when liquidity is pulled, with a deep link to a fresh scan so you can exit.
>
> 4/ Seeker Genesis Token holders get Seeker Pro via Sign In With Solana. No tx, no fee.

## Pitch (for the submission form)

**One-liner:** Scout puts a CoinGecko-powered rug check in Android's share sheet and text-selection menu, then lets you buy with guardrails through Mobile Wallet Adapter.

**Description:** Memecoin calls arrive on your phone through X, Telegram and DexScreener links. Scout checks a token right there: select a contract address in any app and tap Scout, or share a link to it. In about two seconds you get a 0–100 safety score from 17 explainable checks over CoinGecko onchain data: authorities, honeypot flag, holder concentration with LPs excluded, liquidity depth, pool age, sell pressure by unique wallets, wash-trading turnover, whale sells, GT Score and more. If you still want in, Scout simulates your exit on Jupiter before you enter, caps position size by risk, and sends the swap to your wallet via MWA. Watched tokens trigger background push alerts when liquidity is pulled, and Bag Health scores everything you already hold. Seeker Genesis Token holders unlock Seeker Pro with Sign In With Solana.
