import type { PlayerCard, PrizeCard } from './types'

export const TOTAL_ROUNDS = 10
export const STARTING_HAND_SIZE = 5
export const SELECT_DURATION_MS = 7000
export const FLINCH_DURATION_MS = 1500
export const REVEAL_DURATION_MS = 3200

/**
 * 10-card Prize Deck:
 * 6 Treasures (+2..+7) and 4 Curses (-2, -2, -3, -4).
 * Easily tunable without touching engine or UI logic.
 */
export const PRIZE_VALUES: readonly number[] = [2, 3, 4, 5, 6, 7, -2, -2, -3, -4]

export function createPrizeDeck(): PrizeCard[] {
  return PRIZE_VALUES.map((value, index) => ({
    id: `prize-${index}-${value >= 0 ? 'p' : 'n'}${Math.abs(value)}`,
    value,
    kind: value >= 0 ? 'treasure' : 'curse',
  }))
}

export function createPlayerDeck(): PlayerCard[] {
  const numbers: PlayerCard[] = Array.from({ length: 9 }, (_, i) => {
    const value = i + 1
    return {
      id: `n${value}`,
      kind: 'number',
      value,
      label: String(value),
      symbol: String(value),
      title: `Number ${value}`,
      summary:
        value >= 7
          ? 'High card — wins Treasures, deflects Curses, vulnerable to Assassin.'
          : 'Low-to-mid card — beats Assassin (0*), lower numbers take Curses.',
    }
  })

  const specials: PlayerCard[] = [
    {
      id: 'assassin',
      kind: 'assassin',
      label: '0*',
      symbol: '0*',
      title: 'Assassin',
      summary: 'Beats 7, 8, and 9. Loses to 1–6.',
    },
    {
      id: 'shield',
      kind: 'shield',
      label: '⛨',
      symbol: '⛨',
      title: 'Shield',
      summary: 'Sit out safely (opponent takes the pot) and draw +1 extra card.',
    },
    {
      id: 'veto',
      kind: 'veto',
      label: '⊘',
      symbol: '⊘',
      title: 'Veto',
      summary: 'Cancels the round and rolls the entire pot over to next round.',
    },
  ]

  return [...numbers, ...specials]
}

export function shuffle<T>(items: readonly T[], rng: () => number = Math.random): T[] {
  const copy = [...items]
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1))
    ;[copy[i], copy[j]] = [copy[j], copy[i]]
  }
  return copy
}

export function sumPot(pot: readonly PrizeCard[]): number {
  return pot.reduce((acc, card) => acc + card.value, 0)
}

export function formatSigned(value: number): string {
  if (value > 0) return `+${value}`
  return String(value)
}
