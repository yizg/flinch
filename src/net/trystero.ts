import { joinRoom, type Room } from 'trystero'
import type { GameAction, PlayerRole, PlayerView } from '../game/types'

const APP_ID = 'flinch-p2p-card-game-v1'
const CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'

export function generateRoomCode(length = 4): string {
  let out = ''
  for (let i = 0; i < length; i++) {
    out += CODE_ALPHABET[Math.floor(Math.random() * CODE_ALPHABET.length)]
  }
  return out
}

export function normalizeRoomCode(raw: string): string {
  return raw
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, 8)
}

export function getRoomCodeFromUrl(): string | null {
  if (typeof window === 'undefined') return null
  const params = new URLSearchParams(window.location.search)
  const raw = params.get('room')
  if (!raw) return null
  const normalized = normalizeRoomCode(raw)
  return normalized.length >= 3 ? normalized : null
}

export function buildInviteUrl(roomCode: string): string {
  if (typeof window === 'undefined') return `?room=${roomCode}`
  const url = new URL(window.location.href)
  url.searchParams.set('room', normalizeRoomCode(roomCode))
  return url.toString()
}

export function updateUrlRoomParam(roomCode: string | null): void {
  if (typeof window === 'undefined') return
  const url = new URL(window.location.href)
  if (roomCode) {
    url.searchParams.set('room', normalizeRoomCode(roomCode))
  } else {
    url.searchParams.delete('room')
  }
  window.history.replaceState({}, '', url.toString())
}

interface HelloPayload {
  role: PlayerRole
}

export interface PeerSessionCallbacks {
  onPeerConnected: (peerId: string) => void
  onPeerDisconnected: (peerId: string) => void
  onView?: (view: PlayerView) => void
  onAction?: (action: GameAction, peerId: string) => void
  onError?: (message: string) => void
}

export interface PeerSession {
  roomCode: string
  role: PlayerRole
  sendView: (view: PlayerView, targetPeerId?: string) => void
  sendAction: (action: GameAction) => void
  leave: () => Promise<void>
}

export function connectRoom(
  roomCode: string,
  role: PlayerRole,
  callbacks: PeerSessionCallbacks,
): PeerSession {
  const normalized = normalizeRoomCode(roomCode)
  const room: Room = joinRoom(
    {
      appId: APP_ID,
      maxUsers: 2,
      identity: 'none',
    },
    `flinch-room-${normalized}`,
  )

  const helloAction = room.makeAction<HelloPayload>('hello')
  const viewAction = room.makeAction<PlayerView>('view')
  const intentAction = room.makeAction<GameAction>('intent')

  let remotePeerId: string | null = null
  let connected = false

  const markConnected = (peerId: string) => {
    remotePeerId = peerId
    if (!connected) {
      connected = true
      callbacks.onPeerConnected(peerId)
    }
  }

  room.onPeerJoin(({ peerId }) => {
    remotePeerId = peerId
    void helloAction.send({ role }, { target: peerId }).catch(() => {})
    markConnected(peerId)
  })

  room.onPeerLeave(({ peerId }) => {
    if (peerId === remotePeerId || remotePeerId === null) {
      remotePeerId = null
      connected = false
      callbacks.onPeerDisconnected(peerId)
    }
  })

  room.onError((err) => {
    if (err.code === 'room-full') {
      callbacks.onError?.('This room already has 2 players.')
    } else if (err.code === 'relay-failed') {
      callbacks.onError?.('Signaling relay unreachable. Check your connection and retry.')
    } else if (err.code === 'peer-connect-failed') {
      callbacks.onError?.('Could not establish direct WebRTC connection with peer.')
    }
  })

  helloAction.onMessage((payload, { peerId }) => {
    if (payload.role !== role) {
      markConnected(peerId)
    }
  })

  viewAction.onMessage((view) => {
    if (role === 'guest') {
      callbacks.onView?.(view)
    }
  })

  intentAction.onMessage((action, { peerId }) => {
    if (role === 'host') {
      callbacks.onAction?.(action, peerId)
    }
  })

  return {
    roomCode: normalized,
    role,
    sendView(view: PlayerView, targetPeerId?: string) {
      const target = targetPeerId ?? remotePeerId
      if (!target) return
      void viewAction.send(view, { target }).catch(() => {})
    },
    sendAction(action: GameAction) {
      if (!remotePeerId) return
      void intentAction.send(action, { target: remotePeerId }).catch(() => {})
    },
    async leave() {
      remotePeerId = null
      connected = false
      try {
        await room.leave()
      } catch {
        // Ignore teardown errors when leaving room
      }
    },
  }
}
