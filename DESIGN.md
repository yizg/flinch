# FLINCH

A lightweight, minimalist, real-time 2-player bluffing card game built for the browser—zero backend servers, hosted statically on GitHub Pages, and connected directly peer-to-peer via WebRTC.

---

## 1. Concept & Name

**Why *Flinch*?**  
Both players play cards face-down under a live ticking clock. The moment both cards hit the table, the timer snaps down to **1.5 seconds**, giving you one last heartbeat to hold your nerve—or flinch and swap your card before the flip.

- **Players:** 2 (join via shareable room link or short room code)
- **Visual Style:** Minimalist—clean typography, crisp card frames, subtle CSS animations, optional card icons/illustrations later
- **Session Length:** ~2–3 minutes per match (10 rounds)

---

## 2. Game Rules

### Setup
- **Prize Deck (10 cards, shuffled):** A mix of **Treasures** (`+2`, `+3`, `+4`, `+5`, `+6`, `+7`) and **Curses** (`-2`, `-3`, `-4`, plus one extra `+3` or `-2`—easily tunable).
- **Player Decks (12 cards each, identical composition, shuffled privately):**
  - **Number Cards:** `1` through `9` (one of each)
  - **Special Cards (3):**
    - **Assassin (`0*`):** Loses to `1–6`, but **beats `7`, `8`, or `9`** (claims Treasures / deflects Curses against high cards).
    - **Shield (`⛨`):** Sit the round out safely—you cannot win a Treasure or take a Curse (your opponent automatically takes the pot), **and you draw +1 extra card**.
    - **Veto (`⊘`):** Cancels the round outright. Both played cards are discarded and the **pot rolls over** to stack on the next round.
