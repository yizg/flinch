<script lang="ts">
  import { buildInviteUrl, normalizeRoomCode } from '../net/trystero'
  import Card from './Card.svelte'
  import { createPlayerDeck } from '../game/cards'

  interface Props {
    initialRoomCode?: string | null
    waitingRoomCode?: string | null
    connectionStatus?: string
    errorMessage?: string | null
    onCreateRoom: () => void
    onJoinRoom: (code: string) => void
    onCancelWaiting: () => void
    onPlayBot: () => void
  }

  let {
    initialRoomCode = null,
    waitingRoomCode = null,
    connectionStatus = '',
    errorMessage = null,
    onCreateRoom,
    onJoinRoom,
    onCancelWaiting,
    onPlayBot,
  }: Props = $props()

  let joinCode = $state('')
  let copied = $state(false)
  let showRules = $state(false)

  $effect(() => {
    if (initialRoomCode && !joinCode) {
      joinCode = initialRoomCode
    }
  })

  const specialShowcase = createPlayerDeck().filter((c) => c.kind !== 'number')

  let inviteUrl = $derived(waitingRoomCode ? buildInviteUrl(waitingRoomCode) : '')

  function handleJoinSubmit(event: SubmitEvent) {
    event.preventDefault()
    const clean = normalizeRoomCode(joinCode)
    if (clean.length >= 3) {
      onJoinRoom(clean)
    }
  }

  async function copyInviteLink() {
    if (!inviteUrl) return
    try {
      await navigator.clipboard.writeText(inviteUrl)
      copied = true
      setTimeout(() => {
        copied = false
      }, 2000)
    } catch {
      copied = false
    }
  }
</script>

