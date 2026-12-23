import type { PlayerCard, PlayerView } from './types'

/**
 * Pure, non-cheating bot heuristic that reads only its own sanitized PlayerView.
 * Picks smart cards for Treasures/Curses and occasionally executes a Flinch swap.
 */
export function chooseBotCard(view: PlayerView, rng: () => number = Math.random): PlayerCard | null {
  const hand = view.myHand
  if (hand.length === 0) return null

  const pot = view.potValue
  const numbers = hand
    .filter((c) => c.kind === 'number')
    .sort((a, b) => (a.value ?? 0) - (b.value ?? 0))
  const assassin = hand.find((c) => c.kind === 'assassin')
  const shield = hand.find((c) => c.kind === 'shield')
  const veto = hand.find((c) => c.kind === 'veto')

  // Neutral pot: throw away lowest number or shield for card advantage
  if (pot === 0) {
    if (shield && rng() < 0.45) return shield
    return numbers[0] ?? hand[0]
  }

  // Big Treasure (+5 or higher): commit high, ambush with Assassin, or Veto if weak
  if (pot >= 5) {
    if (assassin && rng() < 0.42) return assassin
    const top = numbers[numbers.length - 1]
    if (top && (top.value ?? 0) >= 6) return top
    if (veto && rng() < 0.5) return veto
    if (shield && rng() < 0.4) return shield
    return top ?? hand[0]
  }

  // Moderate Treasure (+2..+4): mid-to-high number, occasional Assassin or Shield
  if (pot > 0) {
    if (shield && view.myHand.length <= 4 && rng() < 0.25) return shield
    if (numbers.length > 0) {
      const idx = Math.min(numbers.length - 1, Math.floor(numbers.length * (0.45 + rng() * 0.45)))
      return numbers[idx]
    }
    return hand[0]
  }

  // Heavy Curse (-4 or worse): Shield, high number to deflect, or Assassin against expected high
  if (pot <= -4) {
    if (shield && rng() < 0.55) return shield
    if (assassin && rng() < 0.35) return assassin
    if (veto && rng() < 0.28) return veto
    const top = numbers[numbers.length - 1]
    return top ?? hand[0]
  }

  // Light Curse (-2..-3): mid-high card or Shield
  if (shield && rng() < 0.35) return shield
  if (numbers.length > 0) {
    const idx = Math.min(numbers.length - 1, Math.floor(numbers.length * (0.5 + rng() * 0.4)))
    return numbers[idx]
  }
  return hand[0]
}

/**
 * Picks an alternative card for a mid-lock bluff swap (different from current selection).
 */
export function chooseBotSwapCard(
  view: PlayerView,
  rng: () => number = Math.random,
): PlayerCard | null {
  const candidates = view.myHand.filter((c) => c.id !== view.mySelectedCardId)
  if (candidates.length === 0) return null
  const preferred = chooseBotCard({ ...view, myHand: candidates }, rng)
  return preferred ?? candidates[Math.floor(rng() * candidates.length)]
}
