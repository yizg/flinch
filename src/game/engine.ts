import {
  FLINCH_DURATION_MS,
  REVEAL_DURATION_MS,
  SELECT_DURATION_MS,
  STARTING_HAND_SIZE,
  TOTAL_ROUNDS,
  createPlayerDeck,
  createPrizeDeck,
  formatSigned,
  shuffle,
  sumPot,
} from './cards'
import type {
  GameAction,
  MasterPlayerState,
  MasterState,
  PlayerCard,
  PlayerRole,
  PlayerView,
  PrizeCard,
  ResolutionReason,
  RoundOutcome,
} from './types'

const ROLES: readonly PlayerRole[] = ['host', 'guest']

export function otherRole(role: PlayerRole): PlayerRole {
  return role === 'host' ? 'guest' : 'host'
}

function createEmptyPlayer(): MasterPlayerState {
  return {
    deck: [],
    hand: [],
    score: 0,
    selectedCardId: null,
    swapCount: 0,
    ready: false,
  }
}

function generateMatchId(rng: () => number): string {
  return Math.floor(rng() * 0x100000000)
    .toString(36)
    .padStart(6, '0')
}

export function createLobbyState(now: number = Date.now(), rng: () => number = Math.random): MasterState {
  return {
    matchId: generateMatchId(rng),
    round: 0,
    totalRounds: TOTAL_ROUNDS,
    phase: 'WAITING',
    phaseStartedAt: now,
    phaseDurationMs: 0,
    phaseEndsAt: null,
    prizeDeck: [],
    pot: [],
    players: {
      host: createEmptyPlayer(),
      guest: createEmptyPlayer(),
    },
    lastOutcome: null,
    history: [],
    rematchRequested: { host: false, guest: false },
  }
}

export function startMatch(now: number = Date.now(), rng: () => number = Math.random): MasterState {
  const prizeDeck = shuffle(createPrizeDeck(), rng)
  const firstPrize = prizeDeck.shift()
  const pot = firstPrize ? [firstPrize] : []

  const hostDeck = shuffle(createPlayerDeck(), rng)
  const guestDeck = shuffle(createPlayerDeck(), rng)

  const hostHand = hostDeck.splice(0, STARTING_HAND_SIZE)
  const guestHand = guestDeck.splice(0, STARTING_HAND_SIZE)

  return {
    matchId: generateMatchId(rng),
    round: 1,
    totalRounds: TOTAL_ROUNDS,
    phase: 'SELECTING',
    phaseStartedAt: now,
    phaseDurationMs: SELECT_DURATION_MS,
    phaseEndsAt: now + SELECT_DURATION_MS,
    prizeDeck,
    pot,
    players: {
      host: {
        deck: hostDeck,
        hand: hostHand,
        score: 0,
        selectedCardId: null,
        swapCount: 0,
        ready: false,
      },
      guest: {
        deck: guestDeck,
        hand: guestHand,
        score: 0,
        selectedCardId: null,
        swapCount: 0,
        ready: false,
      },
    },
    lastOutcome: null,
    history: [],
    rematchRequested: { host: false, guest: false },
  }
}

function cloneState(state: MasterState): MasterState {
  return {
    ...state,
    prizeDeck: [...state.prizeDeck],
    pot: [...state.pot],
    players: {
      host: {
        ...state.players.host,
        deck: [...state.players.host.deck],
        hand: [...state.players.host.hand],
      },
      guest: {
        ...state.players.guest,
        deck: [...state.players.guest.deck],
        hand: [...state.players.guest.hand],
      },
    },
    history: [...state.history],
    rematchRequested: { ...state.rematchRequested },
  }
}

/**
 * Pure round resolution implementing the exact 6-tier priority table from DESIGN.md.
 */
