import Phaser from 'phaser'
import { BALANCE, COLORS, DIFFICULTY_SCALE, WORLD } from '../game/config'
import type { Difficulty, StageDefinition } from '../game/types'

export interface Enemy extends Phaser.GameObjects.Image {
  health: number
  maxHealth: number
  points: number
  enemyColor: number
  kind: string
  row: number
  column: number
  diving: boolean
  spawned: boolean
  drift: number
  splitDepth: number
}

export class EnemyManager {
  readonly enemies: Enemy[] = []
  direction = 1
  frenzy = false
  initialCount = 0
  private originX = WORLD.width / 2
  private originY = 300
  private movement = 0
  private scene: Phaser.Scene

  constructor(scene: Phaser.Scene, stage: StageDefinition, difficulty: Difficulty) {
    this.scene = scene
    const scale = DIFFICULTY_SCALE[difficulty]
    const spacingX = Math.min(112, 860 / stage.columns)
    const spacingY = 105
    for (let row = 0; row < stage.rows; row++) {
      for (let column = 0; column < stage.columns; column++) {
        const splitter = row === 0 && (stage.stage === 0 || stage.stage > 5) && column % 5 === 2
        const armored = !splitter && row === 0 && stage.stage > 4
        const shielded = row === 1 && stage.stage > 8 && column % 3 === 0
        const kind = splitter ? 'splitter' : armored ? 'armored' : shielded ? 'shielded' : row >= stage.rows - 1 ? 'small' : 'standard'
        const health = Math.max(1, Math.ceil((splitter ? 4 : armored ? 3 : shielded ? 2 : 1) * stage.healthScale * scale.health))
        const color = [COLORS.cyan, COLORS.magenta, COLORS.yellow, COLORS.green, COLORS.orange][row % 5]
        const x = this.originX + (column - (stage.columns - 1) / 2) * spacingX
        const y = this.originY + row * spacingY
        const enemy = scene.add.image(x, y, `enemy-${kind}`).setTint(color).setScale(kind === 'splitter' ? 1.15 : kind === 'small' ? 0.78 : 0.9).setDepth(10) as Enemy
        Object.assign(enemy, { health, maxHealth: health, points: splitter ? 450 : armored ? BALANCE.score.armored : shielded ? BALANCE.score.shielded : kind === 'small' ? BALANCE.score.small : BALANCE.score.standard, enemyColor: color, kind, row, column, diving: false, spawned: false, drift: 0, splitDepth: splitter ? 1 : 0 })
        this.enemies.push(enemy)
      }
    }
    this.initialCount = this.enemies.length
  }

  update(delta: number, stage: StageDefinition): boolean {
    const living = this.living
    if (!living.length) return false
    const lowest = Math.max(...living.map(enemy => enemy.y))
    this.frenzy ||= lowest > BALANCE.frenzy.lowerY || living.length / this.initialCount < BALANCE.frenzy.remainingRatio
    const panic = 1 + (1 - living.length / this.initialCount) * 1.5
    const descentPressure = 1 + Phaser.Math.Clamp((lowest - 500) / 1050, 0, 1) * 1.35
    const speed = BALANCE.formation.baseSpeed * stage.speedScale * panic * descentPressure * (this.frenzy ? BALANCE.formation.frenzyMultiplier : 1)
    this.movement += this.direction * speed * delta / 1000
    const formation = living.filter(enemy => !enemy.diving && !enemy.spawned)
    const edgeControllers = formation.length ? formation : living.filter(enemy => !enemy.diving)
    const left = Math.min(...edgeControllers.map(enemy => enemy.x), WORLD.width / 2)
    const right = Math.max(...edgeControllers.map(enemy => enemy.x), WORLD.width / 2)
    const reachedLeftEdge = this.direction < 0 && left <= BALANCE.formation.edgePadding
    const reachedRightEdge = this.direction > 0 && right >= WORLD.width - BALANCE.formation.edgePadding
    if (reachedLeftEdge || reachedRightEdge) {
      this.direction *= -1
      const descent = BALANCE.formation.descent * (this.frenzy ? 1.3 : 1)
      living.filter(enemy => !enemy.diving).forEach(enemy => { enemy.y += descent })
      this.movement = 0
    }
    living.filter(enemy => !enemy.diving).forEach(enemy => {
      enemy.x += (this.direction * speed * (enemy.spawned ? 1.35 : 1) + enemy.drift) * delta / 1000
      if (enemy.spawned && (enemy.x <= 48 || enemy.x >= WORLD.width - 48)) {
        enemy.x = Phaser.Math.Clamp(enemy.x, 48, WORLD.width - 48)
        enemy.drift *= -1
      }
      enemy.rotation = Math.sin(this.scene.time.now * 0.008 + enemy.column) * (this.frenzy ? 0.08 : 0.025)
    })
    return lowest >= WORLD.cannonY - 100
  }

