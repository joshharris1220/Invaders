import Phaser from 'phaser'
import { BALANCE, COLORS, WORLD } from '../game/config'
import { scoreAttackStage } from '../game/StageManager'
import type { GameOptions, PlayerId, PowerUpType, RunResult, StageDefinition } from '../game/types'
import { StorageService } from '../services/StorageService'
import { AudioManager } from '../services/AudioManager'
import { EffectsManager } from '../systems/EffectsManager'
import { EnemyManager, type Enemy } from '../systems/EnemyManager'
import { InputManager, type AimState } from '../systems/InputManager'
import { PlayerGunController } from '../systems/PlayerGunController'
import { ProjectileManager } from '../systems/ProjectileManager'
import { ScoreManager } from '../systems/ScoreManager'

interface PowerTarget extends Phaser.GameObjects.Container { powerType: PowerUpType; expires: number }
interface BonusUfo extends Phaser.GameObjects.Container { value: number; ownerHit: boolean }
interface ShieldBlock extends Phaser.GameObjects.Rectangle { shieldHealth: number; owner: PlayerId }

export class GameplayScene extends Phaser.Scene {
  private options!: GameOptions
  private stage!: StageDefinition
  private settings = StorageService.settings()
  private inputManager!: InputManager
  private enemies!: EnemyManager
  private projectiles!: ProjectileManager
  private effects!: EffectsManager
  private scores!: ScoreManager
  private guns: PlayerGunController[] = []
  private crosshairs: Phaser.GameObjects.Container[] = []
  private beams: Phaser.GameObjects.Graphics[] = []
  private cannonBodies: Phaser.GameObjects.Container[] = []
  private shieldBlocks: ShieldBlock[] = []
  private powerTargets: PowerTarget[] = []
  private ufos: BonusUfo[] = []
  private activePower = new Map<PlayerId, { type: PowerUpType; until: number }>()
  private scoreTexts: Phaser.GameObjects.Text[] = []
  private integrityTexts: Phaser.GameObjects.Text[] = []
  private heatBars: Phaser.GameObjects.Rectangle[] = []
  private timerText!: Phaser.GameObjects.Text
  private comboText!: Phaser.GameObjects.Text
  private stageText!: Phaser.GameObjects.Text
  private bonusText!: Phaser.GameObjects.Text
  private elapsedMs = 0
  private nextUfo = 0
  private nextGroupSpawn = 0
  private lastBreachDamage = 0
  private killsSincePower = 0
  private powerDrops = 0
  private calloutLockedUntil = 0
  private frenzyCalled = false
  private finished = false
  private paused = false
  private pauseLayer?: Phaser.GameObjects.Container
  private pauseHandler = () => this.togglePause()

  constructor() { super('Gameplay') }

