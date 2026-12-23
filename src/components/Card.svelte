<script lang="ts">
  import { formatSigned } from '../game/cards'
  import type { PlayerCard, PrizeCard } from '../game/types'

  interface Props {
    playerCard?: PlayerCard | null
    prizeCard?: PrizeCard | null
    faceDown?: boolean
    selected?: boolean
    interactive?: boolean
    disabled?: boolean
    size?: 'sm' | 'md' | 'lg'
    shortcut?: string
    highlight?: 'win' | 'loss' | 'neutral' | null
    onclick?: () => void
    onmouseenter?: () => void
    onmouseleave?: () => void
  }

  let {
    playerCard = null,
    prizeCard = null,
    faceDown = false,
    selected = false,
    interactive = false,
    disabled = false,
    size = 'md',
    shortcut = '',
    highlight = null,
    onclick,
    onmouseenter,
    onmouseleave,
  }: Props = $props()

  let variantClass = $derived.by(() => {
    if (faceDown) return 'card-back'
    if (prizeCard) {
      return prizeCard.kind === 'treasure' ? 'card-treasure' : 'card-curse'
    }
    if (!playerCard) return 'card-empty'
    if (playerCard.kind === 'assassin') return 'card-assassin'
    if (playerCard.kind === 'shield') return 'card-shield'
    if (playerCard.kind === 'veto') return 'card-veto'
    return 'card-number'
  })

  let cornerLabel = $derived.by(() => {
    if (prizeCard) return formatSigned(prizeCard.value)
    if (playerCard) return playerCard.symbol
    return ''
  })

  let subLabel = $derived.by(() => {
    if (prizeCard) return prizeCard.kind === 'treasure' ? 'TREASURE' : 'CURSE'
    if (!playerCard) return ''
    if (playerCard.kind === 'assassin') return 'BEATS 7–9'
    if (playerCard.kind === 'shield') return 'SAFE +1'
    if (playerCard.kind === 'veto') return 'ROLLOVER'
    return ''
  })

  let ariaLabel = $derived.by(() => {
    if (faceDown) return 'Face-down card'
    if (prizeCard) return `${prizeCard.kind === 'treasure' ? 'Treasure' : 'Curse'} ${formatSigned(prizeCard.value)}`
    if (playerCard) return `${playerCard.title}: ${playerCard.summary}`
    return 'Empty card slot'
  })
</script>

