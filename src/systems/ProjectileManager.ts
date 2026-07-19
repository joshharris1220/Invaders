import Phaser from 'phaser'
import { BALANCE, COLORS, WORLD } from '../game/config'
import type { PlayerId } from '../game/types'
import type { Enemy } from './EnemyManager'
import { AudioManager } from '../services/AudioManager'

interface Hazard extends Phaser.GameObjects.Container {
  velocityX: number
  velocityY: number
  health: number
  hazardKind: 'bolt' | 'bomb' | 'missile'
  target: PlayerId
  lastTrail: number
}

export class ProjectileManager {
  readonly hazards: Hazard[] = []
  private lastFire = 0
  private cap = 45
  private scene: Phaser.Scene

  constructor(scene: Phaser.Scene) { this.scene = scene }

  spawn(enemy: Enemy, target: PlayerId, frenzy: boolean): void {
    if (this.hazards.filter(hazard => hazard.active).length >= this.cap) return
    const roll = Math.random()
    const kind: Hazard['hazardKind'] = roll < 0.14 ? 'missile' : roll < 0.34 ? 'bomb' : 'bolt'
    const targetX = target === 1 ? 300 : 780
    const speed = kind === 'missile' ? BALANCE.enemies.missileSpeed : kind === 'bomb' ? BALANCE.enemies.bombSpeed : BALANCE.enemies.boltSpeed
    const angle = Phaser.Math.Angle.Between(enemy.x, enemy.y, targetX, WORLD.shieldY)
    const color = kind === 'missile' ? COLORS.orange : kind === 'bomb' ? COLORS.yellow : COLORS.magenta
    const glow = this.scene.add.circle(0, 0, kind === 'bomb' ? 18 : 10, color, 0.35)
    const core = this.scene.add.rectangle(0, 0, kind === 'bomb' ? 24 : 12, kind === 'missile' ? 50 : 30, color).setStrokeStyle(4, COLORS.white, 0.9)
    const hazard = this.scene.add.container(enemy.x, enemy.y, [glow, core]).setDepth(16) as Hazard
    Object.assign(hazard, { velocityX: Math.cos(angle) * speed * (frenzy ? 1.12 : 1), velocityY: Math.sin(angle) * speed * (frenzy ? 1.12 : 1), health: kind === 'bomb' ? 2 : 1, hazardKind: kind, target, lastTrail: 0 })
    this.hazards.push(hazard)
    AudioManager.enemyShot(kind)
  }

  canFire(now: number, interval: number): boolean {
    if (now - this.lastFire < interval) return false
    this.lastFire = now
    return true
  }

  update(delta: number, onDamage: (target: PlayerId) => void): void {
    for (const hazard of this.hazards) {
      if (!hazard.active) continue
      hazard.x += hazard.velocityX * delta / 1000
      hazard.y += hazard.velocityY * delta / 1000
      if (this.scene.time.now - hazard.lastTrail > 42) {
        hazard.lastTrail = this.scene.time.now
        const color = hazard.hazardKind === 'missile' ? COLORS.orange : hazard.hazardKind === 'bomb' ? COLORS.yellow : COLORS.magenta
        const trail = this.scene.add.circle(hazard.x, hazard.y, hazard.hazardKind === 'bomb' ? 12 : 7, color, 0.45).setDepth(14).setBlendMode(Phaser.BlendModes.ADD)
        this.scene.tweens.add({ targets: trail, scale: 0.15, alpha: 0, duration: 210, onComplete: () => trail.destroy() })
      }
      if (hazard.hazardKind === 'missile') hazard.rotation = Math.atan2(hazard.velocityY, hazard.velocityX) - Math.PI / 2
      if (hazard.y >= WORLD.shieldY) { hazard.setActive(false).setVisible(false); onDamage(hazard.target) }
      else if (hazard.y > WORLD.height + 80 || hazard.x < -80 || hazard.x > WORLD.width + 80) hazard.setActive(false).setVisible(false)
    }
    if (this.hazards.length > this.cap * 2) {
      const inactive = this.hazards.filter(hazard => !hazard.active)
      inactive.slice(0, inactive.length - this.cap).forEach(hazard => {
        hazard.destroy()
        this.hazards.splice(this.hazards.indexOf(hazard), 1)
      })
    }
  }

  targetAt(x: number, y: number, radius: number): Hazard | undefined {
    return this.hazards.find(hazard => hazard.active && Phaser.Math.Distance.Between(x, y, hazard.x, hazard.y) < radius + 20)
  }

  damage(hazard: Hazard): boolean {
    hazard.health--
    if (hazard.health <= 0) { hazard.setActive(false).setVisible(false); return true }
    return false
  }

  clearNear(x: number, y: number, radius: number): number {
    let count = 0
    this.hazards.forEach(hazard => { if (hazard.active && Phaser.Math.Distance.Between(x, y, hazard.x, hazard.y) < radius) { hazard.setActive(false).setVisible(false); count++ } })
    return count
  }

  destroy(): void { this.hazards.forEach(hazard => hazard.destroy()); this.hazards.length = 0 }
}