  create(data: { options?: GameOptions }): void {
    this.resetRunState()
    this.options = data.options ?? this.registry.get('gameOptions') ?? { mode: 'score', players: 1, difficulty: 'arcade', startStage: 1 }
    this.stage = scoreAttackStage()
    this.elapsedMs = 0
    this.cameras.main.setBackgroundColor('#02030a')
    this.drawArena()
    this.scores = new ScoreManager(this.options.players)
    this.effects = new EffectsManager(this, this.settings)
    this.inputManager = new InputManager(this, this.settings, this.options.players === 2)
    this.projectiles = new ProjectileManager(this)
    this.enemies = new EnemyManager(this, this.stage, this.options.difficulty)
    this.guns = this.scores.players.map(player => new PlayerGunController(player.id))
    this.makeCannons()
    this.makeShields()
    this.makeCrosshairs()
    this.makeHud()
    this.callout(this.stage.stage ? `STAGE ${this.stage.stage} — ${this.stage.name}` : 'DEFEND THE CANNONS!', '#ffffff')
    AudioManager.announceStart()
    this.nextUfo = this.time.now + 7000
    this.nextGroupSpawn = this.time.now + Phaser.Math.Between(4500, 7500)
    this.time.delayedCall(2000, () => {
      if (!this.finished && this.powerDrops === 0) this.tryDropPower(WORLD.width / 2, 900, true)
    })
    this.time.addEvent({ delay: 14000, loop: true, callback: () => {
      if (!this.finished && !this.powerTargets.some(target => target.active)) this.tryDropPower(Phaser.Math.Between(220, 860), Phaser.Math.Between(720, 1180), true)
    } })
    this.input.keyboard?.on('keydown-ESC', this.pauseHandler)
    this.input.keyboard?.on('keydown-P', this.pauseHandler)
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => this.cleanup())
  }

  private resetRunState(): void {
    this.settings = StorageService.settings()
    this.guns = []
    this.crosshairs = []
    this.beams = []
    this.cannonBodies = []
    this.shieldBlocks = []
    this.powerTargets = []
    this.ufos = []
    this.activePower = new Map()
    this.scoreTexts = []
    this.integrityTexts = []
    this.heatBars = []
    this.nextUfo = 0
    this.nextGroupSpawn = 0
    this.lastBreachDamage = 0
    this.killsSincePower = 0
    this.powerDrops = 0
    this.calloutLockedUntil = 0
    this.frenzyCalled = false
    this.finished = false
    this.paused = false
    this.pauseLayer = undefined
  }

  update(time: number, delta: number): void {
    if (this.finished || this.paused) return
    const clampedDelta = Math.min(delta, 40)
    this.elapsedMs += clampedDelta
    this.inputManager.update(clampedDelta)
    this.guns.forEach(gun => gun.update(clampedDelta))
    this.updateAimVisuals()
    this.processPlayers(time)
    if (time >= this.nextGroupSpawn) this.spawnReinforcementGroup(time)
    const reachedCannons = this.enemies.update(clampedDelta, this.stage)
    if (reachedCannons && time - this.lastBreachDamage >= 1400) this.handleFormationBreach(time)
    this.projectiles.update(clampedDelta, target => this.damageShield(target))
    this.updateUfos(time, clampedDelta)
    this.updatePowers(time)
    this.updateHud()
    AudioManager.beat(this.enemies.frenzy)
    if (this.scores.players.some(player => player.integrity === 1)) AudioManager.lowIntegrity()
    if (this.enemies.frenzy && !this.frenzyCalled) this.enterFrenzy()
    if (!this.enemies.living.length) this.waveCleared()
    if (this.scores.players.every(player => player.integrity <= 0)) this.endRun(false)
  }

  private processPlayers(now: number): void {
    this.inputManager.players.slice(0, this.options.players).forEach((aim, index) => {
      const gun = this.guns[index]
      if (aim.firing && gun.canShoot(now)) this.fire(gun, aim, now)
      if (this.inputManager.consumeSpecial(aim)) this.activateSpecial(gun)
    })
  }

  private fire(gun: PlayerGunController, aim: AimState, now: number): void {
    gun.markShot(now)
    this.scores.shot(gun.id)
    const spread = (gun.heat > 0.65 ? (gun.heat - 0.65) * 82 : 4)
    const targetX = Phaser.Math.Clamp(aim.x + Phaser.Math.FloatBetween(-spread, spread), 15, WORLD.width - 15)
    const targetY = Phaser.Math.Clamp(aim.y + Phaser.Math.FloatBetween(-spread, spread), 80, WORLD.cannonY - 30)
    this.drawShot(gun, targetX, targetY)
    AudioManager.shot(gun.id)
    const power = this.activePower.get(gun.id)
    const shotRadius = BALANCE.player.shotRadius + (power?.type === 'spread' ? 28 : 0)
    const hazard = this.projectiles.targetAt(targetX, targetY, shotRadius)
    if (hazard) {
      const destroyed = this.projectiles.damage(hazard)
      const points = this.scores.hit(gun.id, BALANCE.score.projectile, destroyed, now)
      this.effects.impact(targetX, targetY, gun.color(), 9)
      if (destroyed) this.effects.scoreText(targetX, targetY, `+${points}`, gun.id === 1 ? '#ff6882' : '#65cbff')
      return
    }
    const powerTarget = this.powerTargets.find(target => target.active && Phaser.Math.Distance.Between(target.x, target.y, targetX, targetY) < shotRadius + 35)
    if (powerTarget) { this.collectPower(powerTarget, gun.id); return }
    const ufo = this.ufos.find(target => target.active && Phaser.Math.Distance.Between(target.x, target.y, targetX, targetY) < shotRadius + 48)
    if (ufo) { this.destroyUfo(ufo, gun.id); return }
    const enemy = this.enemies.targetAt(targetX, targetY, shotRadius)
    if (!enemy) { this.scores.miss(); AudioManager.miss(); this.effects.impact(targetX, targetY, gun.color(), 3); return }
    const damage = power?.type === 'pierce' ? 2 : 1
    const killed = this.enemies.damage(enemy, damage)
    const danger = enemy.y > 1200 ? BALANCE.score.dangerMultiplier : 1
    const frenzy = this.enemies.frenzy ? BALANCE.score.frenzyMultiplier : 1
    const surge = power?.type === 'surge' ? 2 : 1
    const points = this.scores.hit(gun.id, Math.round(enemy.points * danger * frenzy * surge), killed, now)
    if (killed || enemy.maxHealth <= 1) AudioManager.hit(); else AudioManager.armorHit()
    this.effects.impact(enemy.x, enemy.y, enemy.enemyColor, killed ? 16 : 7)
    if (killed) {
      AudioManager.explode(this.scores.chain)
      AudioManager.combo(this.scores.chain)
      this.effects.explosion(enemy.x, enemy.y, enemy.enemyColor, this.scores.chain >= 8)
      this.effects.scoreText(enemy.x, enemy.y, `+${points}`, gun.id === 1 ? '#ff6882' : '#65cbff')
      if (enemy.splitDepth > 0) {
        this.enemies.spawnChildren(enemy).forEach(child => this.effects.impact(child.x, child.y, child.enemyColor, 8))
        this.callout(enemy.splitDepth >= 3 ? 'MOTHERSHIP FRACTURE!' : 'SWARM SPLIT!', '#ff4bd8')
      }
      this.tryChain(enemy, gun.id, now)
      this.killsSincePower++
      this.tryDropPower(enemy.x, enemy.y, this.killsSincePower >= 8)
    }
  }

  private drawShot(gun: PlayerGunController, x: number, y: number): void {
    const origin = gun.origin()
    const color = gun.color()
    const tracer = this.add.graphics().setDepth(22).setBlendMode(Phaser.BlendModes.ADD)
    tracer.lineStyle(24, color, 0.07).lineBetween(origin.x, origin.y, x, y)
    tracer.lineStyle(11, color, 0.24).lineBetween(origin.x, origin.y, x, y)
    tracer.lineStyle(3, 0xffffff, 0.96).lineBetween(origin.x, origin.y, x, y)
    const muzzle = this.add.circle(origin.x, origin.y, 24, color, 0.85).setBlendMode(Phaser.BlendModes.ADD).setDepth(23)
    this.tweens.add({ targets: tracer, alpha: 0, duration: 105, onComplete: () => tracer.destroy() })
    this.tweens.add({ targets: muzzle, scale: 2.1, alpha: 0, duration: 120, onComplete: () => muzzle.destroy() })
    this.effects.impact(x, y, color, 5)
    this.cameras.main.shake(28, 0.0007 * this.settings.shake)
  }

  private tryChain(source: Enemy, player: PlayerId, now: number): void {
    const active = this.activePower.get(player)
    if (source.kind !== 'shielded' && active?.type !== 'chain') return
    const radius = active?.type === 'chain' ? 175 : 115
    const neighbors = this.enemies.living.filter(enemy => Phaser.Math.Distance.Between(source.x, source.y, enemy.x, enemy.y) < radius).slice(0, 4)
    neighbors.forEach((enemy, index) => this.time.delayedCall(55 * (index + 1), () => {
      if (!enemy.active) return
      const killed = this.enemies.damage(enemy, 99)
      if (killed) {
        const points = this.scores.hit(player, enemy.points, true, now + index)
        this.effects.explosion(enemy.x, enemy.y, enemy.enemyColor, index === neighbors.length - 1)
        this.effects.scoreText(enemy.x, enemy.y, `CHAIN +${points}`, '#ffe74a')
      }
    }))
  }

  private handleFormationBreach(now: number): void {
    this.lastBreachDamage = now
    const breacher = this.enemies.living.sort((first, second) => second.y - first.y)[0]
    if (!breacher) return
    breacher.setActive(false).setVisible(false)
    this.effects.explosion(breacher.x, WORLD.cannonY - 45, breacher.enemyColor, true)
    this.scores.players.forEach((player, index) => {
      player.integrity = 0
      this.guns[index].disabledUntil = Number.POSITIVE_INFINITY
      this.cannonBodies[index].setAlpha(0.12)
      const origin = this.guns[index].origin()
      this.effects.explosion(origin.x, WORLD.cannonY - 70, this.guns[index].color(), true)
      this.time.delayedCall(90 + index * 70, () => this.effects.explosion(origin.x + Phaser.Math.Between(-90, 90), WORLD.cannonY + Phaser.Math.Between(-80, 40), COLORS.orange, true))
    })
    this.scores.damage()
    this.callout('CANNON DESTROYED!', '#ff4b32')
    AudioManager.warning()
    AudioManager.cannonDamage(true)
    this.cameras.main.flash(this.settings.reducedFlash ? 80 : 240, 255, 35, 18, false)
    this.cameras.main.shake(520, 0.022 * this.settings.shake)
    this.endRun(false)
  }

  private enterFrenzy(): void {
    this.frenzyCalled = true
    const delay = Math.max(0, this.calloutLockedUntil - this.time.now)
    this.time.delayedCall(delay, () => this.callout('FRENZY!', '#ffe74a'))
    AudioManager.frenzy()
    this.effects.pulse(WORLD.width / 2, WORLD.height / 2, COLORS.yellow, 720)
    document.body.classList.add('frenzy')
  }

  private spawnReinforcementGroup(now: number): void {
    const pressure = Math.floor(this.elapsedMs / 30000)
    const minimumDelay = Math.max(2300, 6000 - pressure * 240)
    const maximumDelay = Math.max(3800, 9500 - pressure * 320)
    this.nextGroupSpawn = now + Phaser.Math.Between(minimumDelay, maximumDelay)
    if (this.enemies.living.length >= 95 + pressure * 3) return
    const megaChance = Math.min(0.3, 0.1 + pressure * 0.018)
    if (Math.random() < megaChance) {
      const mega = this.enemies.spawnMega(pressure)
      this.effects.explosion(mega.x, mega.y, mega.enemyColor, true)
      this.effects.pulse(mega.x, mega.y, mega.enemyColor, 250)
      this.callout('COLOSSUS INBOUND!', '#ff8b3d')
      AudioManager.frenzy()
      return
    }
    const group = this.enemies.spawnGroup(Phaser.Math.Between(9 + Math.min(pressure, 8), 15 + Math.min(pressure * 2, 18)), pressure)
    group.forEach((enemy, index) => this.time.delayedCall(index * 45, () => this.effects.impact(enemy.x, enemy.y, enemy.enemyColor, 10)))
    this.callout('ALIEN GROUP INBOUND!', '#ff4bd8')
    AudioManager.reinforcement()
  }

  private detonateBomb(gun: PlayerGunController, x: number, y: number): void {
    const enemies = this.enemies.living.filter(enemy => Phaser.Math.Distance.Between(x, y, enemy.x, enemy.y) < 330)
    enemies.forEach((enemy, index) => {
      if (!this.enemies.damage(enemy, 99)) return
      this.scores.hit(gun.id, enemy.points, true, this.time.now + index)
      if (index < 14) this.time.delayedCall(index * 32, () => this.effects.explosion(enemy.x, enemy.y, enemy.enemyColor, false))
      if (enemy.splitDepth > 0) this.enemies.spawnChildren(enemy)
    })
    this.projectiles.clearNear(x, y, 350)
    this.effects.explosion(x, y, COLORS.orange, true)
    const shockwave = this.add.circle(x, y, 35, COLORS.orange, 0).setStrokeStyle(14, COLORS.yellow, 0.95).setBlendMode(Phaser.BlendModes.ADD).setDepth(40)
    this.tweens.add({ targets: shockwave, radius: 330, alpha: 0, duration: this.settings.reducedMotion ? 120 : 420, ease: 'Cubic.easeOut', onComplete: () => shockwave.destroy() })
    this.cameras.main.flash(this.settings.reducedFlash ? 45 : 110, 255, 170, 45, false)
    this.cameras.main.shake(220, 0.011 * this.settings.shake)
    this.calloutLockedUntil = this.time.now + 850
    this.callout('BOMB BLAST!', '#ff8b3d')
    AudioManager.explode(Math.max(1, enemies.length))
  }

  private cannonSpecialBurst(gun: PlayerGunController, color: number): void {
    const origin = gun.origin()
    const flare = this.add.star(origin.x, origin.y, 10, 24, 58, color, 0.9).setBlendMode(Phaser.BlendModes.ADD).setDepth(35)
    const ring = this.add.circle(origin.x, origin.y, 22, color, 0).setStrokeStyle(10, color, 0.9).setBlendMode(Phaser.BlendModes.ADD).setDepth(34)
    const rays = this.add.graphics().setDepth(33).setBlendMode(Phaser.BlendModes.ADD)
    for (let index = -2; index <= 2; index++) {
      rays.lineStyle(index === 0 ? 8 : 4, index === 0 ? COLORS.white : color, 0.8)
      rays.lineBetween(origin.x, origin.y, origin.x + index * 46, origin.y - 170 - Math.abs(index) * 22)
    }
    this.tweens.add({ targets: flare, scale: 3.4, angle: 90, alpha: 0, duration: 360, onComplete: () => flare.destroy() })
    this.tweens.add({ targets: ring, radius: 120, alpha: 0, duration: 420, onComplete: () => ring.destroy() })
    this.tweens.add({ targets: rays, y: -70, alpha: 0, duration: 420, onComplete: () => rays.destroy() })
    const cannon = this.cannonBodies[gun.id - 1]
    this.tweens.add({ targets: cannon, scaleX: 1.08, scaleY: 0.94, duration: 90, yoyo: true })
    this.cameras.main.shake(100, 0.004 * this.settings.shake)
  }

  private tryDropPower(x: number, y: number, guaranteed = false): void {
    if ((!guaranteed && Math.random() > BALANCE.powerUps.dropChance) || this.powerTargets.filter(target => target.active).length >= 2) return
    const types: PowerUpType[] = ['bomb', 'missiles', 'pierce', 'spread', 'rapid', 'shield', 'freeze', 'repair', 'surge', 'chain']
    const type = this.powerDrops === 0 ? 'bomb' : Phaser.Utils.Array.GetRandom(types)
    const colors: Record<PowerUpType, number> = { bomb: COLORS.orange, missiles: COLORS.yellow, pierce: COLORS.cyan, spread: COLORS.magenta, rapid: COLORS.green, shield: COLORS.blue, freeze: 0x9ceeff, repair: 0xffffff, surge: COLORS.yellow, chain: COLORS.red }
    const icons: Record<PowerUpType, string> = { bomb: 'BO', missiles: 'MI', pierce: 'PL', spread: 'SP', rapid: 'RF', shield: 'SH', freeze: 'FR', repair: 'RE', surge: '2X', chain: 'CH' }
    const frame = this.add.star(0, 0, 8, 48, 60, colors[type], 0.3).setStrokeStyle(5, colors[type], 0.95)
    const icon = this.add.text(0, 0, icons[type], { fontFamily: '"Black Ops One"', fontSize: '24px', color: '#050711' }).setOrigin(0.5)
    const target = this.add.container(x, y, [frame, this.add.circle(0, 0, 43, colors[type], 0.95).setStrokeStyle(5, 0xffffff), icon]).setDepth(18) as PowerTarget
    Object.assign(target, { powerType: type, expires: this.time.now + 6500 })
    this.powerTargets.push(target)
    this.killsSincePower = 0
    this.powerDrops++
    this.tweens.add({ targets: frame, angle: 360, duration: 1800, repeat: -1 })
    this.tweens.add({ targets: target, scale: 1.18, duration: 320, yoyo: true, repeat: -1 })
  }

  private collectPower(target: PowerTarget, player: PlayerId): void {
    target.setActive(false).setVisible(false)
    const type = target.powerType
    const gun = this.guns[player - 1]
    if (type === 'bomb') { this.detonateBomb(gun, target.x, target.y); return }
    if (type === 'repair') this.scores.players[player - 1].integrity = Math.min(3, this.scores.players[player - 1].integrity + 1)
    else if (type === 'freeze') { this.time.timeScale = 0.55; this.activePower.set(player, { type, until: this.time.now + 5000 }) }
    else if (type === 'shield') gun.shieldUntil = this.time.now + BALANCE.powerUps.duration
    else if (type === 'rapid') gun.rapidUntil = this.time.now + BALANCE.powerUps.duration
    else if (type === 'missiles') gun.special = type
    else this.activePower.set(player, { type, until: this.time.now + BALANCE.powerUps.duration })
    this.cannonSpecialBurst(gun, type === 'missiles' ? COLORS.yellow : gun.color())
    this.effects.explosion(target.x, target.y, gun.color(), true)
    this.callout(type === 'missiles' ? 'MISSILES READY!' : `${type.toUpperCase()} ACTIVE!`, player === 1 ? '#ff6882' : '#65cbff')
    AudioManager.power()
  }

  private updatePowers(now: number): void {
    this.powerTargets.forEach(target => { if (target.active && now > target.expires) target.setActive(false).setVisible(false) })
    this.activePower.forEach((power, player) => { if (now > power.until) this.activePower.delete(player) })
    if (this.time.timeScale < 1 && ![...this.activePower.values()].some(power => power.type === 'freeze' && power.until > now)) this.time.timeScale = 1
  }

  private activateSpecial(gun: PlayerGunController): void {
    const special = gun.special
    if (!special) { this.callout('SPECIAL EMPTY', '#8793aa'); return }
    gun.special = undefined
    this.cannonSpecialBurst(gun, COLORS.yellow)
    this.callout('MISSILE BARRAGE!', '#ffe74a')
    const origin = gun.origin()
    this.enemies.living.slice(0, 8).forEach((enemy, index) => this.time.delayedCall(index * 80, () => {
      if (!enemy.active) return
      const trail = this.add.graphics().setDepth(24).setBlendMode(Phaser.BlendModes.ADD)
      trail.lineStyle(12, COLORS.yellow, 0.25).lineBetween(origin.x, origin.y, enemy.x, enemy.y)
      trail.lineStyle(4, COLORS.white, 0.9).lineBetween(origin.x, origin.y, enemy.x, enemy.y)
      this.tweens.add({ targets: trail, alpha: 0, duration: 180, onComplete: () => trail.destroy() })
      if (this.enemies.damage(enemy, 2)) this.scores.hit(gun.id, enemy.points, true, this.time.now)
      this.effects.explosion(enemy.x, enemy.y, COLORS.yellow)
    }))
    AudioManager.power()
  }

  private updateUfos(now: number, delta: number): void {
    if (now >= this.nextUfo) {
      this.spawnUfo()
      this.nextUfo = now + (this.stage.kind === 'ufo' ? Phaser.Math.Between(1100, 1900) : Phaser.Math.Between(7000, 11000))
    }
    this.ufos.forEach(ufo => {
      if (!ufo.active) return
      ufo.x += Number(ufo.getData('speed')) * delta / 1000
      ufo.y += Math.sin(now * 0.008 + ufo.value) * 1.2
      if (ufo.x > WORLD.width + 120) ufo.setActive(false).setVisible(false)
    })
    AudioManager.setBonusShipActive(this.ufos.some(ufo => ufo.active))
  }

  private spawnUfo(): void {
    const golden = Math.random() < 0.12
    const body = this.add.ellipse(0, 0, 110, 42, golden ? COLORS.yellow : COLORS.magenta).setStrokeStyle(6, COLORS.white)
    const dome = this.add.ellipse(0, -22, 52, 34, COLORS.cyan, 0.8)
    const ufo = this.add.container(-100, Phaser.Math.Between(155, 360), [body, dome]).setDepth(15) as BonusUfo
    Object.assign(ufo, { value: golden ? 4000 : BALANCE.score.ufo, ownerHit: false })
    ufo.setData('speed', Phaser.Math.Between(420, 650))
    this.ufos.push(ufo)
    AudioManager.warning()
  }

  private destroyUfo(ufo: BonusUfo, player: PlayerId): void {
    if (!ufo.active) return
    ufo.setActive(false).setVisible(false)
    AudioManager.setBonusShipActive(this.ufos.some(target => target.active))
    const value = this.scores.hit(player, Math.round(ufo.value * this.scores.multiplier), true, this.time.now)
    this.scores.players[player - 1].ufos++
    this.effects.explosion(ufo.x, ufo.y, COLORS.yellow, true)
    this.effects.scoreText(ufo.x, ufo.y, `UFO +${value}`, '#ffe74a')
    if (Math.random() < 0.35) this.tryDropPower(ufo.x, ufo.y, true)
  }

  private waveCleared(): void {
    if (this.finished) return
    this.callout('WAVE CRUSHED!', '#72ff70')
    this.cameras.main.flash(this.settings.reducedFlash ? 35 : 90, 80, 255, 210, false)
    this.effects.pulse(WORLD.width / 2, 760, COLORS.green, 620)
    AudioManager.power()
    this.enemies.destroy()
    this.stage = scoreAttackStage(Math.round((this.stage.speedScale - 1) / 0.18) + 1)
    this.enemies = new EnemyManager(this, this.stage, this.options.difficulty)
    this.frenzyCalled = false
  }

  private endRun(victory: boolean): void {
    if (this.finished) return
    this.finished = true
    AudioManager.setBonusShipActive(false)
    document.body.classList.remove('frenzy')
    const result: RunResult = {
      options: this.options,
      players: this.scores.players.map(player => ({ ...player })),
      teamScore: this.scores.total,
      bonusTarget: BALANCE.score.bonusTarget,
      bonusReached: this.scores.total >= BALANCE.score.bonusTarget,
      stage: this.stage.stage,
      victory,
    }
    this.time.delayedCall(650, () => this.scene.start('Results', { result }))
  }

  private makeCrosshairs(): void {
    this.inputManager.players.slice(0, this.options.players).forEach(player => {
      const color = player.id === 1 ? COLORS.red : COLORS.blue
      const parts: Phaser.GameObjects.GameObject[] = player.id === 1
        ? [this.add.circle(0, 0, 35, color, 0).setStrokeStyle(6, color), this.add.line(0, 0, -55, 0, 55, 0, color).setLineWidth(4), this.add.line(0, 0, 0, -55, 0, 55, color).setLineWidth(4)]
        : [this.add.polygon(0, 0, [-42,0, 0,-42, 42,0, 0,42], color, 0).setStrokeStyle(6, color), this.add.circle(0, 0, 8, color)]
      this.crosshairs.push(this.add.container(player.x, player.y, parts).setDepth(100))
      this.beams.push(this.add.graphics().setDepth(4).setBlendMode(Phaser.BlendModes.ADD))
    })
  }

  private makeShields(): void {
    ;([1, 2] as PlayerId[]).forEach(owner => {
      const centerX = owner === 1 ? 300 : 780
      const color = owner === 1 ? COLORS.red : COLORS.blue
      const glow = this.add.ellipse(centerX, WORLD.shieldY + 4, 330, 155, color, 0.07).setDepth(6).setBlendMode(Phaser.BlendModes.ADD)
      this.tweens.add({ targets: glow, alpha: 0.22, scaleX: 1.08, duration: 850, yoyo: true, repeat: -1 })
      for (let row = 0; row < 4; row++) {
        const columns = row === 0 ? 6 : 8
        for (let column = 0; column < columns; column++) {
          if (row === 3 && column >= 3 && column <= 4) continue
          const offset = (column - (columns - 1) / 2) * 39
          const x = centerX + offset
          const y = WORLD.shieldY - 62 + row * 32 + Math.abs(offset) * 0.12
          const block = this.add.rectangle(x, y, 34, 25, owner === 1 ? 0xb72f58 : 0x237dbc, 0.96)
            .setStrokeStyle(3, row === 0 ? COLORS.white : color, 0.9).setDepth(7) as ShieldBlock
          Object.assign(block, { shieldHealth: row === 0 ? 1 : 2, owner })
          this.shieldBlocks.push(block)
        }
      }
      this.add.text(centerX, WORLD.shieldY + 92, `DEFENSE GRID 0${owner}`, { fontFamily: '"Chakra Petch"', fontSize: '18px', fontStyle: 'bold', color: owner === 1 ? '#ff6882' : '#65cbff', letterSpacing: 3 }).setOrigin(0.5).setDepth(7)
    })
  }

  private updateAimVisuals(): void {
    this.inputManager.players.slice(0, this.options.players).forEach((player, index) => {
      this.crosshairs[index].setPosition(player.x, player.y)
      const origin = this.guns[index].origin()
      const graphics = this.beams[index]
      graphics.clear().lineStyle(player.firing ? 5 : 2, this.guns[index].color(), player.firing ? 0.38 : 0.16).lineBetween(origin.x, origin.y, player.x, player.y)
      this.crosshairs[index].setScale(player.firing ? 0.88 : 1).setAlpha(this.time.now < this.guns[index].disabledUntil ? 0.35 : 1)
    })
  }

  private makeCannons(): void {
    this.scores.players.forEach(player => {
      const x = player.id === 1 ? 165 : 915
      const color = player.id === 1 ? COLORS.red : COLORS.blue
      const floorShadow = this.add.ellipse(0, 64, 300, 72, 0x000000, 0.65)
      const platform = this.add.rectangle(0, 38, 270, 72, 0x10182b).setStrokeStyle(6, 0x52627e)
      const leftFoot = this.add.rectangle(-94, 77, 64, 28, 0x273551).setStrokeStyle(4, color)
      const rightFoot = this.add.rectangle(94, 77, 64, 28, 0x273551).setStrokeStyle(4, color)
      const armor = this.add.polygon(0, 5, [-142,38,-116,-18,-70,-58,70,-58,116,-18,142,38], 0x151f36).setStrokeStyle(7, color)
      const leftPod = this.add.rectangle(-96, -12, 46, 76, 0x263550).setStrokeStyle(5, color)
      const rightPod = this.add.rectangle(96, -12, 46, 76, 0x263550).setStrokeStyle(5, color)
      const turret = this.add.circle(0, -28, 66, 0x202d48).setStrokeStyle(7, color)
      const coreGlow = this.add.circle(0, -28, 40, color, 0.22).setBlendMode(Phaser.BlendModes.ADD)
      const core = this.add.circle(0, -28, 23, color).setStrokeStyle(5, COLORS.white)
      const barrelGlow = this.add.rectangle(0, -105, 74, 150, color, 0.16).setBlendMode(Phaser.BlendModes.ADD)
      const barrel = this.add.rectangle(0, -105, 50, 154, 0x1c2943).setStrokeStyle(6, COLORS.white)
      const barrelChannel = this.add.rectangle(0, -108, 18, 132, color)
      const muzzleGlow = this.add.circle(0, -181, 38, color, 0.2).setBlendMode(Phaser.BlendModes.ADD)
      const muzzle = this.add.rectangle(0, -178, 78, 28, 0x2b3a58).setStrokeStyle(6, color)
      const muzzleCore = this.add.rectangle(0, -178, 34, 14, COLORS.white)
      const lights = [-1, 0, 1].map(position => this.add.circle(position * 42, 42, 8, position === 0 ? COLORS.white : color))
      const cannon = this.add.container(x, WORLD.cannonY, [floorShadow, platform, leftFoot, rightFoot, armor, leftPod, rightPod, turret, coreGlow, core, barrelGlow, barrel, barrelChannel, muzzleGlow, muzzle, muzzleCore, ...lights]).setDepth(8)
      this.tweens.add({ targets: [coreGlow, muzzleGlow], alpha: 0.7, scale: 1.18, duration: 420, yoyo: true, repeat: -1 })
      this.cannonBodies.push(cannon)
    })
  }

  private makeHud(): void {
    this.add.rectangle(WORLD.width / 2, 64, WORLD.width, 128, 0x050711, 0.94).setDepth(70).setStrokeStyle(3, 0x39f6f0, 0.35)
    this.timerText = this.add.text(WORLD.width / 2, 40, '', { fontFamily: '"Black Ops One"', fontSize: '42px', color: '#ffffff' }).setOrigin(0.5, 0).setDepth(75)
    this.stageText = this.add.text(30, 28, '', { fontFamily: '"Chakra Petch"', fontSize: '25px', color: '#8793aa' }).setDepth(75)
    this.comboText = this.add.text(WORLD.width - 30, 28, '', { fontFamily: '"Chakra Petch"', fontSize: '25px', color: '#ffe74a', align: 'right' }).setOrigin(1, 0).setDepth(75)
    this.bonusText = this.add.text(WORLD.width / 2, 117, `BONUS TARGET ${BALANCE.score.bonusTarget.toLocaleString()}`, { fontFamily: '"Chakra Petch"', fontSize: '20px', color: '#ff8b3d' }).setOrigin(0.5, 1).setDepth(75)
    this.scores.players.forEach(player => {
      const left = player.id === 1
      this.scoreTexts.push(this.add.text(left ? 28 : WORLD.width - 28, 185, '', { fontFamily: '"Black Ops One"', fontSize: '34px', color: left ? '#ff6882' : '#65cbff', align: left ? 'left' : 'right' }).setOrigin(left ? 0 : 1, 0).setDepth(75))
      this.integrityTexts.push(this.add.text(left ? 28 : WORLD.width - 28, 235, '', { fontFamily: '"Chakra Petch"', fontSize: '23px', color: '#ffffff' }).setOrigin(left ? 0 : 1, 0).setDepth(75))
      const x = left ? 28 : WORLD.width - 248
      this.add.rectangle(x + 110, 285, 220, 15, 0x11182b).setDepth(75)
      this.heatBars.push(this.add.rectangle(x, 285, 220, 15, left ? COLORS.red : COLORS.blue).setOrigin(0, 0.5).setDepth(76))
    })
  }

  private updateHud(): void {
    const elapsedSeconds = Math.floor(this.elapsedMs / 1000)
    this.timerText.setText(`SURVIVE  ${Math.floor(elapsedSeconds / 60).toString().padStart(2, '0')}:${(elapsedSeconds % 60).toString().padStart(2, '0')}`)
    this.stageText.setText(this.stage.stage ? `STAGE ${this.stage.stage}\n${this.stage.name.toUpperCase()}` : 'SCORE ATTACK')
    this.comboText.setText(`${this.scores.multiplier.toFixed(1)}x\nCHAIN ${this.scores.chain}`)
    this.bonusText.setColor(this.scores.total >= BALANCE.score.bonusTarget ? '#72ff70' : '#ff8b3d').setText(this.scores.total >= BALANCE.score.bonusTarget ? 'INVASION BONUS ACHIEVED' : `BONUS TARGET ${BALANCE.score.bonusTarget.toLocaleString()}`)
    this.scores.players.forEach((player, index) => {
      this.scoreTexts[index].setText(`P${player.id}  ${player.score.toLocaleString()}`)
      const timedPower = this.activePower.get(player.id)
      const special = this.guns[index].special?.toUpperCase() ?? 'EMPTY'
      this.integrityTexts[index].setText(`CANNON ${'◆'.repeat(player.integrity)}${'◇'.repeat(3 - player.integrity)}\nSPECIAL ${special}${timedPower ? `  •  ${timedPower.type.toUpperCase()}` : ''}`)
      this.heatBars[index].width = 220 * this.guns[index].heat
      this.heatBars[index].setFillStyle(this.guns[index].heat > 0.82 ? COLORS.orange : this.guns[index].color())
    })
  }

  private callout(text: string, color: string): void {
    const label = this.add.text(WORLD.width / 2, 830, text, { fontFamily: '"Black Ops One"', fontSize: text.length > 20 ? '46px' : '76px', color, stroke: '#050711', strokeThickness: 12, align: 'center' }).setOrigin(0.5).setDepth(120).setScale(0.5)
    this.tweens.add({ targets: label, scale: 1, duration: 170, yoyo: true, hold: 520, onComplete: () => label.destroy() })
    const blast = this.add.text(WORLD.width / 2, 830, text, { fontFamily: '"Black Ops One"', fontSize: text.length > 20 ? '58px' : '94px', color, stroke: color, strokeThickness: 10 }).setOrigin(0.5).setDepth(118).setAlpha(0.32).setBlendMode(Phaser.BlendModes.ADD)
    this.tweens.add({ targets: blast, scale: 2.8, alpha: 0, duration: this.settings.reducedMotion ? 100 : 390, ease: 'Expo.easeOut', onComplete: () => blast.destroy() })
    this.cameras.main.shake(70, 0.0025 * this.settings.shake)
  }

  private damageShield(id: PlayerId): void {
    const gun = this.guns[id - 1]
    if (gun && this.time.now < gun.shieldUntil) {
      const x = id === 1 ? 300 : 780
      this.effects.pulse(x, WORLD.shieldY - 30, gun.color(), 145)
      AudioManager.shieldHit(false)
      return
    }
    const living = this.shieldBlocks.filter(block => block.owner === id && block.active)
    const impactX = id === 1 ? 300 : 780
    if (!living.length) {
      this.effects.impact(impactX + Phaser.Math.Between(-85, 85), WORLD.shieldY, COLORS.orange, 8)
      AudioManager.shieldHit(true)
      return
    }
    const block = Phaser.Utils.Array.GetRandom(living)
    block.shieldHealth--
    const breaking = block.shieldHealth <= 0
    block.setFillStyle(COLORS.white).setScale(1.25)
    this.effects.impact(block.x, block.y, id === 1 ? COLORS.red : COLORS.blue, breaking ? 18 : 10)
    this.effects.pulse(block.x, block.y, id === 1 ? COLORS.red : COLORS.blue, breaking ? 95 : 55)
    AudioManager.shieldHit(breaking)
    this.cameras.main.shake(breaking ? 90 : 45, (breaking ? 0.0035 : 0.0015) * this.settings.shake)
    if (breaking) {
      this.tweens.add({ targets: block, angle: Phaser.Math.Between(-120, 120), y: block.y + 70, scale: 0.1, alpha: 0, duration: 260, ease: 'Cubic.easeIn', onComplete: () => block.setActive(false).setVisible(false) })
    } else {
      this.tweens.add({ targets: block, scale: 1, duration: 100, onComplete: () => block.setFillStyle(id === 1 ? 0xb72f58 : 0x237dbc) })
    }
  }

  private drawArena(): void {
    const galaxy = this.add.graphics().setDepth(-9).setBlendMode(Phaser.BlendModes.ADD)
    for (let arm = 0; arm < 4; arm++) {
      for (let index = 0; index < 34; index++) {
        const distance = 12 + index * 8
        const angle = arm * Math.PI / 2 + index * 0.19
        const x = 835 + Math.cos(angle) * distance * 1.45
        const y = 520 + Math.sin(angle) * distance * 0.48
        galaxy.fillStyle(index % 7 === 0 ? COLORS.magenta : COLORS.cyan, Math.max(0.015, 0.12 - index * 0.0026))
        galaxy.fillCircle(x, y, Phaser.Math.Between(3, 9))
      }
    }
    const galaxyCore = this.add.ellipse(835, 520, 210, 78, 0xbbeeff, 0.1).setDepth(-10).setBlendMode(Phaser.BlendModes.ADD).setRotation(-0.18)
    if (!this.settings.reducedMotion) this.tweens.add({ targets: [galaxy, galaxyCore], angle: 8, alpha: 0.62, duration: 12000, yoyo: true, repeat: -1, ease: 'Sine.inOut' })

    const planet = this.add.container(165, 1120).setDepth(-8)
    const planetGlow = this.add.circle(0, 0, 176, COLORS.cyan, 0.055).setBlendMode(Phaser.BlendModes.ADD)
    const planetBody = this.add.circle(0, 0, 124, 0x101d48, 0.92).setStrokeStyle(5, 0x496dba, 0.45)
    const planetShade = this.add.ellipse(35, 8, 150, 225, 0x030713, 0.62)
    const storm = this.add.ellipse(-35, -22, 116, 20, COLORS.magenta, 0.18).setRotation(-0.15).setBlendMode(Phaser.BlendModes.ADD)
    const ringBack = this.add.ellipse(0, 0, 390, 75, 0x789cff, 0).setStrokeStyle(12, 0x789cff, 0.18).setRotation(-0.12)
    const ringFront = this.add.arc(0, 0, 196, 8, 172, false, 0x9fc1ff, 0).setStrokeStyle(6, 0x9fc1ff, 0.32).setScale(1, 0.2).setRotation(-0.12)
    planet.add([planetGlow, ringBack, planetBody, storm, planetShade, ringFront])
    if (!this.settings.reducedMotion) this.tweens.add({ targets: planetGlow, scale: 1.22, alpha: 0.75, duration: 3200, yoyo: true, repeat: -1 })

    for (let index = 0; index < 11; index++) {
      const asteroid = this.add.polygon(Phaser.Math.Between(50, 1030), Phaser.Math.Between(250, 1480), [-18,-7,-8,-18,11,-15,21,1,8,16,-13,13], 0x26304a, Phaser.Math.FloatBetween(0.12, 0.3)).setDepth(-5).setScale(Phaser.Math.FloatBetween(0.35, 1.1))
      if (!this.settings.reducedMotion) this.tweens.add({ targets: asteroid, angle: Phaser.Math.Between(90, 240), x: `+=${Phaser.Math.Between(-60, 60)}`, duration: Phaser.Math.Between(9000, 18000), yoyo: true, repeat: -1 })
    }

    const nebulae = [
      { x: 210, y: 470, width: 600, height: 820, color: 0x123c5a, alpha: 0.12 },
      { x: 930, y: 820, width: 520, height: 980, color: 0x5a153f, alpha: 0.1 },
      { x: 440, y: 1320, width: 820, height: 520, color: 0x154b43, alpha: 0.07 },
    ]
    nebulae.forEach((data, index) => {
      const outer = this.add.ellipse(data.x, data.y, data.width, data.height, data.color, data.alpha).setBlendMode(Phaser.BlendModes.ADD).setDepth(-4)
      const inner = this.add.ellipse(data.x + 45, data.y - 25, data.width * 0.56, data.height * 0.62, data.color, data.alpha * 1.5).setBlendMode(Phaser.BlendModes.ADD).setDepth(-3)
      if (!this.settings.reducedMotion) this.tweens.add({ targets: [outer, inner], x: `+=${index % 2 ? -24 : 24}`, alpha: data.alpha * 0.55, duration: 7000 + index * 1800, yoyo: true, repeat: -1, ease: 'Sine.inOut' })
    })

    for (let index = 0; index < 105; index++) {
      const depth = index % 3
      const radius = depth === 0 ? 1 : depth === 1 ? 2 : Phaser.Math.Between(2, 3)
      const tint = index % 13 === 0 ? COLORS.magenta : index % 7 === 0 ? COLORS.cyan : COLORS.white
      const star = this.add.circle(Phaser.Math.Between(18, 1062), Phaser.Math.Between(130, 1630), radius, tint, Phaser.Math.FloatBetween(0.14, depth === 2 ? 0.72 : 0.45)).setDepth(-2 + depth)
      if (!this.settings.reducedMotion) this.tweens.add({ targets: star, alpha: Phaser.Math.FloatBetween(0.05, 0.72), scale: depth === 2 ? 1.5 : 1.15, duration: Phaser.Math.Between(900, 2800), yoyo: true, repeat: -1 })
    }

    for (let index = 0; index < 14; index++) {
      const x = Phaser.Math.Between(50, 1030)
      const streak = this.add.rectangle(x, Phaser.Math.Between(170, 1550), 2, Phaser.Math.Between(20, 55), index % 4 === 0 ? COLORS.cyan : COLORS.white, Phaser.Math.FloatBetween(0.08, 0.28)).setDepth(-1).setBlendMode(Phaser.BlendModes.ADD)
      if (!this.settings.reducedMotion) this.tweens.add({ targets: streak, y: '+=180', alpha: 0, duration: Phaser.Math.Between(2400, 4800), delay: Phaser.Math.Between(0, 2000), repeat: -1 })
    }

    if (!this.settings.reducedMotion) this.time.addEvent({ delay: 3800, loop: true, callback: () => {
      if (this.finished) return
      const comet = this.add.graphics().setDepth(-1).setBlendMode(Phaser.BlendModes.ADD)
      comet.lineStyle(16, COLORS.cyan, 0.06).lineBetween(0, 0, -150, -55)
      comet.lineStyle(4, COLORS.white, 0.55).lineBetween(0, 0, -95, -35)
      comet.fillStyle(COLORS.white, 0.9).fillCircle(0, 0, 5)
      comet.setPosition(Phaser.Math.Between(100, 760), Phaser.Math.Between(180, 700))
      this.tweens.add({ targets: comet, x: '+=520', y: '+=190', alpha: 0, duration: 1100, ease: 'Quad.easeIn', onComplete: () => comet.destroy() })
    } })

    const horizonY = 1575
    const grid = this.add.graphics().setDepth(1).setBlendMode(Phaser.BlendModes.ADD)
    grid.lineStyle(3, COLORS.cyan, 0.12)
    for (let index = 0; index <= 10; index++) {
      const bottomX = index * (WORLD.width / 10)
      const horizonX = WORLD.width / 2 + (bottomX - WORLD.width / 2) * 0.13
      grid.lineBetween(horizonX, horizonY, bottomX, WORLD.height)
    }
    for (let index = 0; index < 8; index++) {
      const ratio = index / 7
      const y = horizonY + Math.pow(ratio, 1.75) * (WORLD.height - horizonY)
      grid.lineBetween(0, y, WORLD.width, y)
    }
    this.add.rectangle(WORLD.width / 2, horizonY, WORLD.width, 4, COLORS.cyan, 0.25).setDepth(2).setBlendMode(Phaser.BlendModes.ADD)
    this.add.rectangle(WORLD.width / 2, WORLD.cannonY + 90, WORLD.width, 300, 0x07101b, 0.78).setDepth(2).setStrokeStyle(5, COLORS.cyan, 0.25)
    this.add.rectangle(10, WORLD.height / 2, 20, WORLD.height, COLORS.red, 0.3).setDepth(60)
    this.add.rectangle(WORLD.width - 10, WORLD.height / 2, 20, WORLD.height, COLORS.blue, 0.3).setDepth(60)
  }

  private togglePause(): void {
    if (this.finished) return
    this.paused = !this.paused
    AudioManager.setBonusShipActive(!this.paused && this.ufos.some(ufo => ufo.active))
    if (!this.paused) { this.pauseLayer?.destroy(); this.pauseLayer = undefined; return }
    const blocker = this.add.rectangle(WORLD.width / 2, WORLD.height / 2, WORLD.width, WORLD.height, 0x02030a, 0.9).setInteractive()
    const title = this.add.text(WORLD.width / 2, 420, 'PAUSED', { fontFamily: '"Black Ops One"', fontSize: '96px', color: '#ffffff' }).setOrigin(0.5)
    const labels = ['RESUME', 'RESTART', 'SETTINGS', 'CONTROLS', 'RETURN TO TITLE']
    const entries = labels.map((label, index) => this.add.text(WORLD.width / 2, 690 + index * 130, label, { fontFamily: '"Chakra Petch"', fontSize: '38px', fontStyle: 'bold', color: '#050711', backgroundColor: index === 0 ? '#ffe74a' : '#dce6ff', padding: { x: 30, y: 14 }, fixedWidth: 550, align: 'center' }).setOrigin(0.5).setInteractive({ useHandCursor: true }))
    const actions = [() => this.togglePause(), () => this.scene.restart({ options: this.options }), () => window.dispatchEvent(new CustomEvent('open-settings')), () => window.dispatchEvent(new CustomEvent('open-controls')), () => this.scene.start('Menu')]
    entries.forEach((entry, index) => entry.on('pointerdown', actions[index]))
    this.pauseLayer = this.add.container(0, 0, [blocker, title, ...entries]).setDepth(200)
  }

  private cleanup(): void {
    document.body.classList.remove('frenzy')
    AudioManager.setBonusShipActive(false)
    window.speechSynthesis?.cancel()
    this.input.keyboard?.off('keydown-ESC', this.pauseHandler)
    this.input.keyboard?.off('keydown-P', this.pauseHandler)
    this.enemies?.destroy()
    this.projectiles?.destroy()
    this.powerTargets.forEach(target => target.destroy())
    this.ufos.forEach(ufo => ufo.destroy())
    this.shieldBlocks.forEach(block => block.destroy())
    this.time.timeScale = 1
  }
}