  targetAt(x: number, y: number, radius: number): Enemy | undefined {
    return this.living.filter(enemy => Phaser.Math.Distance.Between(x, y, enemy.x, enemy.y) <= radius + 38).sort((a, b) => Phaser.Math.Distance.Between(x, y, a.x, a.y) - Phaser.Math.Distance.Between(x, y, b.x, b.y))[0]
  }

  damage(enemy: Enemy, amount: number): boolean {
    enemy.health -= amount
    enemy.setTintFill(COLORS.white)
    this.scene.time.delayedCall(55, () => enemy.active && enemy.clearTint().setTint(enemy.enemyColor))
    if (enemy.health <= 0) { enemy.setActive(false).setVisible(false); return true }
    enemy.setScale(enemy.scaleX * 0.94, enemy.scaleY * 1.06)
    const baseScale = enemy.kind === 'splitter' ? 1.15 : enemy.kind === 'small' ? 0.78 : 0.9
    this.scene.tweens.add({ targets: enemy, scaleX: baseScale, scaleY: baseScale, duration: 80 })
    return false
  }

  spawnChildren(source: Enemy, count = 4): Enemy[] {
    const children: Enemy[] = []
    for (let index = 0; index < count; index++) {
      const angle = Math.PI * 2 * index / count
      const splitDepth = Math.max(0, source.splitDepth - 1)
      const kind = splitDepth > 0 ? 'splitter' : 'small'
      const scale = splitDepth >= 2 ? 1.25 : splitDepth === 1 ? 0.9 : 0.55
      const health = 1
      const enemy = this.scene.add.image(source.x + Math.cos(angle) * 42, source.y + Math.sin(angle) * 32, `enemy-${kind}`).setTint(source.enemyColor).setScale(scale).setDepth(11 + splitDepth) as Enemy
      Object.assign(enemy, { health, maxHealth: health, points: BALANCE.score.small * (splitDepth + 1), enemyColor: source.enemyColor, kind, row: source.row, column: source.column + index * 0.1, diving: false, spawned: true, drift: Math.cos(angle) * (110 + splitDepth * 25), splitDepth })
      this.enemies.push(enemy)
      children.push(enemy)
    }
    this.initialCount += count
    return children
  }

  spawnGroup(count = Phaser.Math.Between(8, 14), difficulty = 0): Enemy[] {
    const group: Enemy[] = []
    const centerX = Phaser.Math.Between(220, WORLD.width - 220)
    const centerY = Phaser.Math.Between(165, 330)
    const color = Phaser.Utils.Array.GetRandom([COLORS.cyan, COLORS.magenta, COLORS.yellow, COLORS.green, COLORS.orange])
    for (let index = 0; index < count; index++) {
      const kind = Math.random() < 0.7 ? 'small' : 'standard'
      const x = centerX + (index - (count - 1) / 2) * 68
      const y = centerY + Math.abs(index - (count - 1) / 2) * 24
      const enemy = this.scene.add.image(x, y, `enemy-${kind}`).setTint(color).setScale(kind === 'small' ? 0.68 : 0.78).setDepth(11) as Enemy
      const health = 1 + (difficulty > 4 && kind === 'standard' ? 1 : 0)
      Object.assign(enemy, { health, maxHealth: health, points: kind === 'small' ? BALANCE.score.small : BALANCE.score.standard, enemyColor: color, kind, row: -1, column: index, diving: false, spawned: true, drift: Phaser.Math.Between(-45, 45), splitDepth: 0 })
      this.enemies.push(enemy)
      group.push(enemy)
    }
    this.initialCount += count
    return group
  }

  spawnMega(difficulty = 0): Enemy {
    const color = Phaser.Utils.Array.GetRandom([COLORS.magenta, COLORS.cyan, COLORS.orange, COLORS.yellow])
    const health = 1
    const enemy = this.scene.add.image(Phaser.Math.Between(220, WORLD.width - 220), Phaser.Math.Between(185, 315), 'enemy-splitter')
      .setTint(color).setScale(2.65).setDepth(14) as Enemy
    Object.assign(enemy, { health, maxHealth: health, points: 1800 + difficulty * 150, enemyColor: color, kind: 'mega-splitter', row: -1, column: Math.random() * 10, diving: false, spawned: true, drift: Phaser.Math.Between(-24, 24), splitDepth: 3 })
    this.enemies.push(enemy)
    this.initialCount++
    return enemy
  }

  randomShooter(): Enemy | undefined { return Phaser.Utils.Array.GetRandom(this.living) }
  get living(): Enemy[] { return this.enemies.filter(enemy => enemy.active) }
  destroy(): void { this.enemies.forEach(enemy => enemy.destroy()); this.enemies.length = 0 }
}
