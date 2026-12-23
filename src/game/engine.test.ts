import { describe, expect, it } from 'vitest'
import {
  FLINCH_DURATION_MS,
  REVEAL_DURATION_MS,
  SELECT_DURATION_MS,
  STARTING_HAND_SIZE,
  TOTAL_ROUNDS,
  createPlayerDeck,
  createPrizeDeck,
} from './cards'
import { applyAction, resolveRoundCards, sanitize, startMatch, tick } from './engine'
import type { PlayerCard, PrizeCard } from './types'

const deckMap = new Map<string, PlayerCard>(createPlayerDeck().map((c) => [c.id, c]))
const card = (id: string): PlayerCard => {
  const found = deckMap.get(id)
  if (!found) throw new Error(`Missing card ${id}`)
  return found
}

const prize = (value: number, id = `p-${value}`): PrizeCard => ({
  id,
  value,
  kind: value >= 0 ? 'treasure' : 'curse',
})

function seededRng(seed: number): () => number {
  let s = seed >>> 0
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0
    return s / 0x100000000
  }
}

describe('FLINCH decks & setup', () => {
  it('creates 10 prize cards and 12 identical player cards', () => {
    expect(createPrizeDeck()).toHaveLength(10)
    const pDeck = createPlayerDeck()
    expect(pDeck).toHaveLength(12)
    expect(pDeck.filter((c) => c.kind === 'number')).toHaveLength(9)
    expect(pDeck.filter((c) => c.kind !== 'number')).toHaveLength(3)
  })

  it('starts match with 5 cards each, 7 in deck, 1 prize in pot, 9 remaining', () => {
    const state = startMatch(1000, seededRng(42))
    expect(state.round).toBe(1)
    expect(state.phase).toBe('SELECTING')
    expect(state.pot).toHaveLength(1)
    expect(state.prizeDeck).toHaveLength(9)
    expect(state.players.host.hand).toHaveLength(STARTING_HAND_SIZE)
    expect(state.players.guest.hand).toHaveLength(STARTING_HAND_SIZE)
    expect(state.players.host.deck).toHaveLength(7)
    expect(state.players.guest.deck).toHaveLength(7)
    expect(state.phaseEndsAt).toBe(1000 + SELECT_DURATION_MS)
  })
})

