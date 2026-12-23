<script lang="ts">
  import { onDestroy, onMount } from 'svelte'
  import { chooseBotCard, chooseBotSwapCard } from './game/bot'
  import { applyAction, createLobbyState, sanitize, startMatch, tick } from './game/engine'
  import { sound } from './game/sound'
  import type { GameAction, MasterState, PlayerRole, PlayerView } from './game/types'
  import {
    connectRoom,
    generateRoomCode,
    getRoomCodeFromUrl,
    normalizeRoomCode,
    updateUrlRoomParam,
    type PeerSession,
  } from './net/trystero'
  import Hand from './components/Hand.svelte'
  import Lobby from './components/Lobby.svelte'
  import MatchSummary from './components/MatchSummary.svelte'
  import Table from './components/Table.svelte'

  type AppMode = 'lobby' | 'p2p-host' | 'p2p-guest' | 'bot'

  const SNAPSHOT_KEY = 'flinch-host-snapshot-v1'

  let mode = $state<AppMode>('lobby')
  let initialRoomCode = $state<string | null>(null)
  let roomCode = $state<string | null>(null)
  let peerConnected = $state(false)
  let connectionStatus = $state('')
  let errorMessage = $state<string | null>(null)
  let muted = $state(false)
  let showQuickGuide = $state(false)

  // Both Host and Guest UI render exclusively from PlayerView
  let view = $state<PlayerView | null>(null)

  // Host-only authoritative state (never exposed to Guest directly)
  let masterState: MasterState | null = null
  let session: PeerSession | null = null
  let hostTimer: ReturnType<typeof setInterval> | null = null
  let botDecisionTimer: ReturnType<typeof setTimeout> | null = null
  let botFlinchTimer: ReturnType<typeof setTimeout> | null = null
  let botScheduledRound = 0
  let botFlinchScheduledRound = 0

  let prevPhase: PlayerView['phase'] | null = null
  let prevOppSwaps = 0
  let prevOppPlaced = false

  let opponentLabel = $derived(mode === 'bot' ? 'Bot' : 'Opponent')

  function clearBotTimers() {
    if (botDecisionTimer) {
      clearTimeout(botDecisionTimer)
      botDecisionTimer = null
    }
    if (botFlinchTimer) {
      clearTimeout(botFlinchTimer)
      botFlinchTimer = null
    }
  }

  function clearHostLoop() {
    if (hostTimer) {
      clearInterval(hostTimer)
      hostTimer = null
    }
  }

  function triggerTransitionAudio(nextView: PlayerView) {
    if (nextView.phase === 'LOCKING' && prevPhase !== 'LOCKING') {
      sound.playFlinchLock()
    } else if (nextView.phase === 'REVEAL' && prevPhase !== 'REVEAL') {
      sound.playFlip()
      const outcome = nextView.lastOutcome
      if (outcome) {
        const myDelta = outcome.scoreDelta[nextView.role]
        if (myDelta > 0) sound.playWinPot()
        else if (myDelta < 0) sound.playCurseHit()
        else if (outcome.rolledOver) sound.playRollover()
      }
    } else if (nextView.phase === 'SELECTING' || nextView.phase === 'LOCKING') {
      if (nextView.opponentSwapCount > prevOppSwaps) {
        sound.playSwapTick()
      } else if (nextView.opponentHasPlaced && !prevOppPlaced) {
        sound.playCardDrop()
      }
    }

    prevPhase = nextView.phase
    prevOppSwaps = nextView.opponentSwapCount
    prevOppPlaced = nextView.opponentHasPlaced
  }

  function persistHostSnapshot(state: MasterState | null) {
    try {
      if (!state || state.phase === 'WAITING' || state.phase === 'MATCH_OVER') {
        sessionStorage.removeItem(SNAPSHOT_KEY)
      } else {
        sessionStorage.setItem(SNAPSHOT_KEY, JSON.stringify({ roomCode, state }))
      }
    } catch {
      // Ignore storage quota / privacy mode errors
    }
  }

  function syncAuthoritativeState(next: MasterState, now: number = Date.now()) {
    masterState = next
    const hostView = sanitize(next, 'host', now)
    view = hostView
    triggerTransitionAudio(hostView)

    if (mode === 'p2p-host') {
      persistHostSnapshot(next)
      if (session && peerConnected) {
        session.sendView(sanitize(next, 'guest', now))
      }
    } else if (mode === 'bot') {
      scheduleBotMoves(next, now)
    }
  }

  function dispatchHostAction(role: PlayerRole, action: GameAction) {
    if (!masterState) return
    const now = Date.now()
    const next = applyAction(masterState, role, action, now)
    if (next !== masterState) {
      syncAuthoritativeState(next, now)
    }
  }

  function startHostLoop() {
    clearHostLoop()
    hostTimer = setInterval(() => {
      if (!masterState) return
      const now = Date.now()
      const { state, changed } = tick(masterState, now)
      if (changed) {
        syncAuthoritativeState(state, now)
      }
    }, 50)
  }

  function scheduleBotMoves(state: MasterState, now: number) {
    // Initial card drop during SELECTING
    if (state.phase === 'SELECTING' && botScheduledRound !== state.round) {
      botScheduledRound = state.round
      botFlinchScheduledRound = 0
      clearBotTimers()
      const delayMs = 900 + Math.floor(Math.random() * 2100)
      botDecisionTimer = setTimeout(() => {
        if (!masterState || mode !== 'bot') return
        if (masterState.phase !== 'SELECTING' && masterState.phase !== 'LOCKING') return
        if (masterState.players.guest.selectedCardId !== null) return
        const botView = sanitize(masterState, 'guest', Date.now())
        const choice = chooseBotCard(botView)
        if (choice) {
          dispatchHostAction('guest', { type: 'SELECT_CARD', cardId: choice.id })
        }
      }, delayMs)
    }

    // Occasional dramatic Flinch swap during LOCKING (~28% chance)
    if (state.phase === 'LOCKING' && botFlinchScheduledRound !== state.round) {
      botFlinchScheduledRound = state.round
      if (Math.random() < 0.28) {
        const remaining = state.phaseEndsAt ? Math.max(0, state.phaseEndsAt - now) : 1200
        if (remaining > 450) {
          const swapDelay = 280 + Math.floor(Math.random() * Math.min(620, remaining - 320))
          botFlinchTimer = setTimeout(() => {
            if (!masterState || mode !== 'bot' || masterState.phase !== 'LOCKING') return
            const botView = sanitize(masterState, 'guest', Date.now())
            const swap = chooseBotSwapCard(botView)
            if (swap) {
              dispatchHostAction('guest', { type: 'SELECT_CARD', cardId: swap.id })
            }
          }, swapDelay)
        }
      }
    }

    // Bot auto-agrees to rematch or next round when human clicks first
    if (state.phase === 'REVEAL' && state.players.host.ready && !state.players.guest.ready) {
      dispatchHostAction('guest', { type: 'READY' })
    }
    if (state.phase === 'MATCH_OVER' && state.rematchRequested.host && !state.rematchRequested.guest) {
      dispatchHostAction('guest', { type: 'REMATCH' })
    }
  }

  async function cleanupSession() {
    clearHostLoop()
    clearBotTimers()
    persistHostSnapshot(null)
    if (session) {
      const old = session
      session = null
      await old.leave()
    }
    masterState = null
    view = null
    peerConnected = false
    roomCode = null
    connectionStatus = ''
    prevPhase = null
    prevOppSwaps = 0
    prevOppPlaced = false
    botScheduledRound = 0
    botFlinchScheduledRound = 0
  }

  async function handleCreateRoom() {
    await cleanupSession()
    errorMessage = null
    const code = generateRoomCode(4)
    mode = 'p2p-host'
    roomCode = code
    connectionStatus = 'Waiting for opponent to join…'
    updateUrlRoomParam(code)

    const now = Date.now()
    masterState = createLobbyState(now)
    view = sanitize(masterState, 'host', now)

    session = connectRoom(code, 'host', {
      onPeerConnected(peerId) {
        peerConnected = true
        connectionStatus = 'Opponent connected!'
        const t = Date.now()
        if (!masterState || masterState.phase === 'WAITING') {
          const started = startMatch(t)
          syncAuthoritativeState(started, t)
          startHostLoop()
        } else {
          session?.sendView(sanitize(masterState, 'guest', t), peerId)
        }
      },
      onPeerDisconnected() {
        peerConnected = false
        if (masterState && masterState.phase !== 'MATCH_OVER') {
          errorMessage = 'Opponent disconnected. Waiting to see if they reconnect…'
        }
      },
      onAction(action) {
        dispatchHostAction('guest', action)
      },
      onError(msg) {
        errorMessage = msg
      },
    })
  }

  async function handleJoinRoom(rawCode: string) {
    const clean = normalizeRoomCode(rawCode)
    if (clean.length < 3) return
    await cleanupSession()
    errorMessage = null
    mode = 'p2p-guest'
    roomCode = clean
    connectionStatus = `Connecting to room ${clean}…`
    updateUrlRoomParam(clean)

    session = connectRoom(clean, 'guest', {
      onPeerConnected() {
        peerConnected = true
        connectionStatus = 'Connected — syncing match state…'
      },
      onPeerDisconnected() {
        peerConnected = false
        errorMessage = 'Host disconnected from the room.'
      },
      onView(incomingView) {
        errorMessage = null
        view = incomingView
        triggerTransitionAudio(incomingView)
      },
      onError(msg) {
        errorMessage = msg
      },
    })
  }

  async function handlePlayBot() {
    await cleanupSession()
    errorMessage = null
    mode = 'bot'
    updateUrlRoomParam(null)
    const now = Date.now()
    const started = startMatch(now)
    syncAuthoritativeState(started, now)
    startHostLoop()
  }

  async function handleReturnToLobby() {
    await cleanupSession()
    mode = 'lobby'
    errorMessage = null
    updateUrlRoomParam(null)
  }

  function sendPlayerIntent(action: GameAction) {
    if (action.type === 'SELECT_CARD') {
      if (view?.mySelectedCardId && view.mySelectedCardId !== action.cardId) {
        sound.playSwapTick()
      } else if (!view?.mySelectedCardId) {
        sound.playCardDrop()
      }
    }

    if (mode === 'p2p-host' || mode === 'bot') {
      dispatchHostAction('host', action)
    } else if (mode === 'p2p-guest') {
      session?.sendAction(action)
    }
  }

  function toggleMute() {
    muted = !muted
    sound.muted = muted
  }

  function handleBeforeUnload(event: BeforeUnloadEvent) {
    if (
      mode === 'p2p-host' &&
      view &&
      view.phase !== 'WAITING' &&
      view.phase !== 'MATCH_OVER'
    ) {
      event.preventDefault()
      event.returnValue = ''
    }
  }

  onMount(() => {
    const urlRoom = getRoomCodeFromUrl()
    if (urlRoom) {
      initialRoomCode = urlRoom
    }
  })

  onDestroy(() => {
    void cleanupSession()
  })

  let isLiveMatch = $derived(
    view !== null && view.phase !== 'WAITING' && (mode === 'bot' || mode === 'p2p-host' || mode === 'p2p-guest'),
  )
