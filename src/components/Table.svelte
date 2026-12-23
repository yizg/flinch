<script lang="ts">
  import { scale } from 'svelte/transition'
  import { formatSigned } from '../game/cards'
  import { otherRole } from '../game/engine'
  import type { PlayerCard, PlayerView } from '../game/types'
  import Card from './Card.svelte'

  interface Props {
    view: PlayerView
    opponentLabel: string
    onReadyNext: () => void
  }

  let { view, opponentLabel, onReadyNext }: Props = $props()

  // Smooth local countdown animated via rAF from authoritative remainingMs (no clock skew)
  let displayRemainingMs = $state(0)
  let syncWallTime = $state(0)
  let syncBaseRemaining = $state(0)
  let swapPulse = $state(false)
  let lastSwapCount = $state(0)

  $effect(() => {
    syncBaseRemaining = view.remainingMs
    syncWallTime = performance.now()
    displayRemainingMs = view.remainingMs
  })

  $effect(() => {
    if (view.phase !== 'SELECTING' && view.phase !== 'LOCKING' && view.phase !== 'REVEAL') {
      displayRemainingMs = 0
      return
    }
    let rafId = 0
    const step = (now: number) => {
      const elapsed = now - syncWallTime
      displayRemainingMs = Math.max(0, syncBaseRemaining - elapsed)
      rafId = requestAnimationFrame(step)
    }
    rafId = requestAnimationFrame(step)
    return () => cancelAnimationFrame(rafId)
  })

  $effect(() => {
    if (view.opponentSwapCount > lastSwapCount) {
      swapPulse = true
      const timer = setTimeout(() => {
        swapPulse = false
      }, 420)
      lastSwapCount = view.opponentSwapCount
      return () => clearTimeout(timer)
    }
    lastSwapCount = view.opponentSwapCount
  })

  let timerFraction = $derived.by(() => {
    if (view.phaseDurationMs <= 0) return 0
    return Math.max(0, Math.min(1, displayRemainingMs / view.phaseDurationMs))
  })

  let formattedSeconds = $derived((displayRemainingMs / 1000).toFixed(1))

  let mySelectedCard = $derived<PlayerCard | null>(
    view.myHand.find((c) => c.id === view.mySelectedCardId) ?? null,
  )

  let isReveal = $derived(view.phase === 'REVEAL' && view.lastOutcome !== null)
  let oppRole = $derived(otherRole(view.role))

  let activePotCards = $derived(
    isReveal && view.lastOutcome ? view.lastOutcome.potCards : view.pot,
  )
  let activePotValue = $derived(
    isReveal && view.lastOutcome ? view.lastOutcome.potValue : view.potValue,
  )

  let myRevealCard = $derived(isReveal && view.lastOutcome ? view.lastOutcome.played[view.role] : null)
  let oppRevealCard = $derived(
    isReveal && view.lastOutcome ? view.lastOutcome.played[oppRole] : null,
  )

  let myRevealHighlight = $derived.by<'win' | 'loss' | null>(() => {
    if (!isReveal || !view.lastOutcome) return null
    const delta = view.lastOutcome.scoreDelta[view.role]
    if (delta > 0) return 'win'
    if (delta < 0) return 'loss'
    return null
  })

  let oppRevealHighlight = $derived.by<'win' | 'loss' | null>(() => {
    if (!isReveal || !view.lastOutcome) return null
    const delta = view.lastOutcome.scoreDelta[oppRole]
    if (delta > 0) return 'win'
    if (delta < 0) return 'loss'
    return null
  })

  let potToneClass = $derived(
    activePotValue > 0 ? 'pot-treasure' : activePotValue < 0 ? 'pot-curse' : 'pot-neutral',
  )
</script>

<section
  class={['table-stage', { 'is-locking': view.phase === 'LOCKING' }]}
  aria-label="Game table"
