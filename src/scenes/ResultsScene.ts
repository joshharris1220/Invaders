import Phaser from 'phaser'
import { BALANCE, COLORS, WORLD } from '../game/config'
import type { RunResult } from '../game/types'
import { AudioManager } from '../services/AudioManager'
import { StorageService } from '../services/StorageService'

export class ResultsScene extends Phaser.Scene {
  constructor() { super('Results') }

  create(data: { result: RunResult }): void {
    const result = data.result
    const place = StorageService.addScore(result)
    const settings = StorageService.settings()
    const destroyed = result.players.every(player => player.integrity <= 0)
    const tickets = Math.floor(result.teamScore / 750) + (result.bonusReached ? 25 : 0)
    const rank = this.rankFor(result.teamScore, result.bonusTarget)
    this.cameras.main.setBackgroundColor('#050711')
    this.drawBackdrop()
    document.body.classList.add('results-celebration')
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => document.body.classList.remove('results-celebration'))

    const alert = this.add.text(WORLD.width / 2, 135, destroyed ? 'CANNON DESTROYED' : 'RUN COMPLETE', {
      fontFamily: '"Black Ops One"', fontSize: '68px', color: destroyed ? '#ff365e' : '#ffe74a', stroke: '#050711', strokeThickness: 12,
    }).setOrigin(0.5).setScale(1.8).setAlpha(0)
    this.tweens.add({ targets: alert, alpha: 1, scale: 1, duration: settings.reducedMotion ? 80 : 320, ease: 'Back.easeOut' })
    this.cameras.main.flash(settings.reducedFlash ? 70 : 180, 255, destroyed ? 30 : 220, 20, false)
    AudioManager.warning()

    const scorePanel = this.add.container(0, 0).setAlpha(0)
    scorePanel.add([
      this.add.rectangle(WORLD.width / 2, 390, 860, 330, 0x090f20, 0.95).setStrokeStyle(7, COLORS.cyan, 0.7),
      this.add.text(WORLD.width / 2, 270, 'FINAL SCORE', { fontFamily: '"Chakra Petch"', fontSize: '29px', fontStyle: 'bold', color: '#8793aa', letterSpacing: 6 }).setOrigin(0.5),
    ])
    const scoreText = this.add.text(WORLD.width / 2, 370, '0', { fontFamily: '"Black Ops One"', fontSize: '118px', color: '#39f6f0', stroke: '#051018', strokeThickness: 8 }).setOrigin(0.5)
    scorePanel.add([scoreText, this.add.text(WORLD.width / 2, 485, `HIGH SCORE PLACEMENT  #${place}`, { fontFamily: '"Chakra Petch"', fontSize: '27px', color: place <= 3 ? '#ffe74a' : '#b9c5db' }).setOrigin(0.5)])
    this.time.delayedCall(420, () => { scorePanel.setAlpha(1); this.countNumber(scoreText, result.teamScore, 1250) })

    const targetPanel = this.add.container(0, 0).setAlpha(0)
    const targetColor = result.bonusReached ? COLORS.green : COLORS.magenta
    targetPanel.add([
      this.add.rectangle(WORLD.width / 2, 640, 860, 130, result.bonusReached ? 0x163b2c : 0x251525, 0.95).setStrokeStyle(5, targetColor, 0.8),
      this.add.text(150, 610, result.bonusReached ? 'INVASION BONUS!' : 'BONUS TARGET', { fontFamily: '"Black Ops One"', fontSize: '34px', color: result.bonusReached ? '#72ff70' : '#ff4bd8' }),
      this.add.text(930, 610, `${result.teamScore.toLocaleString()} / ${result.bonusTarget.toLocaleString()}`, { fontFamily: '"Chakra Petch"', fontSize: '28px', color: '#ffffff' }).setOrigin(1, 0),
      this.add.rectangle(150, 674, 780, 14, 0x050711).setOrigin(0, 0.5),
      this.add.rectangle(150, 674, 780 * Math.min(1, result.teamScore / result.bonusTarget), 14, targetColor).setOrigin(0, 0.5),
    ])
    this.time.delayedCall(1650, () => this.reveal(targetPanel, targetColor, result.bonusReached))