<main class="lobby">
  <header class="hero">
    <h1 class="wordmark">FLINCH</h1>
    <p class="tagline">
      Play face-down under a live clock. When both cards hit the table, the timer snaps to
      <strong class="mono">1.5s</strong> — hold your nerve, or flinch and swap.
    </p>
  </header>

  {#if errorMessage}
    <div class="alert" role="alert">
      <span>{errorMessage}</span>
    </div>
  {/if}

  {#if waitingRoomCode}
    <section class="panel waiting-panel" aria-live="polite">
      <div class="waiting-eyebrow">
        <span class="status-dot"></span>
        <span>{connectionStatus || 'Waiting for opponent to join…'}</span>
      </div>

      <div class="room-code-block">
        <span class="field-label">Room Code</span>
        <div class="room-code mono" id="active-room-code">{waitingRoomCode}</div>
      </div>

      <div class="invite-row">
        <input
          type="text"
          readonly
          value={inviteUrl}
          class="invite-input mono"
          aria-label="Shareable invite URL"
          onclick={(e) => (e.currentTarget as HTMLInputElement).select()}
        />
        <button type="button" id="copy-invite-btn" class="btn btn-primary" onclick={copyInviteLink}>
          {copied ? 'Copied' : 'Copy Link'}
        </button>
      </div>

      <p class="waiting-hint">
        Send this link to a friend — the match begins automatically the moment they connect over WebRTC.
      </p>

      <div class="waiting-footer">
        <button type="button" class="btn btn-ghost" onclick={onCancelWaiting}>
          Cancel &amp; return
        </button>
      </div>
    </section>
  {:else}
    <section class="actions-grid" aria-label="Start a match">
      <div class="panel action-card">
        <div class="panel-header">
          <h2>Host a Match</h2>
          <p>Create a private 2-player peer-to-peer room and share the link.</p>
        </div>
        <button
          type="button"
          id="create-room-btn"
          class="btn btn-primary full-width"
          onclick={onCreateRoom}
        >
          Create Room
        </button>
      </div>

      <form class="panel action-card" onsubmit={handleJoinSubmit}>
        <div class="panel-header">
          <h2>Join a Match</h2>
          <p>Enter your friend’s 4-letter code to connect directly.</p>
        </div>
        <div class="join-controls">
          <label for="room-code-input" class="sr-only">Room code</label>
          <input
            id="room-code-input"
            type="text"
            class="code-input mono"
            placeholder="K7M2"
            maxlength="8"
            autocomplete="off"
            spellcheck="false"
            value={joinCode}
            oninput={(e) => {
              joinCode = normalizeRoomCode((e.currentTarget as HTMLInputElement).value)
            }}
          />
          <button
            type="submit"
            id="join-room-btn"
            class="btn"
            disabled={normalizeRoomCode(joinCode).length < 3}
          >
            Join
          </button>
        </div>
      </form>
    </section>

    <div class="solo-row">
      <button type="button" id="play-bot-btn" class="btn solo-btn" onclick={onPlayBot}>
        Practice Solo vs Bot
      </button>
      <button
        type="button"
        id="toggle-rules-btn"
        class="btn btn-ghost"
        aria-expanded={showRules}
        onclick={() => (showRules = !showRules)}
      >
        {showRules ? 'Hide Rules' : 'How to Play'}
      </button>
    </div>

    {#if showRules}
      <section class="panel rules-panel" aria-label="Game rules">
        <div class="rules-columns">
          <div>
            <h3>Round Flow</h3>
            <ol class="rules-list">
              <li>A <strong>Treasure (+)</strong> or <strong>Curse (−)</strong> flips into the center pot (10 rounds total).</li>
              <li>You have <span class="mono">7s</span> to place a card face-down from your private hand of 5.</li>
              <li>Once both players place, the timer snaps to <strong class="mono">1.5s</strong> — you can still bluff-swap before lock!</li>
              <li>On Treasures, <strong>higher number wins</strong>. On Curses, <strong>lower number takes the penalty</strong>. Ties roll the pot over.</li>
            </ol>
          </div>
          <div>
            <h3>Three Special Cards</h3>
            <div class="special-strip">
              {#each specialShowcase as card}
                <div class="special-item">
                  <Card playerCard={card} size="sm" />
                  <div class="special-copy">
                    <strong>{card.title} ({card.symbol})</strong>
                    <span>{card.summary}</span>
                  </div>
                </div>
              {/each}
            </div>
          </div>
        </div>
      </section>
    {/if}
  {/if}
</main>

<style>
  .lobby {
    width: 100%;
    max-width: 780px;
    margin: 0 auto;
    padding: clamp(2.5rem, 7vh, 5rem) 1.25rem 3rem;
    display: flex;
    flex-direction: column;
    gap: 1.75rem;
  }

  .hero {
    text-align: center;
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 0.75rem;
  }

  .wordmark {
    margin: 0;
    font-family: var(--font-display);
    font-size: clamp(3.6rem, 9vw, 5.4rem);
    font-weight: 400;
    line-height: 0.92;
    letter-spacing: 0.04em;
    color: var(--ink-primary);
  }

  .tagline {
    margin: 0;
    max-width: 48ch;
    font-size: 1rem;
    line-height: 1.55;
    color: var(--ink-secondary);
  }

  .alert {
    padding: 0.8rem 1rem;
    border-radius: var(--radius-sm);
    background: var(--curse-bg);
    border: 1px solid var(--curse-border);
    color: var(--curse-ink);
    font-size: 0.9rem;
    font-weight: 500;
    text-align: center;
  }

  .panel {
    background: var(--surface-paper);
    border: 1px solid var(--border-subtle);
    border-radius: var(--radius-md);
    padding: 1.5rem;
    box-shadow: var(--shadow-panel);
  }

  .actions-grid {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 1rem;
  }

  .action-card {
    display: flex;
    flex-direction: column;
    justify-content: space-between;
    gap: 1.25rem;
  }

  .panel-header h2 {
    margin: 0 0 0.35rem;
    font-size: 1.05rem;
    font-weight: 600;
    letter-spacing: -0.015em;
  }

  .panel-header p {
    margin: 0;
    font-size: 0.88rem;
    line-height: 1.45;
    color: var(--ink-secondary);
  }

  .full-width {
    width: 100%;
  }

  .join-controls {
    display: flex;
    gap: 0.55rem;
  }

  .code-input {
    flex: 1;
    min-width: 0;
    border-radius: var(--radius-sm);
    border: 1px solid var(--border-medium);
    background: var(--bg-canvas);
    padding: 0.65rem 0.85rem;
    font-size: 1rem;
    font-weight: 600;
    letter-spacing: 0.16em;
    text-transform: uppercase;
    text-align: center;
  }

  .code-input:focus {
    outline: 2px solid var(--ink-primary);
    outline-offset: 1px;
    border-color: var(--ink-primary);
  }

  .solo-row {
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 0.75rem;
    flex-wrap: wrap;
  }

  .solo-btn {
    background: var(--surface-warm);
    border-color: var(--border-medium);
  }

  /* Waiting state */
  .waiting-panel {
    max-width: 520px;
    width: 100%;
    margin: 0 auto;
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 1.25rem;
    text-align: center;
  }

  .waiting-eyebrow {
    display: inline-flex;
    align-items: center;
    gap: 0.55rem;
    font-size: 0.86rem;
    font-weight: 500;
    color: var(--ink-secondary);
  }

  .status-dot {
    width: 8px;
    height: 8px;
    border-radius: 50%;
    background: var(--treasure-ink);
    animation: pulse 1.6s ease-in-out infinite;
  }

  @keyframes pulse {
    0%,
    100% {
      opacity: 1;
      transform: scale(1);
    }
    50% {
      opacity: 0.35;
      transform: scale(0.82);
    }
  }

  .room-code-block {
    display: flex;
    flex-direction: column;
    gap: 0.25rem;
  }

  .field-label {
    font-size: 0.72rem;
    font-weight: 600;
    letter-spacing: 0.1em;
    text-transform: uppercase;
    color: var(--ink-muted);
  }

  .room-code {
    font-size: 2.6rem;
    font-weight: 700;
    letter-spacing: 0.22em;
    padding-left: 0.22em;
    color: var(--ink-primary);
  }

  .invite-row {
    display: flex;
    width: 100%;
    gap: 0.5rem;
  }

  .invite-input {
    flex: 1;
    min-width: 0;
    border-radius: var(--radius-sm);
    border: 1px solid var(--border-medium);
    background: var(--bg-canvas);
    padding: 0.6rem 0.75rem;
    font-size: 0.78rem;
    color: var(--ink-secondary);
  }

  .waiting-hint {
    margin: 0;
    font-size: 0.84rem;
    color: var(--ink-muted);
    max-width: 40ch;
    line-height: 1.45;
  }

  .waiting-footer {
    padding-top: 0.25rem;
  }

  /* Rules panel */
  .rules-panel h3 {
    margin: 0 0 0.75rem;
    font-size: 0.82rem;
    font-weight: 700;
    letter-spacing: 0.08em;
    text-transform: uppercase;
    color: var(--ink-muted);
  }

  .rules-columns {
    display: grid;
    grid-template-columns: 1fr 1.15fr;
    gap: 1.5rem;
  }

  .rules-list {
    margin: 0;
    padding-left: 1.15rem;
    display: flex;
    flex-direction: column;
    gap: 0.55rem;
    font-size: 0.88rem;
    line-height: 1.48;
    color: var(--ink-secondary);
  }

  .special-strip {
    display: flex;
    flex-direction: column;
    gap: 0.75rem;
  }

  .special-item {
    display: flex;
    align-items: center;
    gap: 0.85rem;
  }

  .special-copy {
    display: flex;
    flex-direction: column;
    gap: 0.2rem;
    font-size: 0.84rem;
    line-height: 1.4;
    color: var(--ink-secondary);
  }

  .special-copy strong {
    color: var(--ink-primary);
    font-size: 0.88rem;
  }

  @media (max-width: 680px) {
    .actions-grid,
    .rules-columns {
      grid-template-columns: 1fr;
    }

    .invite-row {
      flex-direction: column;
    }
  }
</style>
