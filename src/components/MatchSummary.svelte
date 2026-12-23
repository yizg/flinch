<script lang="ts">
  import { formatSigned } from '../game/cards'
  import { otherRole } from '../game/engine'
  import type { PlayerView } from '../game/types'

  interface Props {
    view: PlayerView
    opponentLabel: string
    onRematch: () => void
    onBackToLobby: () => void
  }

  let { view, opponentLabel, onRematch, onBackToLobby }: Props = $props()

  let oppRole = $derived(otherRole(view.role))

  let resultHeadline = $derived.by(() => {
    if (view.myScore > view.opponentScore) return 'You Won'
    if (view.myScore < view.opponentScore) return `${opponentLabel} Won`
    return 'Dead Even'
  })

  let resultTone = $derived.by(() => {
    if (view.myScore > view.opponentScore) return 'tone-win'
    if (view.myScore < view.opponentScore) return 'tone-loss'
    return 'tone-draw'
  })
</script>

<section class="summary-shell" aria-label="Match results">
  <div class="summary-card">
    <span class="eyebrow">MATCH COMPLETE · 10 ROUNDS</span>
    <h2 class="headline {resultTone}">{resultHeadline}</h2>

    <div class="final-scores">
      <div class={['score-box', { 'is-leader': view.myScore >= view.opponentScore }]}>
        <span class="score-who">You</span>
        <span class="score-num mono">{view.myScore}</span>
      </div>
      <span class="score-divider">vs</span>
      <div class={['score-box', { 'is-leader': view.opponentScore >= view.myScore }]}>
        <span class="score-who">{opponentLabel}</span>
        <span class="score-num mono">{view.opponentScore}</span>
      </div>
    </div>

    <div class="summary-actions">
      <button
        type="button"
        id="rematch-btn"
        class="btn btn-primary"
        disabled={view.myRematchRequested}
        onclick={onRematch}
      >
        {#if view.myRematchRequested}
          Waiting for {opponentLabel}…
        {:else if view.opponentRematchRequested}
          Accept Rematch
        {:else}
          Play Rematch
        {/if}
      </button>
      <button type="button" id="back-lobby-btn" class="btn" onclick={onBackToLobby}>
        Back to Lobby
      </button>
    </div>

    {#if view.opponentRematchRequested && !view.myRematchRequested}
      <p class="rematch-note">{opponentLabel} wants a rematch.</p>
    {/if}

    <div class="ledger-wrap">
      <h3>Round Ledger</h3>
      <table class="ledger">
        <thead>
          <tr>
            <th>#</th>
            <th>Pot</th>
            <th>You</th>
            <th>{opponentLabel}</th>
            <th>Result</th>
          </tr>
        </thead>
        <tbody>
          {#each view.history as row (row.round)}
            <tr>
              <td class="mono muted">{row.round}</td>
              <td class={['mono', { pos: row.potValue > 0, neg: row.potValue < 0 }]}>
                {row.potValue === 0 ? '0' : formatSigned(row.potValue)}
              </td>
              <td class="mono strong">{row.played[view.role].symbol}</td>
              <td class="mono">{row.played[oppRole].symbol}</td>
              <td class="result-cell">
                {#if row.scoreDelta[view.role] !== 0}
                  <span
                    class={[
                      'mono',
                      {
                        pos: row.scoreDelta[view.role] > 0,
                        neg: row.scoreDelta[view.role] < 0,
                      },
                    ]}
                  >
                    You {formatSigned(row.scoreDelta[view.role])}
                  </span>
                {:else if row.scoreDelta[oppRole] !== 0}
                  <span class="mono muted">
                    {opponentLabel} {formatSigned(row.scoreDelta[oppRole])}
                  </span>
                {:else if row.discardedOnFinalRound}
                  <span class="muted">Discarded</span>
                {:else if row.rolledOver}
                  <span class="muted">Rolled over</span>
                {:else}
                  <span class="muted">Cleared (0)</span>
                {/if}
              </td>
            </tr>
          {/each}
        </tbody>
      </table>
    </div>
  </div>
</section>

<style>
  .summary-shell {
    width: 100%;
    max-width: 680px;
    margin: 0 auto;
    padding: 1rem 1.25rem 3rem;
  }

  .summary-card {
    background: var(--surface-paper);
    border: 1px solid var(--border-subtle);
    border-radius: var(--radius-lg);
    padding: 2rem 1.75rem;
    box-shadow: var(--shadow-panel);
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 1.25rem;
  }

  .eyebrow {
    font-size: 0.72rem;
    font-weight: 700;
    letter-spacing: 0.12em;
    color: var(--ink-muted);
  }

  .headline {
    margin: 0;
    font-family: var(--font-display);
    font-size: clamp(2.6rem, 6vw, 3.6rem);
    font-weight: 400;
    line-height: 1;
  }

  .tone-win {
    color: var(--treasure-ink);
  }

  .tone-loss {
    color: var(--curse-ink);
  }

  .tone-draw {
    color: var(--ink-primary);
  }

  .final-scores {
    display: flex;
    align-items: center;
    gap: 1.25rem;
  }

  .score-box {
    min-width: 112px;
    padding: 0.85rem 1.15rem;
    border-radius: var(--radius-md);
    border: 1px solid var(--border-subtle);
    background: var(--bg-canvas);
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 0.2rem;
  }

  .score-box.is-leader {
    border-color: var(--border-strong);
    background: var(--surface-paper);
  }

  .score-who {
    font-size: 0.78rem;
    font-weight: 600;
    color: var(--ink-muted);
  }

  .score-num {
    font-size: 2rem;
    font-weight: 700;
    line-height: 1.1;
  }

  .score-divider {
    font-size: 0.82rem;
    color: var(--ink-muted);
    font-weight: 600;
  }

  .summary-actions {
    display: flex;
    gap: 0.65rem;
    flex-wrap: wrap;
    justify-content: center;
  }

  .rematch-note {
    margin: -0.4rem 0 0;
    font-size: 0.84rem;
    font-weight: 500;
    color: var(--treasure-ink);
  }

  .ledger-wrap {
    width: 100%;
    padding-top: 0.5rem;
    border-top: 1px solid var(--border-subtle);
  }

  .ledger-wrap h3 {
    margin: 0 0 0.75rem;
    font-size: 0.74rem;
    font-weight: 700;
    letter-spacing: 0.1em;
    text-transform: uppercase;
    color: var(--ink-muted);
  }

  .ledger {
    width: 100%;
    border-collapse: collapse;
    font-size: 0.84rem;
  }

  .ledger th {
    text-align: left;
    font-size: 0.72rem;
    font-weight: 600;
    color: var(--ink-muted);
    padding: 0.4rem 0.5rem;
    border-bottom: 1px solid var(--border-subtle);
  }

  .ledger td {
    padding: 0.48rem 0.5rem;
    border-bottom: 1px solid rgba(24, 24, 27, 0.05);
  }

  .strong {
    font-weight: 700;
  }

  .muted {
    color: var(--ink-muted);
  }

  .pos {
    color: var(--treasure-ink);
    font-weight: 700;
  }

  .neg {
    color: var(--curse-ink);
    font-weight: 700;
  }

  .result-cell {
    text-align: right;
  }

  .ledger th:last-child {
    text-align: right;
  }
</style>
