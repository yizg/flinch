export type PlayerRole = 'host' | 'guest'

export type CardKind = 'number' | 'assassin' | 'shield' | 'veto'

export interface PlayerCard {
  id: string
  kind: CardKind
  value?: number
  label: string
  symbol: string
  title: string
  summary: string
}

export interface PrizeCard {
  id: string
  value: number
  kind: 'treasure' | 'curse'
}

export type RoundPhase = 'WAITING' | 'SELECTING' | 'LOCKING' | 'REVEAL' | 'MATCH_OVER'

export type ResolutionReason =
  | 'VETO'
  | 'BOTH_SHIELD'
  | 'ONE_SHIELD'
  | 'BOTH_ASSASSIN'
  | 'ASSASSIN_WIN'
  | 'ASSASSIN_LOSS'
  | 'NUMBER_HIGH'
  | 'NUMBER_LOW'
  | 'TIE'
  | 'ZERO_POT'

export interface RoundOutcome {
  round: number
  potCards: PrizeCard[]
  potValue: number
  played: Record<PlayerRole, PlayerCard>
  winner: PlayerRole | null
  potRecipient: PlayerRole | null
  rolledOver: boolean
  discardedOnFinalRound: boolean
  scoreDelta: Record<PlayerRole, number>
  extraDraws: Record<PlayerRole, number>
  reason: ResolutionReason
  summary: string
}

export interface MasterPlayerState {
  deck: PlayerCard[]
  hand: PlayerCard[]
  score: number
  selectedCardId: string | null
  swapCount: number
  ready: boolean
}

export interface MasterState {
  matchId: string
  round: number
  totalRounds: number
  phase: RoundPhase
  phaseStartedAt: number
  phaseDurationMs: number
  phaseEndsAt: number | null
  prizeDeck: PrizeCard[]
  pot: PrizeCard[]
  players: Record<PlayerRole, MasterPlayerState>
  lastOutcome: RoundOutcome | null
  history: RoundOutcome[]
  rematchRequested: Record<PlayerRole, boolean>
}

export interface PlayerView {
  matchId: string
  role: PlayerRole
  round: number
  totalRounds: number
  phase: RoundPhase
  remainingMs: number
  phaseDurationMs: number
  pot: PrizeCard[]
  potValue: number
  prizeDeckRemaining: number
  myHand: PlayerCard[]
  myDeckCount: number
  myScore: number
  mySelectedCardId: string | null
  mySwapCount: number
  myReady: boolean
  opponentHandCount: number
  opponentDeckCount: number
  opponentScore: number
  opponentHasPlaced: boolean
  opponentSwapCount: number
  opponentReady: boolean
  lastOutcome: RoundOutcome | null
  history: RoundOutcome[]
  myRematchRequested: boolean
  opponentRematchRequested: boolean
}

export type GameAction =
  | { type: 'START_MATCH' }
  | { type: 'SELECT_CARD'; cardId: string }
  | { type: 'READY' }
  | { type: 'REMATCH' }
