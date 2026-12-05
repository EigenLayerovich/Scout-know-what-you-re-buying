# Scout: 3-minute demo script

Record on the phone (Android screen recorder or `scrcpy --record demo.mp4`), with a voice-over. Keep it **under 3:00**. Judges check: usefulness, CoinGecko data at work, end-to-end execution with a working wallet flow, Solana integration, and mobile UX.

**Before recording**
- Wallet app installed (Seed Vault Wallet, Phantom or Solflare) with about 0.1 SOL on mainnet. On an emulator, use Fake Wallet for the sign-in part.
- Scout installed from the release APK. Watchlist empty. Notifications allowed.
- Pick two tokens the day you record and scan both once to warm the proxy cache:
  - **A "bad" one:** a fresh pump.fun token from Trending, under 1 day old with thin liquidity. You want red flags on screen.
  - **A "fine" one:** e.g. BONK `DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263`.
- Have a Telegram chat (or X post) containing the bad token's contract address, plus a DexScreener link for the good token.

---

### 0:00–0:15 · Hook
*Screen: a Telegram group with a "🚀 next 100x, CA: …pump" message.*
> "Every memecoin call reaches you on your phone, and most of them are traps. Scout checks a token *where the call arrives*, before you buy."

### 0:15–0:45 · Phone-native scan (the moment to nail)
*Long-press the contract address in Telegram → the selection toolbar shows **Scout** → tap.*
> "No copy-paste. I select the address in Telegram and tap Scout."

*Scanning animation → report. The phone buzzes with an error haptic. Score ring in red or orange.*
> "Two seconds later: 31 out of 100, high risk. Scout pulled six CoinGecko onchain endpoints through our proxy: token security, holders, pools, trades and OHLCV."

### 0:45–1:20 · CoinGecko data at work
*Scroll slowly: red flags at the top, tap one to expand.*
> "Every check is explained. Launched four hours ago. The top ten wallets hold 62 percent, with liquidity pools excluded. Seventy percent of wallets in the last hour are sellers. Each row shows which CoinGecko endpoint it came from."

*Scrub the chart with a finger, switch to 1H, then show the buyers-vs-sellers bar and Latest trades.*
> "Live OHLCV chart, buyer and seller flow, the biggest recent sell compared with pool depth."

### 1:20–2:05 · Guarded buy with Mobile Wallet Adapter
*Tap **Buy**. Presets above 0.1 SOL show a lock icon.*
> "If I still want in, Scout limits my size by risk: 0.1 SOL maximum here."

*Point at the **Exit check** card.*
> "This is the key part. Before I buy, Scout asks Jupiter to quote *selling* the tokens I'd receive. If there's no route out, or the round trip loses 25 percent to a hidden tax, the buy is blocked."

*Switch to the good token: go back, open the DexScreener link → Share → Scout. Note the pool link resolves to the token.*
> "Shared from DexScreener, the pool link resolves to the token. 95, lower risk."

*Tap Buy → 0.05 SOL → **Buy with wallet** → the wallet app opens (MWA) → approve → back in Scout: confirmed ✅, Solscan link.*
> "The swap is signed in my own wallet through Mobile Wallet Adapter, and Scout waits for on-chain confirmation."

### 2:05–2:35 · Alerts and bag health
*Tap the 🔔 on the report → Watchlist tab → turn on Background alerts → long-press the token → Send test alert → the notification drops in → tap it → fresh report.*
> "Watched tokens are re-checked in the background about every 15 minutes. If liquidity is pulled, I get a push alert that opens a fresh scan, so I can exit."

*Wallet tab → Bag health list → a red token with an **Exit** button.*
> "Bag health scores everything already in my wallet, with one-tap exit."

### 2:35–2:55 · Seeker
*Wallet tab → **Verify with Sign In With Solana** → wallet sign-in sheet → Seeker Pro active.*
> "On Seeker, Sign In With Solana proves I own the wallet, and the Seeker Genesis Token unlocks Seeker Pro with unlimited alerts. No transaction, no fee."

### 2:55–3:00 · Close
*Home screen with the Scout logo and "Data by CoinGecko API".*
> "Scout. Know what you're buying. Built on CoinGecko onchain data and Solana Mobile."

---

**Tips**
- If a live number differs from the script, read what's on screen. Never fake data.
- Show the "Data by CoinGecko API" line at least once, clearly.
- Upload to YouTube as *Unlisted* or post on X, then check it plays in a private window.