{#if interactive}
  <button
    type="button"
    class={[
      'card',
      `size-${size}`,
      variantClass,
      'is-interactive',
      {
        'is-selected': selected,
        'highlight-win': highlight === 'win',
        'highlight-loss': highlight === 'loss',
      },
    ]}
    {disabled}
    aria-label={ariaLabel}
    aria-pressed={selected}
    {onclick}
    {onmouseenter}
    {onmouseleave}
  >
    {#if faceDown}
      <div class="back-frame">
        <span class="back-monogram">F</span>
      </div>
    {:else}
      <span class="corner top-left mono">{cornerLabel}</span>
      {#if shortcut}
        <span class="shortcut mono">{shortcut}</span>
      {/if}
      <div class="center-mark">
        <span class={['glyph', { 'is-serif': Boolean(prizeCard) }]}>
          {cornerLabel}
        </span>
        {#if subLabel}
          <span class="sublabel">{subLabel}</span>
        {/if}
      </div>
      <span class="corner bottom-right mono">{cornerLabel}</span>
      {#if selected}
        <span class="placed-pill">PLACED</span>
      {/if}
    {/if}
  </button>
{:else}
  <div
    class={[
      'card',
      `size-${size}`,
      variantClass,
      {
        'is-selected': selected,
        'highlight-win': highlight === 'win',
        'highlight-loss': highlight === 'loss',
      },
    ]}
    aria-label={ariaLabel}
  >
    {#if faceDown}
      <div class="back-frame">
        <span class="back-monogram">F</span>
      </div>
    {:else}
      <span class="corner top-left mono">{cornerLabel}</span>
      <div class="center-mark">
        <span class={['glyph', { 'is-serif': Boolean(prizeCard) }]}>
          {cornerLabel}
        </span>
        {#if subLabel}
          <span class="sublabel">{subLabel}</span>
        {/if}
      </div>
      <span class="corner bottom-right mono">{cornerLabel}</span>
    {/if}
  </div>
{/if}

<style>
  .card {
    position: relative;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    border-radius: 12px;
    border: 1.5px solid var(--border-medium);
    background: var(--surface-paper);
    color: var(--ink-primary);
    box-shadow: var(--shadow-card);
    user-select: none;
    padding: 0;
    flex-shrink: 0;
    transition:
      transform 180ms cubic-bezier(0.22, 1, 0.36, 1),
      box-shadow 180ms ease,
      border-color 160ms ease,
      background-color 160ms ease;
  }

  .size-sm {
    width: 68px;
    height: 98px;
    border-radius: 9px;
  }

  .size-md {
    width: 96px;
    height: 138px;
  }

  .size-lg {
    width: 112px;
    height: 160px;
    border-radius: 14px;
  }

  /* Variants */
  .card-number {
    background: var(--surface-paper);
    border-color: rgba(24, 24, 27, 0.22);
  }

  .card-assassin {
    background: #1a1a1f;
    color: #faf7f0;
    border-color: #18181b;
  }

  .card-assassin .sublabel {
    color: rgba(250, 247, 240, 0.65);
  }

  .card-shield {
    background: var(--shield-bg);
    color: var(--shield-ink);
    border-color: var(--shield-border);
  }

  .card-veto {
    background: var(--veto-bg);
    color: var(--veto-ink);
    border-color: var(--veto-border);
  }

  .card-treasure {
    background: var(--treasure-bg);
    color: var(--treasure-ink);
    border-color: var(--treasure-border);
  }

  .card-curse {
    background: var(--curse-bg);
    color: var(--curse-ink);
    border-color: var(--curse-border);
  }

  .card-back {
    background: #1a1a1f;
    color: #faf7f0;
    border-color: #18181b;
    padding: 7px;
  }

  .back-frame {
    width: 100%;
    height: 100%;
    border-radius: 7px;
    border: 1px solid rgba(250, 247, 240, 0.22);
    display: flex;
    align-items: center;
    justify-content: center;
    background-image: repeating-linear-gradient(
      45deg,
      rgba(250, 247, 240, 0.045) 0px,
      rgba(250, 247, 240, 0.045) 1px,
      transparent 1px,
      transparent 8px
    );
  }

  .back-monogram {
    font-family: var(--font-display);
    font-style: italic;
    font-size: 2rem;
    line-height: 1;
    color: rgba(250, 247, 240, 0.85);
  }

  .size-sm .back-monogram {
    font-size: 1.45rem;
  }

  /* Interactive hand states */
  .is-interactive:hover:not(:disabled) {
    transform: translateY(-10px);
    box-shadow: var(--shadow-card-hover);
    border-color: var(--ink-primary);
  }

  .is-interactive:focus-visible {
    outline: 2px solid var(--ink-primary);
    outline-offset: 3px;
  }

  .is-selected {
    transform: translateY(-14px);
    border-color: var(--ink-primary);
    border-width: 2px;
    box-shadow: 0 12px 26px -6px rgba(24, 24, 27, 0.25);
  }

  .is-selected.card-assassin {
    border-color: var(--flinch-red);
  }

  .highlight-win {
    box-shadow: 0 0 0 2px var(--treasure-ink), var(--shadow-card-hover);
  }

  .highlight-loss {
    box-shadow: 0 0 0 2px var(--curse-ink), var(--shadow-card);
  }

  /* Inner typography */
  .corner {
    position: absolute;
    font-size: 0.72rem;
    font-weight: 700;
    letter-spacing: -0.02em;
    opacity: 0.82;
  }

  .top-left {
    top: 8px;
    left: 9px;
  }

  .bottom-right {
    bottom: 8px;
    right: 9px;
    transform: rotate(180deg);
  }

  .size-sm .corner {
    font-size: 0.62rem;
  }

  .size-sm .top-left {
    top: 5px;
    left: 6px;
  }

  .size-sm .bottom-right {
    bottom: 5px;
    right: 6px;
  }

  .shortcut {
    position: absolute;
    top: 7px;
    right: 8px;
    font-size: 0.62rem;
    opacity: 0.42;
    font-weight: 500;
  }

  .center-mark {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 4px;
    text-align: center;
  }

  .glyph {
    font-family: var(--font-mono);
    font-size: 2.15rem;
    font-weight: 700;
    line-height: 1;
    letter-spacing: -0.04em;
  }

  .glyph.is-serif {
    font-family: var(--font-display);
    font-size: 2.85rem;
    font-weight: 400;
    letter-spacing: -0.02em;
  }

  .size-sm .glyph {
    font-size: 1.5rem;
  }

  .size-sm .glyph.is-serif {
    font-size: 1.95rem;
  }

  .size-lg .glyph {
    font-size: 2.5rem;
  }

  .size-lg .glyph.is-serif {
    font-size: 3.25rem;
  }

  .sublabel {
    font-size: 0.58rem;
    font-weight: 700;
    letter-spacing: 0.09em;
    text-transform: uppercase;
    opacity: 0.72;
  }

  .placed-pill {
    position: absolute;
    bottom: -10px;
    left: 50%;
    transform: translateX(-50%);
    background: var(--ink-primary);
    color: var(--ink-inverse);
    font-size: 0.58rem;
    font-weight: 700;
    letter-spacing: 0.08em;
    padding: 2px 7px;
    border-radius: 999px;
    white-space: nowrap;
  }

  @media (max-width: 600px) {
    .size-md {
      width: 78px;
      height: 114px;
      border-radius: 10px;
    }

    .size-md .glyph {
      font-size: 1.75rem;
    }

    .size-md .sublabel {
      font-size: 0.52rem;
    }

    .size-lg {
      width: 96px;
      height: 138px;
    }

    .size-lg .glyph.is-serif {
      font-size: 2.65rem;
    }
  }
</style>
