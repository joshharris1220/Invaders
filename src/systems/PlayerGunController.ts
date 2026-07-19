import Phaser from 'phaser'
import { BALANCE, COLORS, WORLD } from '../game/config'
import type { PlayerId } from '../game/types'

export class PlayerGunController {
  readonly id: PlayerId
  heat = 0
  lastShot = 0
  disabledUntil = 0
  rapidUntil = 0
  shieldUntil = 0
  special?: 'missiles'
  private cannonX: number

  constructor(id: PlayerId) { this.id = id; this.cannonX = id === 1 ? 165 : 915 }

  update(delta: number): void { this.heat = Math.max(0, this.heat - BALANCE.player.coolPerSecond * delta / 1000) }

  canShoot(now: number): boolean {
    const interval = now < this.rapidUntil ? BALANCE.player.rapidInterval : BALANCE.player.fireInterval
    const heatPenalty = this.heat > 0.82 ? 1.65 : 1
    return now >= this.disabledUntil && now - this.lastShot >= interval * heatPenalty
  }

  markShot(now: number): void { this.lastShot = now; this.heat = Math.min(1, this.heat + BALANCE.player.heatPerShot) }
  origin(): Phaser.Math.Vector2 { return new Phaser.Math.Vector2(this.cannonX, WORLD.cannonY - 170) }
  color(): number { return this.id === 1 ? COLORS.red : COLORS.blue }
}