    const rankPanel = this.add.container(WORLD.width / 2, 875).setAlpha(0).setScale(0.4)
    const rankDisc = this.add.star(0, 0, 16, 96, 126, rank.color, 0.3).setStrokeStyle(8, rank.color, 0.9)
    rankPanel.add([
      rankDisc,
      this.add.text(0, -8, rank.letter, { fontFamily: '"Black Ops One"', fontSize: '130px', color: rank.hex, stroke: '#050711', strokeThickness: 10 }).setOrigin(0.5),
      this.add.text(0, 112, rank.label, { fontFamily: '"Chakra Petch"', fontSize: '26px', fontStyle: 'bold', color: '#ffffff' }).setOrigin(0.5),
    ])
    this.time.delayedCall(2200, () => {
      rankPanel.setAlpha(1)
      this.tweens.add({ targets: rankPanel, scale: 1, duration: settings.reducedMotion ? 80 : 430, ease: 'Back.easeOut' })
      this.tweens.add({ targets: rankDisc, angle: 22, duration: 1800, yoyo: true, repeat: -1 })
      AudioManager.power()
    })

    const ticketPanel = this.makeTicketPanel(settings.tickets, tickets)
    this.time.delayedCall(2750, () => {
      ticketPanel.setVisible(true).setScale(0.2)
      this.tweens.add({ targets: ticketPanel, scale: 1, duration: settings.reducedMotion ? 80 : 420, ease: 'Back.easeOut' })
      if (settings.tickets) this.countNumber(ticketPanel.getByName('ticket-count') as Phaser.GameObjects.Text, tickets, 950)
      this.launchConfetti(rank.color)
      AudioManager.power()
    })

    const stats = this.makeStats(result)
    this.time.delayedCall(3300, () => this.tweens.add({ targets: stats, alpha: 1, y: '-=24', duration: settings.reducedMotion ? 80 : 360, ease: 'Quad.easeOut' }))
    if (result.teamScore >= BALANCE.score.highScoreThreshold) this.time.delayedCall(4300, () => this.showHighScoreCelebration(result.teamScore))