describe('FLINCH 6-tier resolution priority', () => {
  it('Priority 1: Veto cancels round and rolls pot over; opponent Shield still draws +1', () => {
    const out = resolveRoundCards(card('veto'), card('shield'), [prize(6)], 1)
    expect(out.reason).toBe('VETO')
    expect(out.rolledOver).toBe(true)
    expect(out.potRecipient).toBeNull()
    expect(out.scoreDelta).toEqual({ host: 0, guest: 0 })
    expect(out.extraDraws).toEqual({ host: 0, guest: 1 })
  })

  it('Priority 2: Both Shield draws +1 each and rolls pot over', () => {
    const out = resolveRoundCards(card('shield'), card('shield'), [prize(-4)], 2)
    expect(out.reason).toBe('BOTH_SHIELD')
    expect(out.rolledOver).toBe(true)
    expect(out.extraDraws).toEqual({ host: 1, guest: 1 })
    expect(out.scoreDelta).toEqual({ host: 0, guest: 0 })
  })

  it('Priority 3: One Shield draws +1 and opponent takes Treasure or Curse', () => {
    const treasureOut = resolveRoundCards(card('shield'), card('n2'), [prize(5)], 1)
    expect(treasureOut.reason).toBe('ONE_SHIELD')
    expect(treasureOut.potRecipient).toBe('guest')
    expect(treasureOut.scoreDelta).toEqual({ host: 0, guest: 5 })
    expect(treasureOut.extraDraws).toEqual({ host: 1, guest: 0 })

    const curseOut = resolveRoundCards(card('n9'), card('shield'), [prize(-3)], 1)
    expect(curseOut.potRecipient).toBe('host')
    expect(curseOut.scoreDelta).toEqual({ host: -3, guest: 0 })
    expect(curseOut.extraDraws).toEqual({ host: 0, guest: 1 })
  })

  it('Priority 4: Double Assassin ties and rolls pot over', () => {
    const out = resolveRoundCards(card('assassin'), card('assassin'), [prize(7)], 3)
    expect(out.reason).toBe('BOTH_ASSASSIN')
    expect(out.rolledOver).toBe(true)
    expect(out.potRecipient).toBeNull()
  })

  it('Priority 5: Assassin beats 7-9 and loses to 1-6 on both Treasures and Curses', () => {
    // Assassin beats 8 on Treasure -> Assassin claims +6
    const aBeatsHighTreasure = resolveRoundCards(card('assassin'), card('n8'), [prize(6)], 1)
    expect(aBeatsHighTreasure.reason).toBe('ASSASSIN_WIN')
    expect(aBeatsHighTreasure.potRecipient).toBe('host')
    expect(aBeatsHighTreasure.scoreDelta).toEqual({ host: 6, guest: 0 })

    // Assassin beats 9 on Curse -> deflects -4 to 9
    const aBeatsHighCurse = resolveRoundCards(card('assassin'), card('n9'), [prize(-4)], 1)
    expect(aBeatsHighCurse.reason).toBe('ASSASSIN_WIN')
    expect(aBeatsHighCurse.potRecipient).toBe('guest')
    expect(aBeatsHighCurse.scoreDelta).toEqual({ host: 0, guest: -4 })

    // Assassin loses to 6 on Treasure -> 6 claims +5
    const aLosesLowTreasure = resolveRoundCards(card('assassin'), card('n6'), [prize(5)], 1)
    expect(aLosesLowTreasure.reason).toBe('ASSASSIN_LOSS')
    expect(aLosesLowTreasure.potRecipient).toBe('guest')
    expect(aLosesLowTreasure.scoreDelta).toEqual({ host: 0, guest: 5 })

    // Assassin loses to 1 on Curse -> Assassin takes -3
    const aLosesLowCurse = resolveRoundCards(card('assassin'), card('n1'), [prize(-3)], 1)
    expect(aLosesLowCurse.reason).toBe('ASSASSIN_LOSS')
    expect(aLosesLowCurse.potRecipient).toBe('host')
    expect(aLosesLowCurse.scoreDelta).toEqual({ host: -3, guest: 0 })
  })

  it('Priority 6: Number vs Number handles higher Treasure, lower Curse, ties, and zero-sum rollovers', () => {
    const highWins = resolveRoundCards(card('n7'), card('n4'), [prize(5)], 1)
    expect(highWins.potRecipient).toBe('host')
    expect(highWins.scoreDelta).toEqual({ host: 5, guest: 0 })

    const lowTakesCurse = resolveRoundCards(card('n7'), card('n4'), [prize(-4)], 1)
    expect(lowTakesCurse.potRecipient).toBe('guest')
    expect(lowTakesCurse.scoreDelta).toEqual({ host: 0, guest: -4 })

    const tie = resolveRoundCards(card('n5'), card('n5'), [prize(4)], 1)
    expect(tie.rolledOver).toBe(true)
    expect(tie.potRecipient).toBeNull()

    const zeroPot = resolveRoundCards(card('n8'), card('n2'), [prize(3, 'a'), prize(-3, 'b')], 2)
    expect(zeroPot.reason).toBe('ZERO_POT')
    expect(zeroPot.rolledOver).toBe(false)
    expect(zeroPot.potRecipient).toBeNull()
    expect(zeroPot.scoreDelta).toEqual({ host: 0, guest: 0 })
  })

  it('discards rolled-over pot on final round (Round 10)', () => {
    const out = resolveRoundCards(card('veto'), card('n5'), [prize(7)], TOTAL_ROUNDS, TOTAL_ROUNDS)
    expect(out.rolledOver).toBe(true)
    expect(out.discardedOnFinalRound).toBe(true)
  })
})

