/**
 * Subtle synthesized Web Audio cues (zero external asset files).
 * Gracefully no-ops in non-browser or muted environments.
 */
class SoundEngine {
  private ctx: AudioContext | null = null
  public muted = false

  private getContext(): AudioContext | null {
    if (this.muted || typeof window === 'undefined') return null
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
      if (!AudioCtx) return null
      this.ctx = new AudioCtx()
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume()
    }
    return this.ctx
  }

  private tone(
    freq: number,
    durationSec: number,
    type: OscillatorType = 'triangle',
    gainPeak = 0.08,
    endFreq?: number,
    delaySec = 0,
  ) {
    const ctx = this.getContext()
    if (!ctx) return
    const now = ctx.currentTime + delaySec
    const osc = ctx.createOscillator()
    const gain = ctx.createGain()
    osc.type = type
    osc.frequency.setValueAtTime(freq, now)
    if (endFreq !== undefined) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), now + durationSec)
    }
    gain.gain.setValueAtTime(0.0001, now)
    gain.gain.linearRampToValueAtTime(gainPeak, now + 0.01)
    gain.gain.exponentialRampToValueAtTime(0.0001, now + durationSec)
    osc.connect(gain)
    gain.connect(ctx.destination)
    osc.start(now)
    osc.stop(now + durationSec + 0.02)
  }

  playCardDrop() {
    this.tone(240, 0.07, 'triangle', 0.09, 140)
  }

  playSwapTick() {
    this.tone(520, 0.055, 'sine', 0.06, 680)
  }

  playFlinchLock() {
    // Tense double heartbeat thump
    this.tone(110, 0.14, 'sine', 0.13, 68, 0)
    this.tone(128, 0.14, 'sine', 0.11, 74, 0.18)
  }

  playFlip() {
    this.tone(360, 0.08, 'triangle', 0.08, 540)
  }

  playWinPot() {
    this.tone(523.25, 0.14, 'sine', 0.07, undefined, 0)
    this.tone(659.25, 0.18, 'sine', 0.08, undefined, 0.08)
  }

  playCurseHit() {
    this.tone(220, 0.18, 'sawtooth', 0.045, 145, 0)
    this.tone(165, 0.22, 'triangle', 0.06, 110, 0.09)
  }

  playRollover() {
    this.tone(392, 0.12, 'sine', 0.06, 392, 0)
    this.tone(440, 0.14, 'sine', 0.05, 440, 0.09)
  }
}

export const sound = new SoundEngine()
