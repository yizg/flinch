<script lang="ts">
  import { fly } from 'svelte/transition'
  import type { PlayerCard, RoundPhase } from '../game/types'
  import Card from './Card.svelte'

  interface Props {
    cards: PlayerCard[]
    selectedCardId: string | null
    phase: RoundPhase
    deckCount: number
    onSelect: (cardId: string) => void
  }

  let { cards, selectedCardId, phase, deckCount, onSelect }: Props = $props()

  let hoveredCard = $state<PlayerCard | null>(null)

  let canSelect = $derived(phase === 'SELECTING' || phase === 'LOCKING')

  let activeHintCard = $derived.by(() => {
    if (hoveredCard) return hoveredCard
    if (selectedCardId) return cards.find((c) => c.id === selectedCardId) ?? null
    return null
  })

  function handleKeydown(event: KeyboardEvent) {
    if (!canSelect) return
    if (event.target instanceof HTMLInputElement || event.target instanceof HTMLTextAreaElement) {
      return
    }
    const idx = Number(event.key) - 1
    if (Number.isInteger(idx) && idx >= 0 && idx < cards.length) {
      onSelect(cards[idx].id)
    }
  }
</script>

<svelte:window onkeydown={handleKeydown} />

<section class="hand-tray" aria-label="Your private hand">
  <div class="hand-meta">
    <div class="hint-line">
      {#if activeHintCard}
        <strong class="hint-title">{activeHintCard.title} ({activeHintCard.symbol})</strong>
        <span class="hint-desc">{activeHintCard.summary}</span>
      {:else if phase === 'LOCKING'}
        <span class="hint-flinch">Both cards are down — click another card now to flinch &amp; swap!</span>
      {:else if phase === 'SELECTING'}
        <span>Pick a card to place face-down (or press keys <span class="mono">1–{cards.length}</span>).</span>
      {:else}
        <span>Your hand ({cards.length} cards · {deckCount} left in deck)</span>
      {/if}
    </div>
    <span class="deck-pill mono" title="Cards remaining in your personal draw deck">
      Deck {deckCount}
    </span>
  </div>

  <div class="hand-cards" role="group" aria-label="Playable cards">
    {#each cards as card, i (card.id)}
      <div class="card-slot" in:fly={{ y: 22, duration: 220 }} out:fly={{ y: -26, duration: 180 }}>
        <Card
          playerCard={card}
          size="md"
          interactive={true}
          selected={selectedCardId === card.id}
          disabled={!canSelect}
          shortcut={canSelect && i < 9 ? String(i + 1) : ''}
          onclick={() => onSelect(card.id)}
          onmouseenter={() => (hoveredCard = card)}
          onmouseleave={() => {
            if (hoveredCard?.id === card.id) hoveredCard = null
          }}
        />
      </div>
    {/each}
  </div>
</section>

<style>
  .hand-tray {
    width: 100%;
    max-width: 780px;
    margin: 0 auto;
    padding: 0.75rem 1rem 1.35rem;
    display: flex;
    flex-direction: column;
    gap: 0.9rem;
  }

  .hand-meta {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 0.75rem;
    min-height: 1.5rem;
    padding: 0 0.25rem;
  }

  .hint-line {
    font-size: 0.84rem;
    color: var(--ink-secondary);
    display: flex;
    flex-wrap: wrap;
    align-items: baseline;
    gap: 0.45rem;
  }

  .hint-title {
    color: var(--ink-primary);
    font-weight: 600;
  }

  .hint-desc {
    color: var(--ink-secondary);
  }

  .hint-flinch {
    color: var(--flinch-red);
    font-weight: 600;
  }

  .deck-pill {
    font-size: 0.74rem;
    font-weight: 600;
    color: var(--ink-muted);
    background: var(--surface-warm);
    border: 1px solid var(--border-subtle);
    padding: 0.2rem 0.55rem;
    border-radius: 999px;
    white-space: nowrap;
  }

  .hand-cards {
    display: flex;
    align-items: flex-end;
    justify-content: center;
    gap: 0.65rem;
    flex-wrap: wrap;
    padding-top: 0.65rem;
    padding-bottom: 0.45rem;
  }

  .card-slot {
    display: flex;
  }

  @media (max-width: 600px) {
    .hand-cards {
      gap: 0.45rem;
    }

    .hand-meta {
      flex-direction: column;
      align-items: flex-start;
      gap: 0.35rem;
    }
  }
</style>
