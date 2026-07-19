import type { PlayerId, PlayerStats } from '../game/types'

export class ScoreManager {
  readonly players: PlayerStats[]
  multiplier = 1
  chain = 0
  private misses = 0
  private lastHit = 0

  constructor(playerCount: 1 | 2) {
    this.players = Array.from({ length: playerCount }, (_, index) => ({
      id: (index + 1) as PlayerId, score: 0, shots: 0, hits: 0, kills: 0, ufos: 0, largestChain: 0, integrity: 3,
    }))
  }

  shot(id: PlayerId): void { this.players[id - 1].shots++ }

  hit(id: PlayerId, points: number, killed: boolean, now: number): number {
    const player = this.players[id - 1]
    player.hits++
    this.misses = 0
    if (now - this.lastHit < 800) this.chain++
    else this.chain = 1
    this.lastHit = now
    this.multiplier = Math.min(8, 1 + Math.floor(this.chain / 5) * 0.5)
    if (killed) player.kills++
    player.largestChain = Math.max(player.largestChain, this.chain)
    const awarded = Math.round(points * this.multiplier)
    player.score += awarded
    return awarded
  }

  miss(): void {
    this.misses++
    if (this.misses >= 5) { this.multiplier = Math.max(1, this.multiplier - 0.25); this.misses = 0 }
  }

  damage(): void { this.chain = 0; this.multiplier = 1 }
  get total(): number { return this.players.reduce((total, player) => total + player.score, 0) }
}