export function resolveRoundCards(
  hostCard: PlayerCard,
  guestCard: PlayerCard,
  potCards: readonly PrizeCard[],
  round: number,
  totalRounds: number = TOTAL_ROUNDS,
): RoundOutcome {
  const potValue = sumPot(potCards)
  const played: Record<PlayerRole, PlayerCard> = { host: hostCard, guest: guestCard }
  const scoreDelta: Record<PlayerRole, number> = { host: 0, guest: 0 }
  const extraDraws: Record<PlayerRole, number> = { host: 0, guest: 0 }

  let winner: PlayerRole | null = null
  let potRecipient: PlayerRole | null = null
  let rolledOver = false
  let reason: ResolutionReason
  let summary: string

  const hostVeto = hostCard.kind === 'veto'
  const guestVeto = guestCard.kind === 'veto'
  const hostShield = hostCard.kind === 'shield'
  const guestShield = guestCard.kind === 'shield'
  const hostAssassin = hostCard.kind === 'assassin'
  const guestAssassin = guestCard.kind === 'assassin'

  // Priority 1: Either plays Veto
  if (hostVeto || guestVeto) {
    reason = 'VETO'
    rolledOver = true
    if (hostShield) extraDraws.host = 1
    if (guestShield) extraDraws.guest = 1
    if (hostVeto && guestVeto) {
      summary = 'Double Veto — round cancelled, pot rolls over.'
    } else if (hostShield || guestShield) {
      summary = 'Veto cancels the round. Pot rolls over; Shield still draws +1.'
    } else {
      summary = 'Veto cancels the round — pot rolls over.'
    }
  }
  // Priority 2: Both play Shield
  else if (hostShield && guestShield) {
    reason = 'BOTH_SHIELD'
    rolledOver = true
    extraDraws.host = 1
    extraDraws.guest = 1
    summary = 'Both players shielded — both draw +1 and pot rolls over.'
  }
  // Priority 3: One plays Shield
  else if (hostShield || guestShield) {
    reason = 'ONE_SHIELD'
    const shielder: PlayerRole = hostShield ? 'host' : 'guest'
    const taker = otherRole(shielder)
    extraDraws[shielder] = 1
    potRecipient = taker
    scoreDelta[taker] = potValue
    winner = potValue >= 0 ? taker : shielder
    summary =
      potValue > 0
        ? `Shield draws +1; opponent claims ${formatSigned(potValue)}.`
        : potValue < 0
          ? `Shield dodges ${formatSigned(potValue)} and draws +1.`
          : `Shield draws +1; neutral pot clears for 0.`
  }
  // Priority 4: Both play Assassin
  else if (hostAssassin && guestAssassin) {
    reason = 'BOTH_ASSASSIN'
    rolledOver = true
    summary = 'Double Assassin — stalemate, pot rolls over.'
  }
  // Priority 5: Assassin vs Number
  else if (hostAssassin || guestAssassin) {
    const assassinRole: PlayerRole = hostAssassin ? 'host' : 'guest'
    const numberRole = otherRole(assassinRole)
    const numberVal = played[numberRole].value ?? 0
    const assassinWins = numberVal >= 7

    winner = assassinWins ? assassinRole : numberRole
    const loser = otherRole(winner)

    if (potValue === 0) {
      reason = 'ZERO_POT'
      potRecipient = null
      summary = 'Pot sums to 0 — cleared with no points.'
    } else {
      reason = assassinWins ? 'ASSASSIN_WIN' : 'ASSASSIN_LOSS'
      potRecipient = potValue > 0 ? winner : loser
      scoreDelta[potRecipient] = potValue
      summary = assassinWins
        ? potValue > 0
          ? `Assassin ambushes ${numberVal} and claims ${formatSigned(potValue)}!`
          : `Assassin ambushes ${numberVal} and deflects ${formatSigned(potValue)}!`
        : potValue > 0
          ? `${numberVal} stops Assassin and claims ${formatSigned(potValue)}.`
          : `${numberVal} stops Assassin and deflects ${formatSigned(potValue)}.`
    }
  }
  // Priority 6: Number vs Number
  else {
    const hVal = hostCard.value ?? 0
    const gVal = guestCard.value ?? 0

    if (hVal === gVal) {
      reason = 'TIE'
      rolledOver = true
      summary = `Tied on ${hVal} — pot rolls over.`
    } else if (potValue === 0) {
      reason = 'ZERO_POT'
      potRecipient = null
      summary = 'Pot sums to 0 — cleared with no points.'
    } else if (potValue > 0) {
      reason = 'NUMBER_HIGH'
      winner = hVal > gVal ? 'host' : 'guest'
      potRecipient = winner
      scoreDelta[winner] = potValue
      const high = Math.max(hVal, gVal)
      const low = Math.min(hVal, gVal)
      summary = `${high} beats ${low} for ${formatSigned(potValue)}.`
    } else {
      reason = 'NUMBER_LOW'
      winner = hVal > gVal ? 'host' : 'guest'
      const loser = otherRole(winner)
      potRecipient = loser
      scoreDelta[loser] = potValue
      const high = Math.max(hVal, gVal)
      const low = Math.min(hVal, gVal)
      summary = `${high} deflects ${formatSigned(potValue)} onto ${low}.`
    }
  }

  const discardedOnFinalRound = rolledOver && round >= totalRounds
  if (discardedOnFinalRound) {
    summary = `${summary.replace(/\.$/, '')} Final round — leftover pot discarded.`
  }

  return {
    round,
    potCards: [...potCards],
    potValue,
    played,
    winner,
    potRecipient,
    rolledOver,
    discardedOnFinalRound,
    scoreDelta,
    extraDraws,
    reason,
    summary,
  }
}