describe('FLINCH real-time Flinch Window, swap tracking, and sanitization', () => {
  it('snaps countdown to 1.5s when both players place and tracks swaps without resetting lock timer', () => {
    const rng = seededRng(7)
    let state = startMatch(1000, rng)
    const hostCard1 = state.players.host.hand[0].id
    const hostCard2 = state.players.host.hand[1].id
    const guestCard1 = state.players.guest.hand[0].id

    state = applyAction(state, 'host', { type: 'SELECT_CARD', cardId: hostCard1 }, 2000, rng)
    expect(state.phase).toBe('SELECTING')
    expect(state.phaseEndsAt).toBe(1000 + SELECT_DURATION_MS)

    // Guest places at t=2500 -> instant snap to LOCKING for 1500ms
    state = applyAction(state, 'guest', { type: 'SELECT_CARD', cardId: guestCard1 }, 2500, rng)
    expect(state.phase).toBe('LOCKING')
    expect(state.phaseEndsAt).toBe(2500 + FLINCH_DURATION_MS)

    // Host bluff-swaps at t=3100 -> swapCount increments, phaseEndsAt does NOT extend
    state = applyAction(state, 'host', { type: 'SELECT_CARD', cardId: hostCard2 }, 3100, rng)
    expect(state.players.host.selectedCardId).toBe(hostCard2)
    expect(state.players.host.swapCount).toBe(1)
    expect(state.phaseEndsAt).toBe(2500 + FLINCH_DURATION_MS)

    // Sanitized Guest view sees opponentHasPlaced and swapCount, NEVER host's card or hand
    const guestView = sanitize(state, 'guest', 3200)
    expect(guestView.opponentHasPlaced).toBe(true)
    expect(guestView.opponentSwapCount).toBe(1)
    expect(guestView.remainingMs).toBe(800)
    expect(guestView.mySelectedCardId).toBe(guestCard1)
    expect('players' in guestView).toBe(false)
  })

  it('never extends timer if less than 1.5s remains when second player places', () => {
    const rng = seededRng(9)
    let state = startMatch(1000, rng)
    state = applyAction(state, 'host', { type: 'SELECT_CARD', cardId: state.players.host.hand[0].id }, 2000, rng)
    // Only 600ms left of the 7000ms timer (ends at 8000)
    state = applyAction(state, 'guest', { type: 'SELECT_CARD', cardId: state.players.guest.hand[0].id }, 7400, rng)
    expect(state.phase).toBe('LOCKING')
    expect(state.phaseEndsAt).toBe(8000)
  })

  it('plays through a full 10-round match with auto-play and rematch', () => {
    const rng = seededRng(1234)
    let now = 1000
    let state = startMatch(now, rng)

    for (let r = 1; r <= TOTAL_ROUNDS; r++) {
      expect(state.round).toBe(r)
      expect(state.phase).toBe('SELECTING')
      // Expire timer to trigger auto-play & resolve
      now = (state.phaseEndsAt ?? now) + 1
      const resolved = tick(state, now, rng)
      expect(resolved.changed).toBe(true)
      state = resolved.state
      expect(state.phase).toBe('REVEAL')
      expect(state.history).toHaveLength(r)

      // Advance reveal
      now += REVEAL_DURATION_MS + 1
      const nextRound = tick(state, now, rng)
      expect(nextRound.changed).toBe(true)
      state = nextRound.state
    }

    expect(state.phase).toBe('MATCH_OVER')
    expect(state.pot).toHaveLength(0)

    // Both players request rematch -> new match starts
    state = applyAction(state, 'host', { type: 'REMATCH' }, now + 100, rng)
    expect(state.phase).toBe('MATCH_OVER')
    state = applyAction(state, 'guest', { type: 'REMATCH' }, now + 200, rng)
    expect(state.phase).toBe('SELECTING')
    expect(state.round).toBe(1)
    expect(state.history).toHaveLength(0)
  })
})