>
  <!-- Authoritative countdown strip -->
  <div class="clock-section">
    <div class="clock-header">
      <div class="phase-status">
        {#if view.phase === 'LOCKING'}
          <span class="phase-badge badge-locking">LOCKING · HOLD OR FLINCH</span>
        {:else if view.phase === 'SELECTING'}
          <span class="phase-badge">PLACE A CARD</span>
        {:else if view.phase === 'REVEAL'}
          <span class="phase-badge badge-reveal">REVEAL</span>
        {/if}
      </div>
      <div class={['clock-readout', 'mono', { 'is-urgent': view.phase === 'LOCKING' }]}>
        {formattedSeconds}s
      </div>
    </div>

    <div class="progress-track" aria-hidden="true">
      <div
        class={[
          'progress-fill',
          {
            'fill-locking': view.phase === 'LOCKING',
            'fill-reveal': view.phase === 'REVEAL',
          },
        ]}
        style="transform: scaleX({timerFraction})"
      ></div>
    </div>
  </div>

  <!-- Main 3-lane tabletop: Opponent Slot | Center Prize Pot | Your Slot -->
  <div class="arena">
    <!-- Opponent zone -->
    <div class="player-lane">
      <div class="lane-label">
        <span class="lane-name">{opponentLabel}</span>
        <span class="lane-meta mono">
          {view.opponentHandCount} in hand · {view.opponentDeckCount} deck
        </span>
      </div>

      <div class={['slot-wrapper', { 'swap-twitch': swapPulse }]}>
        {#if isReveal && oppRevealCard}
          <div class="flip-reveal" in:scale={{ start: 0.9, duration: 220 }}>
            <Card playerCard={oppRevealCard} size="md" highlight={oppRevealHighlight} />
          </div>
        {:else if view.opponentHasPlaced}
          <div in:scale={{ start: 0.92, duration: 160 }}>
            <Card faceDown={true} size="md" />
          </div>
        {:else}
          <div class="empty-slot">
            <span>Waiting…</span>
          </div>
        {/if}
      </div>

      <div class="lane-footnote">
        {#if isReveal && view.lastOutcome}
          {#if view.lastOutcome.scoreDelta[oppRole] !== 0}
            <span
              class={[
                'delta-chip',
                'mono',
                {
                  'delta-pos': view.lastOutcome.scoreDelta[oppRole] > 0,
                  'delta-neg': view.lastOutcome.scoreDelta[oppRole] < 0,
                },
              ]}
            >
              {formatSigned(view.lastOutcome.scoreDelta[oppRole])} pts
            </span>
          {:else if view.lastOutcome.extraDraws[oppRole] > 0}
            <span class="delta-chip delta-draw mono">Shield +1 card</span>
          {:else}
            <span class="delta-chip mono">0 pts</span>
          {/if}
        {:else if view.opponentSwapCount > 0}
          <span class={['flinch-tag', { 'is-active': swapPulse }]}>
            Flinched ×{view.opponentSwapCount}
          </span>
        {:else if view.opponentHasPlaced}
          <span class="ready-tag">Card placed</span>
        {:else}
          <span class="muted-tag">Choosing…</span>
        {/if}
      </div>
    </div>

    <!-- Center Prize Pot -->
    <div class="pot-lane">
      <div class="pot-header">
        <span class="pot-eyebrow">
          {activePotCards.length > 1 ? `ROLLED POT (${activePotCards.length} CARDS)` : 'ROUND PRIZE'}
        </span>
        <div class="pot-total mono {potToneClass}">
          {activePotValue === 0 ? '0' : formatSigned(activePotValue)}
        </div>
      </div>

      <div class="pot-stack" aria-label="Center prize cards">
        {#each activePotCards as prizeCard, idx (prizeCard.id)}
          <div
            class="pot-card-layer"
            style="--stack-offset: {(idx - (activePotCards.length - 1) / 2) * 26}px; --stack-rot: {(idx - (activePotCards.length - 1) / 2) * 5}deg; z-index: {idx + 1};"
            in:scale={{ start: 0.88, duration: 220 }}
          >
            <Card {prizeCard} size={activePotCards.length > 1 ? 'md' : 'lg'} />
          </div>
        {/each}
      </div>

      <div class="pot-rule-hint">
        {#if activePotValue > 0}
          Higher number wins · Assassin beats 7–9
        {:else if activePotValue < 0}
          Lower number takes Curse · Shield dodges
        {:else}
          Neutral pot — clears for 0 points
        {/if}
      </div>
    </div>

    <!-- Your slot -->
    <div class="player-lane">
      <div class="lane-label">
        <span class="lane-name">You</span>
        <span class="lane-meta mono">
          {#if view.mySwapCount > 0}
            Swapped ×{view.mySwapCount}
          {:else}
            {view.myHand.length} in hand
          {/if}
        </span>
      </div>

      <div class="slot-wrapper">
        {#if isReveal && myRevealCard}
          <div class="flip-reveal" in:scale={{ start: 0.9, duration: 220 }}>
            <Card playerCard={myRevealCard} size="md" highlight={myRevealHighlight} />
          </div>
        {:else if mySelectedCard}
          <div class="my-placed-preview" in:scale={{ start: 0.92, duration: 150 }}>
            <Card playerCard={mySelectedCard} size="md" />
            <span class="hidden-caption">Hidden from opponent</span>
          </div>
        {:else}
          <div class="empty-slot empty-slot-you">
            <span>Select below</span>
          </div>
        {/if}
      </div>

      <div class="lane-footnote">
        {#if isReveal && view.lastOutcome}
          {#if view.lastOutcome.scoreDelta[view.role] !== 0}
            <span
              class={[
                'delta-chip',
                'mono',
                {
                  'delta-pos': view.lastOutcome.scoreDelta[view.role] > 0,
                  'delta-neg': view.lastOutcome.scoreDelta[view.role] < 0,
                },
              ]}
            >
              {formatSigned(view.lastOutcome.scoreDelta[view.role])} pts
            </span>
          {:else if view.lastOutcome.extraDraws[view.role] > 0}
            <span class="delta-chip delta-draw mono">Shield +1 card</span>
          {:else}
            <span class="delta-chip mono">0 pts</span>
          {/if}
        {:else if mySelectedCard}
          <span class="ready-tag">Click another card to swap</span>
        {:else}
          <span class="muted-tag">Auto-plays at 0.0s</span>
        {/if}
      </div>
    </div>
  </div>

  <!-- Reveal outcome banner -->
  {#if isReveal && view.lastOutcome}
    <div class="outcome-banner" role="status" aria-live="polite" in:scale={{ start: 0.96, duration: 180 }}>
      <p class="outcome-text">{view.lastOutcome.summary}</p>
      <button
        type="button"
        class="btn btn-sm"
        disabled={view.myReady}
        onclick={onReadyNext}
      >
        {view.myReady
          ? view.round >= view.totalRounds
            ? 'Finishing…'
            : 'Waiting…'
          : view.round >= view.totalRounds
            ? 'See Results'
            : 'Next Round'}
      </button>
    </div>
  {/if}
</section>

<style>
  .table-stage {
    width: 100%;
    max-width: 820px;
    margin: 0 auto;
    padding: 0.95rem 1.25rem 1rem;
    border-radius: var(--radius-lg);
    background: var(--surface-paper);
    border: 1px solid var(--border-subtle);
    box-shadow: var(--shadow-panel);
    display: flex;
    flex-direction: column;
    gap: 0.9rem;
    transition:
      border-color 180ms ease,
      box-shadow 180ms ease,
      background-color 180ms ease;
  }

  .table-stage.is-locking {
    border-color: rgba(201, 42, 30, 0.45);
    background: linear-gradient(180deg, var(--flinch-bg) 0%, var(--surface-paper) 34%);
    box-shadow: 0 12px 32px -12px rgba(201, 42, 30, 0.18);
  }

  /* Clock strip */
  .clock-section {
    display: flex;
    flex-direction: column;
    gap: 0.4rem;
  }

  .clock-header {
    display: flex;
    align-items: center;
    justify-content: space-between;
  }

  .phase-badge {
    font-size: 0.72rem;
    font-weight: 700;
    letter-spacing: 0.1em;
    color: var(--ink-muted);
  }

  .badge-locking {
    color: var(--flinch-red);
    animation: flinchPulse 0.45s ease-in-out infinite alternate;
  }

  .badge-reveal {
    color: var(--ink-primary);
  }

  @keyframes flinchPulse {
    from {
      opacity: 1;
    }
    to {
      opacity: 0.55;
    }
  }

  .clock-readout {
    font-size: 0.92rem;
    font-weight: 700;
    color: var(--ink-primary);
  }

  .clock-readout.is-urgent {
    color: var(--flinch-red);
    font-size: 1rem;
  }

  .progress-track {
    width: 100%;
    height: 6px;
    border-radius: 999px;
    background: var(--surface-inset);
    overflow: hidden;
  }

  .progress-fill {
    width: 100%;
    height: 100%;
    background: var(--ink-primary);
    transform-origin: left center;
    will-change: transform;
  }

  .progress-fill.fill-locking {
    background: var(--flinch-red);
  }

  .progress-fill.fill-reveal {
    background: var(--ink-muted);
  }

  /* 3-column tabletop */
  .arena {
    display: grid;
    grid-template-columns: 1fr 1.25fr 1fr;
    align-items: center;
    gap: 0.85rem;
    min-height: 205px;
  }

  .player-lane {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 0.5rem;
  }

  .lane-label {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 0.1rem;
    text-align: center;
  }

  .lane-name {
    font-size: 0.88rem;
    font-weight: 600;
    color: var(--ink-primary);
  }

  .lane-meta {
    font-size: 0.72rem;
    color: var(--ink-muted);
  }

  .slot-wrapper {
    position: relative;
    min-height: 146px;
    display: flex;
    align-items: center;
    justify-content: center;
  }

  .swap-twitch {
    animation: twitch 0.36s cubic-bezier(0.36, 0.07, 0.19, 0.97);
  }

  @keyframes twitch {
    0% {
      transform: translateX(0) rotate(0deg);
    }
    25% {
      transform: translateX(-6px) rotate(-3deg);
    }
    55% {
      transform: translateX(5px) rotate(2.5deg);
    }
    100% {
      transform: translateX(0) rotate(0deg);
    }
  }

  .empty-slot {
    width: 96px;
    height: 138px;
    border-radius: 12px;
    border: 1.5px dashed var(--border-medium);
    background: rgba(24, 24, 27, 0.02);
    display: flex;
    align-items: center;
    justify-content: center;
    text-align: center;
    padding: 0.5rem;
    font-size: 0.75rem;
    font-weight: 500;
    color: var(--ink-muted);
  }

  .empty-slot-you {
    border-color: rgba(24, 24, 27, 0.3);
  }

  .my-placed-preview {
    position: relative;
    display: flex;
    flex-direction: column;
    align-items: center;
  }

  .hidden-caption {
    position: absolute;
    bottom: -9px;
    background: var(--surface-paper);
    border: 1px solid var(--border-medium);
    border-radius: 999px;
    padding: 1px 7px;
    font-size: 0.6rem;
    font-weight: 600;
    color: var(--ink-secondary);
    white-space: nowrap;
  }

  .lane-footnote {
    min-height: 1.4rem;
    display: flex;
    align-items: center;
    justify-content: center;
  }

  .ready-tag {
    font-size: 0.76rem;
    font-weight: 500;
    color: var(--ink-secondary);
  }

  .muted-tag {
    font-size: 0.75rem;
    color: var(--ink-muted);
  }

  .flinch-tag {
    font-size: 0.74rem;
    font-weight: 700;
    color: var(--flinch-red);
    background: var(--flinch-bg);
    border: 1px solid rgba(201, 42, 30, 0.28);
    padding: 2px 8px;
    border-radius: 999px;
  }

  .flinch-tag.is-active {
    transform: scale(1.06);
  }

  .delta-chip {
    font-size: 0.78rem;
    font-weight: 700;
    padding: 2px 9px;
    border-radius: 999px;
    background: var(--surface-warm);
    color: var(--ink-secondary);
  }

  .delta-pos {
    background: var(--treasure-bg);
    color: var(--treasure-ink);
  }

  .delta-neg {
    background: var(--curse-bg);
    color: var(--curse-ink);
  }

  .delta-draw {
    background: var(--shield-bg);
    color: var(--shield-ink);
  }

  /* Center pot */
  .pot-lane {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 0.65rem;
    padding: 0.5rem 0;
  }

  .pot-header {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 0.1rem;
  }

  .pot-eyebrow {
    font-size: 0.68rem;
    font-weight: 700;
    letter-spacing: 0.1em;
    color: var(--ink-muted);
  }

  .pot-total {
    font-size: 1.3rem;
    font-weight: 700;
  }

  .pot-treasure {
    color: var(--treasure-ink);
  }

  .pot-curse {
    color: var(--curse-ink);
  }

  .pot-neutral {
    color: var(--ink-secondary);
  }

  .pot-stack {
    position: relative;
    min-height: 164px;
    min-width: 150px;
    display: flex;
    align-items: center;
    justify-content: center;
  }

  .pot-card-layer {
    position: absolute;
    transform: translateX(var(--stack-offset, 0px)) rotate(var(--stack-rot, 0deg));
    transition: transform 240ms cubic-bezier(0.22, 1, 0.36, 1);
  }

  .pot-rule-hint {
    font-size: 0.74rem;
    color: var(--ink-muted);
    text-align: center;
  }

  /* Reveal outcome bar */
  .outcome-banner {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 1rem;
    padding: 0.85rem 1.05rem;
    border-radius: var(--radius-md);
    background: var(--surface-warm);
    border: 1px solid var(--border-subtle);
  }

  .outcome-text {
    margin: 0;
    font-size: 0.92rem;
    font-weight: 600;
    color: var(--ink-primary);
  }

  @media (max-width: 660px) {
    .table-stage {
      padding: 0.95rem 0.85rem 1rem;
    }

    .arena {
      grid-template-columns: 1fr 1fr;
      grid-template-rows: auto auto;
      gap: 0.75rem;
    }

    .pot-lane {
      grid-column: 1 / -1;
      order: -1;
      padding: 0;
    }

    .pot-stack {
      min-height: 142px;
    }

    .empty-slot {
      width: 78px;
      height: 114px;
    }

    .outcome-banner {
      flex-direction: column;
      align-items: stretch;
      text-align: center;
    }
  }
</style>