- **Starting Hand:** Each player draws a **private hand of 5 cards** from their own deck. After each round, both players draw **1 card** (if their deck isn't empty).

### Real-Time Round Flow
1. **Reveal:** The top Prize card flips face-up into the center pot (adding to any rolled-over cards from a previous tie/veto).
2. **Countdown (7 seconds):** Both players select a card from their private hand to place **face-down** on the table.
   - You see **live** when your opponent drops a card face-down—and if they swap it for another card.
3. **Flinch Window (1.5 seconds):** The instant **both** players have placed a card face-down, the clock snaps down to **1.5s (`LOCKING...`)**. Either player can still bluff-swap before the timer hits `0`.
   - If the 7s timer runs out and a player hasn't picked a card, a random card from their hand is auto-played.
4. **Flip & Resolve:** Both cards flip simultaneously and the pot is awarded (or rolled over).
5. **End of Match:** After Round 10 (any leftover rolled-over pot on Round 10 is discarded), the player with the **higher score** wins.

### Resolution Priority
Let `potValue` be the sum of all Prize cards currently in the center pot:

| Priority | Matchup | Outcome |
| :--- | :--- | :--- |
| 1 | **Either plays Veto (`⊘`)** | Round voided; pot **rolls over**. *(If the other played Shield, they still draw +1 card.)* |
| 2 | **Both play Shield (`⛨`)** | Both draw +1 card; pot **rolls over**. |
| 3 | **One plays Shield (`⛨`)** | Shield player draws +1 card; the other player takes the pot (good or bad). |
| 4 | **Both play Assassin (`0*`)** | Tie; pot **rolls over**. |
| 5 | **Assassin (`0*`) vs Number** | Assassin beats `7, 8, 9` and loses to `1–6`. Winner takes a positive pot; loser takes a negative pot. |
| 6 | **Number vs Number** | **Equal:** Tie, pot **rolls over**. **Positive pot (`> 0`):** Higher number takes it. **Negative pot (`< 0`):** Lower number takes it. *(If a rollover sums to `0`, pot clears with 0 points.)* |

---

## 3. Technical Architecture

### Tech Stack
| Layer | Choice | Why |
| :--- | :--- | :--- |
| **Language** | TypeScript | Strict types for game state, actions, and network payloads prevent sync bugs. |
| **Build Tool** | Vite | Instant local dev server, zero-config TS bundling, tiny static output for GitHub Pages. |
| **UI** | **Svelte 5** (HTML + scoped CSS) | Declarative rendering from `PlayerView`, built-in transitions (`fly`, `flip`) for card movement, tiny compiled bundle, and no `useEffect`/stale-closure friction with WebRTC & timers. |
| **Networking** | **Trystero** (WebRTC DataChannels) | True peer-to-peer low-latency messaging with zero backend server (uses public Nostr/MQTT/BitTorrent relays for initial handshake). |
| **Hosting** | **GitHub Pages** | 100% free static hosting with automatic HTTPS (required for WebRTC). |

### Multiplayer Model: Host-Authoritative P2P
To keep hands and deck order private without a central server, the player who clicks **Create Room** acts as the **Host** (mini-server in their browser tab):

1. **Separated State (`MasterState` vs `PlayerView`):**
   - `MasterState` lives **only** in the Host's memory (contains full decks, both private hands, exact face-down selections, and authoritative round timer).
   - `sanitize(masterState, role)` produces a `PlayerView` containing only what that player is allowed to see (`myHand`, `opponentHandCount`, `opponentHasPlaced`, `opponentSwapCount`, `pot`, `scores`, `remainingMs`).
   - **Both** the Host UI and Guest UI render exclusively from `PlayerView`.
2. **Action Loop:**
   - **Guest → Host:** sends intents only (`SELECT_CARD`, `READY`, `REMATCH`).
   - **Host:** validates and applies actions from both players sequentially in a single `applyAction()` function (eliminating race conditions), then updates its own UI and pushes the sanitized `PlayerView` to the Guest over WebRTC.
3. **Timer Sync (No Clock Skew):**
   - The Host owns the authoritative countdown (`phaseEndsAt`) and sends `remainingMs` on every state update.
   - Both clients animate smooth local countdown bars from `remainingMs` without relying on synced system clocks.
4. **Connection Resilience:**
   - Room state can be snapshotted to `sessionStorage` on the Host to warn against accidental tab closes.
   - Direct WebRTC works across most home/mobile networks using free public STUN servers; an optional free-tier TURN relay (e.g., Cloudflare or Metered) can be dropped into Trystero config later if strict corporate firewalls ever block direct connections.

---

## 4. GitHub Pages Deployment Notes

Because the app is 100% static client-side code, it deploys cleanly to GitHub Pages with three small config details:

1. **Vite `base` path:** Set `base: '/<repo-name>/'` in `vite.config.ts` so JS/CSS/image asset paths resolve under `https://<user>.github.io/<repo-name>/`.
2. **Invite URLs without 404s:** Use query params or hash URLs for room codes—e.g.:
   `https://<user>.github.io/<repo-name>/?room=K7M2`
   *(Avoid path-based routes like `/room/K7M2`, which trigger GitHub Pages 404s on direct page loads.)*
3. **Auto-Deploy:** Use a standard GitHub Actions workflow (`npm ci && npm run build` → `actions/deploy-pages`) to publish `dist/` automatically on every push to `main`.

---

## 5. Planned Project Structure

```text
browser_game_1/
├── DESIGN.md                  # This specification
├── index.html                 # App shell
├── vite.config.ts             # Vite + Svelte config with GitHub Pages base path
├── package.json
└── src/
    ├── game/                  # 100% framework-free TypeScript
    │   ├── types.ts           # Card, MasterState, PlayerView, Action types
    │   ├── cards.ts           # Deck definitions & card metadata (easy to expand)
    │   └── engine.ts          # Pure rules: createMatch, applyAction, resolveRound, sanitize
    ├── net/
    │   └── trystero.ts        # P2P wrapper (hostRoom, joinRoom, sendAction, broadcastView)
    ├── components/            # Minimalist Svelte UI components
    │   ├── Lobby.svelte       # Create/join room & shareable invite link
    │   ├── Table.svelte       # Center pot, countdown bar, face-down slots & flip reveal
    │   ├── Hand.svelte        # Player's private hand with built-in card transitions
    │   └── Card.svelte        # Reusable minimalist card face / back component
    ├── App.svelte             # Wires net <-> engine (if host) <-> PlayerView state
    ├── app.css                # Global typography & minimalist theme tokens
    └── main.ts                # Svelte entry point
```

---

## 6. Ideas for Adding Complexity Later

The architecture is intentionally modular so new mechanics drop into `src/game/cards.ts` and `src/game/engine.ts` without rewriting networking or Svelte components:

- **More Special Cards:** *Spy* (peeks at opponent's next drawn card), *Double Down* (doubles the pot), *Swap* (steals a random card from opponent's hand).
- **Custom Art & Themes:** Add an optional `image` field on each card definition to display minimalist icons or custom illustrations.
- **Deck Building / Drafting:** Let players draft their 12-card deck from a pool of 20 cards before the match starts.
- **Audio & Juice:** Add 4–5 tiny sound effects (card slide, swap tick, heartbeat during 1.5s lock, flip reveal) via Web Audio API or small `.mp3` files.
- **Best-of-3 / Rematch Streak:** Track session win streaks between you and your friend across rematches.