    const action = this.add.text(WORLD.width / 2, 1770, 'PLAY AGAIN', { fontFamily: '"Black Ops One"', fontSize: '42px', color: '#050711', backgroundColor: '#ffe74a', padding: { x: 42, y: 18 } }).setOrigin(0.5).setAlpha(0)
    const proceed = () => this.scene.start('Menu')
    this.time.delayedCall(4000, () => {
      action.setAlpha(1).setInteractive({ useHandCursor: true }).on('pointerdown', proceed)
      this.tweens.add({ targets: action, scale: 1.06, duration: 500, yoyo: true, repeat: -1 })
      this.input.keyboard?.once('keydown-ENTER', proceed)
    })
    this.time.delayedCall(45000, () => this.scene.start('Attract'))
  }

  private showHighScoreCelebration(finalScore: number): void {
    const settings = StorageService.settings()
    const layer = this.add.container(0, 0).setDepth(220).setAlpha(0)
    const backdrop = this.add.rectangle(WORLD.width / 2, WORLD.height / 2, WORLD.width, WORLD.height, 0x03061a, 0.94)
    const rays = this.add.graphics().setBlendMode(Phaser.BlendModes.ADD)
    const colors = [COLORS.cyan, COLORS.green, COLORS.magenta, COLORS.blue]
    for (let index = 0; index < 20; index++) {
      const angle = Math.PI * 2 * index / 20
      rays.fillStyle(colors[index % colors.length], 0.3)
      rays.fillTriangle(WORLD.width / 2, WORLD.height / 2, WORLD.width / 2 + Math.cos(angle - 0.09) * 1450, WORLD.height / 2 + Math.sin(angle - 0.09) * 1450, WORLD.width / 2 + Math.cos(angle + 0.09) * 1450, WORLD.height / 2 + Math.sin(angle + 0.09) * 1450)
    }
    const topInvaders = Array.from({ length: 7 }, (_, index) => this.add.image(130 + index * 137, 350, index % 2 ? 'enemy-small' : 'enemy-standard').setTint(colors[index % colors.length]).setScale(0.72))
    const bottomInvaders = Array.from({ length: 7 }, (_, index) => this.add.image(130 + index * 137, 1535, index % 2 ? 'enemy-standard' : 'enemy-small').setTint(colors[(index + 2) % colors.length]).setScale(0.65))
    const glow = this.add.text(WORLD.width / 2, 570, 'HIGH SCORE', { fontFamily: '"Black Ops One"', fontSize: '126px', color: '#39f6f0', stroke: '#39f6f0', strokeThickness: 18 }).setOrigin(0.5).setAlpha(0.32).setBlendMode(Phaser.BlendModes.ADD)
    const title = this.add.text(WORLD.width / 2, 570, 'HIGH SCORE', { fontFamily: '"Black Ops One"', fontSize: '118px', color: '#ffffff', stroke: '#081336', strokeThickness: 16 }).setOrigin(0.5)
    const subtitle = this.add.text(WORLD.width / 2, 745, 'INVADER LEGEND', { fontFamily: '"Chakra Petch"', fontSize: '54px', fontStyle: 'bold', color: '#72ff70', letterSpacing: 8 }).setOrigin(0.5)
    const score = this.add.text(WORLD.width / 2, 960, finalScore.toLocaleString(), { fontFamily: '"Black Ops One"', fontSize: '190px', color: '#ffe74a', stroke: '#ff365e', strokeThickness: 15 }).setOrigin(0.5).setScale(0.25)
    const message = this.add.text(WORLD.width / 2, 1165, 'GALACTIC RECORD SHATTERED!', { fontFamily: '"Black Ops One"', fontSize: '45px', color: '#ff4bd8', stroke: '#050711', strokeThickness: 9 }).setOrigin(0.5)
    layer.add([backdrop, rays, ...topInvaders, ...bottomInvaders, glow, title, subtitle, score, message])
    this.tweens.add({ targets: layer, alpha: 1, duration: settings.reducedFlash ? 80 : 170 })
    this.tweens.add({ targets: rays, angle: 24, duration: 1600, ease: 'Cubic.easeOut' })
    this.tweens.add({ targets: glow, scale: 1.35, alpha: 0, duration: 520, yoyo: true, repeat: 3 })
    this.tweens.add({ targets: score, scale: 1, angle: 360, duration: settings.reducedMotion ? 100 : 620, ease: 'Back.easeOut' })
    this.tweens.add({ targets: [...topInvaders, ...bottomInvaders], y: '-=26', duration: 190, yoyo: true, repeat: 7, stagger: 45 })
    this.launchConfetti(COLORS.cyan)
    this.cameras.main.flash(settings.reducedFlash ? 45 : 170, 100, 255, 225, false)
    this.cameras.main.shake(520, 0.012 * settings.shake)
    AudioManager.highScore()
    AudioManager.victorySong()
    this.time.delayedCall(3600, () => this.tweens.add({ targets: layer, alpha: 0, duration: 420, onComplete: () => layer.destroy() }))
  }

  private drawBackdrop(): void {
    for (let index = 0; index < 55; index++) this.add.circle(Phaser.Math.Between(20, 1060), Phaser.Math.Between(20, 1890), Phaser.Math.Between(1, 3), index % 6 ? COLORS.white : COLORS.cyan, Phaser.Math.FloatBetween(0.12, 0.5))
    const rays = this.add.graphics().setBlendMode(Phaser.BlendModes.ADD).setDepth(0)
    for (let index = 0; index < 18; index++) {
      const angle = Math.PI * 2 * index / 18
      rays.fillStyle(index % 2 ? COLORS.magenta : COLORS.cyan, 0.035)
      rays.fillTriangle(WORLD.width / 2, 880, WORLD.width / 2 + Math.cos(angle - 0.055) * 1250, 880 + Math.sin(angle - 0.055) * 1250, WORLD.width / 2 + Math.cos(angle + 0.055) * 1250, 880 + Math.sin(angle + 0.055) * 1250)
    }
    this.tweens.add({ targets: rays, angle: 12, duration: 9000, yoyo: true, repeat: -1 })
  }

  private countNumber(text: Phaser.GameObjects.Text, target: number, duration: number): void {
    const counter = { value: 0 }
    this.tweens.add({ targets: counter, value: target, duration, ease: 'Cubic.easeOut', onUpdate: () => text.setText(Math.floor(counter.value).toLocaleString()), onComplete: () => text.setText(target.toLocaleString()) })
  }

  private reveal(panel: Phaser.GameObjects.Container, color: number, flash: boolean): void {
    panel.setAlpha(1).setScale(0.75)
    this.tweens.add({ targets: panel, scale: 1, duration: 300, ease: 'Back.easeOut' })
    if (flash) this.cameras.main.flash(StorageService.settings().reducedFlash ? 50 : 120, (color >> 16) & 255, (color >> 8) & 255, color & 255, false)
    AudioManager.hit()
  }

  private makeTicketPanel(enabled: boolean, tickets: number): Phaser.GameObjects.Container {
    const panel = this.add.container(WORLD.width / 2, 1130).setVisible(false)
    const holes = Array.from({ length: 12 }, (_, index) => this.add.circle(-330 + index * 60, -82, 8, 0x050711))
    const bottomHoles = Array.from({ length: 12 }, (_, index) => this.add.circle(-330 + index * 60, 82, 8, 0x050711))
    const count = this.add.text(310, -54, enabled ? '0' : '✓', { fontFamily: '"Black Ops One"', fontSize: '78px', color: '#ff365e' }).setOrigin(1, 0).setName('ticket-count')
    return panel.add([
      this.add.rectangle(0, 0, 730, 175, 0xffd94a).setStrokeStyle(8, COLORS.white), ...holes, ...bottomHoles,
      this.add.text(-310, -42, enabled ? 'ARCADE TICKET PAYOUT' : 'ARCADE SCORE BANKED', { fontFamily: '"Black Ops One"', fontSize: '31px', color: '#181004' }),
      count,
      this.add.text(-310, 35, enabled ? `SCORE CONVERSION  •  BONUS +${tickets >= 25 ? 25 : 0}` : 'SIMULATED TICKET DISPLAY DISABLED', { fontFamily: '"Chakra Petch"', fontSize: '22px', fontStyle: 'bold', color: '#4b3300' }),
    ])
  }

  private makeStats(result: RunResult): Phaser.GameObjects.Container {
    const panel = this.add.container(0, 1375).setAlpha(0)
    result.players.forEach((player, index) => {
      const x = result.players.length === 1 ? WORLD.width / 2 : index === 0 ? 295 : 785
      const width = result.players.length === 1 ? 820 : 440
      const offset = result.players.length === 1 ? 330 : 175
      const color = player.id === 1 ? COLORS.red : COLORS.blue
      const accuracy = player.shots ? Math.round(player.hits / player.shots * 100) : 0
      panel.add([
        this.add.rectangle(x, 0, width, 280, 0x090f20, 0.94).setStrokeStyle(5, color, 0.75),
        this.add.text(x, -104, `PLAYER ${player.id}`, { fontFamily: '"Black Ops One"', fontSize: '32px', color: player.id === 1 ? '#ff6882' : '#65cbff' }).setOrigin(0.5),
        this.add.text(x - offset, -50, 'SCORE\nACCURACY\nINVADERS\nLARGEST CHAIN\nCANNON', { fontFamily: '"Chakra Petch"', fontSize: '22px', color: '#8793aa', lineSpacing: 7 }),
        this.add.text(x + offset, -50, `${player.score.toLocaleString()}\n${accuracy}%\n${player.kills}\n${player.largestChain}\n${player.integrity}/3`, { fontFamily: '"Chakra Petch"', fontSize: '22px', color: '#ffffff', align: 'right', lineSpacing: 7 }).setOrigin(1, 0),
      ])
    })
    return panel
  }

  private launchConfetti(color: number): void {
    const settings = StorageService.settings()
    const emitter = this.add.particles(WORLD.width / 2, -20, 'spark', {
      speedX: { min: -420, max: 420 }, speedY: { min: 180, max: 520 }, gravityY: 220, lifespan: 2600,
      tint: [color, COLORS.yellow, COLORS.cyan, COLORS.magenta, COLORS.white], rotate: { min: 0, max: 360 }, scale: { min: 0.7, max: 1.8 },
      quantity: Math.max(2, Math.round(8 * settings.particles)), frequency: 45, maxParticles: Math.round(140 * settings.particles),
    }).setDepth(100)
    this.time.delayedCall(settings.reducedMotion ? 150 : 1000, () => emitter.stop())
    this.time.delayedCall(3600, () => emitter.destroy())
  }

  private rankFor(score: number, target: number): { letter: string; label: string; color: number; hex: string } {
    if (score >= target * 1.35) return { letter: 'S', label: 'FRENZY MASTER', color: COLORS.yellow, hex: '#ffe74a' }
    if (score >= target) return { letter: 'A', label: 'BONUS DEFENDER', color: COLORS.green, hex: '#72ff70' }
    if (score >= target * 0.65) return { letter: 'B', label: 'FRONTLINE ACE', color: COLORS.cyan, hex: '#39f6f0' }
    return { letter: 'C', label: 'KEEP FIRING', color: COLORS.magenta, hex: '#ff4bd8' }
  }
}
