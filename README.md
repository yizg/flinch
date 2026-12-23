# FLINCH

A minimalist, real-time 2-player bluffing card game built for the browser — zero backend servers, connected directly peer-to-peer via WebRTC, and deployed statically to GitHub Pages.

## How It Works

Both players place cards face-down under a live **7-second** clock. The instant both cards hit the table, the timer snaps down to **1.5 seconds (`LOCKING...`)**, giving you one last heartbeat to hold your nerve — or flinch and swap your card before the flip.

- **10 Rounds:** Prize deck of Treasures (`+2` to `+7`) and Curses (`-2` to `-4`).
- **12-Card Identical Decks:** Numbers `1`–`9` plus three special cards:
  - **Assassin (`0*`):** Beats `7`, `8`, `9`; loses to `1–6`.
  - **Shield (`⛨`):** Sit out safely (opponent takes the pot) and draw `+1` extra card.
  - **Veto (`⊘`):** Cancels the round and rolls the entire pot over to next round.
- **2P Peer-to-Peer + Solo Practice:** Share a `?room=CODE` invite link to play live over WebRTC (powered by Trystero), or test strategies immediately in **Practice Solo vs Bot** mode.

See [DESIGN.md](./DESIGN.md) for the full specification and host-authoritative P2P architecture.

## Development

```bash
npm install
npm run dev        # Start local dev server
npm test           # Run Vitest game engine tests
npm run check      # Run svelte-check + TypeScript checks
npm run build      # Build static bundle (base: /flinch/)
```

## Deployment (GitHub Pages)

This repository includes [`.github/workflows/deploy.yml`](./.github/workflows/deploy.yml) to automatically typecheck, test, build, and deploy `dist/` to GitHub Pages on every push to `main`.

To enable it once merged into `main`, open **Repository Settings → Pages** and set **Source** to **GitHub Actions**.