function resolveCurrentRound(state: MasterState, now: number, rng: () => number): MasterState {
  const next = cloneState(state)

  // Auto-play a random card for any player who did not pick before timer expiry
  for (const role of ROLES) {
    const player = next.players[role]
    if (!player.selectedCardId || !player.hand.some((c) => c.id === player.selectedCardId)) {
      const idx = Math.floor(rng() * player.hand.length)
      player.selectedCardId = player.hand[idx]?.id ?? null
    }
  }

  const hostCard = next.players.host.hand.find((c) => c.id === next.players.host.selectedCardId)
  const guestCard = next.players.guest.hand.find((c) => c.id === next.players.guest.selectedCardId)

  if (!hostCard || !guestCard) {
    return next
  }

  const outcome = resolveRoundCards(hostCard, guestCard, next.pot, next.round, next.totalRounds)

  // Apply scores, remove played cards, draw replacements (if rounds remain)
  for (const role of ROLES) {
    const player = next.players[role]
    const playedId = outcome.played[role].id
    player.hand = player.hand.filter((c) => c.id !== playedId)
    player.score += outcome.scoreDelta[role]
    player.selectedCardId = null
    player.ready = false

    if (next.round < next.totalRounds) {
      const drawCount = 1 + outcome.extraDraws[role]
      const drawn = player.deck.splice(0, drawCount)
      player.hand.push(...drawn)
    }
  }

  // Update center pot: roll over or clear
  if (outcome.rolledOver && !outcome.discardedOnFinalRound) {
    next.pot = [...next.pot]
  } else {
    next.pot = []
  }

  next.lastOutcome = outcome
  next.history.push(outcome)
  next.phase = 'REVEAL'
  next.phaseStartedAt = now
  next.phaseDurationMs = REVEAL_DURATION_MS
  next.phaseEndsAt = now + REVEAL_DURATION_MS

  return next
}

function advanceAfterReveal(state: MasterState, now: number): MasterState {
  const next = cloneState(state)

  if (next.round >= next.totalRounds) {
    next.phase = 'MATCH_OVER'
    next.phaseStartedAt = now
    next.phaseDurationMs = 0
    next.phaseEndsAt = null
    next.pot = []
    next.players.host.ready = false
    next.players.guest.ready = false
    next.rematchRequested = { host: false, guest: false }
    return next
  }

  const nextPrize = next.prizeDeck.shift()
  if (nextPrize) {
    next.pot.push(nextPrize)
  }

  next.round += 1
  next.phase = 'SELECTING'
  next.phaseStartedAt = now
  next.phaseDurationMs = SELECT_DURATION_MS
  next.phaseEndsAt = now + SELECT_DURATION_MS

  for (const role of ROLES) {
    next.players[role].selectedCardId = null
    next.players[role].swapCount = 0
    next.players[role].ready = false
  }

  return next
}