</script>

<svelte:window onbeforeunload={handleBeforeUnload} />

{#if isLiveMatch && view}
  <div class="game-shell">
    <header class="topbar">
      <div class="topbar-left">
        <span class="brand-mini">FLINCH</span>
        <span class="round-pill mono">
          Round {view.round} / {view.totalRounds}
        </span>
        {#if roomCode}
          <span class="room-chip mono">Room {roomCode}</span>
        {:else if mode === 'bot'}
          <span class="room-chip">Solo vs Bot</span>
        {/if}
      </div>

      <div class="scoreboard" aria-label="Scoreboard">
        <div class="score-entry">
          <span class="score-label">You</span>
          <strong class="score-value mono">{view.myScore}</strong>
        </div>
        <span class="score-sep">·</span>
        <div class="score-entry">
          <strong class="score-value mono">{view.opponentScore}</strong>
          <span class="score-label">{opponentLabel}</span>
        </div>
      </div>

      <div class="topbar-right">
        <button
          type="button"
          class="btn btn-ghost btn-sm"
          aria-pressed={muted}
          onclick={toggleMute}
          title={muted ? 'Unmute sound' : 'Mute sound'}
        >
          {muted ? 'Muted' : 'Sound'}
        </button>
        <button
          type="button"
          class="btn btn-ghost btn-sm"
          aria-expanded={showQuickGuide}
          onclick={() => (showQuickGuide = !showQuickGuide)}
        >
          Rules
        </button>
        <button type="button" class="btn btn-ghost btn-sm" onclick={handleReturnToLobby}>
          Leave
        </button>
      </div>
    </header>

    {#if errorMessage}
      <div class="inline-banner" role="alert">{errorMessage}</div>
    {/if}

    {#if showQuickGuide}
      <aside class="quick-guide" aria-label="Quick rules reference">
        <div><strong>Treasures (+):</strong> Higher number wins.</div>
        <div><strong>Curses (−):</strong> Lower number takes penalty.</div>
        <div><strong>Assassin (0*):</strong> Beats 7, 8, 9 · Loses to 1–6.</div>
        <div><strong>Shield (⛨):</strong> Safe + draw 1 extra; opponent takes pot.</div>
        <div><strong>Veto (⊘):</strong> Cancels round; pot rolls over.</div>
      </aside>
    {/if}

    <main class="play-main">
      {#if view.phase === 'MATCH_OVER'}
        <MatchSummary
          {view}
          {opponentLabel}
          onRematch={() => sendPlayerIntent({ type: 'REMATCH' })}
          onBackToLobby={handleReturnToLobby}
        />
      {:else}
        <Table
          {view}
          {opponentLabel}
          onReadyNext={() => sendPlayerIntent({ type: 'READY' })}
        />
        <Hand
          cards={view.myHand}
          selectedCardId={view.mySelectedCardId}
          phase={view.phase}
          deckCount={view.myDeckCount}
          onSelect={(cardId) => sendPlayerIntent({ type: 'SELECT_CARD', cardId })}
        />
      {/if}
    </main>
  </div>
{:else}
  <Lobby
    {initialRoomCode}
    waitingRoomCode={mode === 'p2p-host' || mode === 'p2p-guest' ? roomCode : null}
    {connectionStatus}
    {errorMessage}
    onCreateRoom={handleCreateRoom}
    onJoinRoom={handleJoinRoom}
    onCancelWaiting={handleReturnToLobby}
    onPlayBot={handlePlayBot}
  />
{/if}

<style>
  .game-shell {
    min-height: 100dvh;
    display: flex;
    flex-direction: column;
  }

  .topbar {
    width: 100%;
    max-width: 920px;
    margin: 0 auto;
    padding: 0.85rem 1.25rem;
    display: grid;
    grid-template-columns: 1fr auto 1fr;
    align-items: center;
    gap: 0.75rem;
  }

  .topbar-left {
    display: flex;
    align-items: center;
    gap: 0.6rem;
    flex-wrap: wrap;
  }

  .brand-mini {
    font-family: var(--font-display);
    font-size: 1.45rem;
    letter-spacing: 0.04em;
    line-height: 1;
  }

  .round-pill {
    font-size: 0.76rem;
    font-weight: 700;
    padding: 0.2rem 0.6rem;
    border-radius: 999px;
    background: var(--surface-paper);
    border: 1px solid var(--border-subtle);
  }

  .room-chip {
    font-size: 0.72rem;
    font-weight: 600;
    color: var(--ink-muted);
  }

  .scoreboard {
    display: inline-flex;
    align-items: center;
    gap: 0.75rem;
    padding: 0.35rem 1rem;
    border-radius: 999px;
    background: var(--surface-paper);
    border: 1px solid var(--border-subtle);
    box-shadow: 0 2px 8px -4px rgba(24, 24, 27, 0.08);
  }

  .score-entry {
    display: inline-flex;
    align-items: baseline;
    gap: 0.4rem;
  }

  .score-label {
    font-size: 0.76rem;
    color: var(--ink-muted);
    font-weight: 600;
  }

  .score-value {
    font-size: 1.15rem;
    font-weight: 700;
    color: var(--ink-primary);
  }

  .score-sep {
    color: var(--ink-muted);
  }

  .topbar-right {
    display: flex;
    align-items: center;
    justify-content: flex-end;
    gap: 0.15rem;
  }

  .inline-banner {
    width: calc(100% - 2.5rem);
    max-width: 820px;
    margin: 0 auto 0.6rem;
    padding: 0.65rem 1rem;
    border-radius: var(--radius-sm);
    background: var(--curse-bg);
    border: 1px solid var(--curse-border);
    color: var(--curse-ink);
    font-size: 0.85rem;
    font-weight: 500;
    text-align: center;
  }

  .quick-guide {
    width: calc(100% - 2.5rem);
    max-width: 820px;
    margin: 0 auto 0.75rem;
    padding: 0.75rem 1rem;
    border-radius: var(--radius-md);
    background: var(--surface-warm);
    border: 1px solid var(--border-subtle);
    display: flex;
    flex-wrap: wrap;
    gap: 0.45rem 1.25rem;
    font-size: 0.78rem;
    color: var(--ink-secondary);
  }

  .quick-guide strong {
    color: var(--ink-primary);
  }

  .play-main {
    flex: 1;
    display: flex;
    flex-direction: column;
    justify-content: center;
    gap: 0.5rem;
    padding: 0.25rem 1rem 1rem;
  }

  @media (max-width: 720px) {
    .topbar {
      grid-template-columns: 1fr auto;
      grid-template-rows: auto auto;
      padding: 0.75rem 1rem;
    }

    .scoreboard {
      grid-column: 1 / -1;
      justify-self: center;
    }
  }
</style>