export function applyAction(
  state: MasterState,
  role: PlayerRole,
  action: GameAction,
  now: number = Date.now(),
  rng: () => number = Math.random,
): MasterState {
  if (action.type === 'START_MATCH') {
    if (state.phase === 'WAITING' || state.phase === 'MATCH_OVER') {
      return startMatch(now, rng)
    }
    return state
  }

  if (action.type === 'SELECT_CARD') {
    if (state.phase !== 'SELECTING' && state.phase !== 'LOCKING') {
      return state
    }

    const player = state.players[role]
    const hasCard = player.hand.some((c) => c.id === action.cardId)
    if (!hasCard || player.selectedCardId === action.cardId) {
      return state
    }

    const next = cloneState(state)
    const nextPlayer = next.players[role]
    const wasAlreadyPlaced = nextPlayer.selectedCardId !== null
    nextPlayer.selectedCardId = action.cardId
    if (wasAlreadyPlaced) {
      nextPlayer.swapCount += 1
    }

    // Trigger Flinch Window the instant both players have placed a card face-down
    const bothPlaced =
      next.players.host.selectedCardId !== null && next.players.guest.selectedCardId !== null
    if (bothPlaced && next.phase === 'SELECTING') {
      const remaining = next.phaseEndsAt !== null ? Math.max(0, next.phaseEndsAt - now) : SELECT_DURATION_MS
      const lockDuration = Math.min(remaining, FLINCH_DURATION_MS)
      next.phase = 'LOCKING'
      next.phaseStartedAt = now
      next.phaseDurationMs = lockDuration
      next.phaseEndsAt = now + lockDuration
    }

    return next
  }

  if (action.type === 'READY') {
    if (state.phase !== 'REVEAL') {
      return state
    }
    const next = cloneState(state)
    next.players[role].ready = true
    if (next.players.host.ready && next.players.guest.ready) {
      return advanceAfterReveal(next, now)
    }
    return next
  }

  if (action.type === 'REMATCH') {
    if (state.phase !== 'MATCH_OVER') {
      return state
    }
    const next = cloneState(state)
    next.rematchRequested[role] = true
    if (next.rematchRequested.host && next.rematchRequested.guest) {
      return startMatch(now, rng)
    }
    return next
  }

  return state
}

export function tick(
  state: MasterState,
  now: number = Date.now(),
  rng: () => number = Math.random,
): { state: MasterState; changed: boolean } {
  if (state.phaseEndsAt === null || now < state.phaseEndsAt) {
    return { state, changed: false }
  }

  if (state.phase === 'SELECTING' || state.phase === 'LOCKING') {
    return { state: resolveCurrentRound(state, now, rng), changed: true }
  }

  if (state.phase === 'REVEAL') {
    return { state: advanceAfterReveal(state, now), changed: true }
  }

  return { state, changed: false }
}

/**
 * Produces a strictly role-scoped view containing only what that player is permitted to know.
 */
export function sanitize(state: MasterState, role: PlayerRole, now: number = Date.now()): PlayerView {
  const opp = otherRole(role)
  const me = state.players[role]
  const them = state.players[opp]

  const remainingMs = state.phaseEndsAt !== null ? Math.max(0, state.phaseEndsAt - now) : 0

  return {
    matchId: state.matchId,
    role,
    round: state.round,
    totalRounds: state.totalRounds,
    phase: state.phase,
    remainingMs,
    phaseDurationMs: state.phaseDurationMs,
    pot: [...state.pot],
    potValue: sumPot(state.pot),
    prizeDeckRemaining: state.prizeDeck.length,
    myHand: [...me.hand],
    myDeckCount: me.deck.length,
    myScore: me.score,
    mySelectedCardId: me.selectedCardId,
    mySwapCount: me.swapCount,
    myReady: me.ready,
    opponentHandCount: them.hand.length,
    opponentDeckCount: them.deck.length,
    opponentScore: them.score,
    opponentHasPlaced: them.selectedCardId !== null,
    opponentSwapCount: them.swapCount,
    opponentReady: them.ready,
    lastOutcome: state.lastOutcome,
    history: [...state.history],
    myRematchRequested: state.rematchRequested[role],
    opponentRematchRequested: state.rematchRequested[opp],
  }
}
