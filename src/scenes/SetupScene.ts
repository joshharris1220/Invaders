import Phaser from 'phaser'
import { WORLD } from '../game/config'
import type { Difficulty, GameOptions } from '../game/types'

export class SetupScene extends Phaser.Scene {
  private options: GameOptions = { mode: 'score', players: 1, difficulty: 'arcade', startStage: 1 }
  private row = 0
  private values: Phaser.GameObjects.Text[] = []
  private selectPrevious = () => { this.row = Phaser.Math.Wrap(this.row - 1, 0, this.values.length); this.render() }
  private selectNext = () => { this.row = Phaser.Math.Wrap(this.row + 1, 0, this.values.length); this.render() }
  private changePrevious = () => this.change(-1)
  private changeNext = () => this.change(1)
  private confirmSelection = () => this.confirm()
  private returnToMenu = () => this.scene.start('Menu')
  constructor() { super('Setup') }

  create(): void {
    this.row = 0
    this.values = []
    this.options = { mode: 'score', players: 1, difficulty: 'arcade', startStage: 1 }
    this.cameras.main.setBackgroundColor('#050711')
    this.add.text(WORLD.width / 2, 170, 'PLAYER SETUP', { fontFamily: '"Black Ops One"', fontSize: '86px', color: '#ffffff' }).setOrigin(0.5)
    const labels = ['PLAYERS', 'DIFFICULTY', 'CALIBRATE', 'DEPLOY']
    labels.forEach((label, index) => {
      this.add.text(170, 590 + index * 190, label, { fontFamily: '"Chakra Petch"', fontSize: '32px', fontStyle: 'bold', color: '#8793aa' }).setOrigin(0, 0.5)
      const value = this.add.text(900, 590 + index * 190, '', { fontFamily: '"Black Ops One"', fontSize: '38px', color: '#ffffff', backgroundColor: '#12192d', padding: { x: 24, y: 16 }, fixedWidth: 470, align: 'center' }).setOrigin(1, 0.5).setInteractive({ useHandCursor: true })
      value.on('pointerover', () => { this.row = index; this.render() })
      value.on('pointerdown', () => { this.row = index; this.confirm() })
      this.values.push(value)
    })
    this.add.text(WORLD.width / 2, 1600, 'POINT AND CLICK TO CONFIGURE  •  ESC BACK', { fontFamily: '"Chakra Petch"', fontSize: '25px', color: '#8793aa' }).setOrigin(0.5)
    this.input.keyboard?.on('keydown-UP', this.selectPrevious)
    this.input.keyboard?.on('keydown-DOWN', this.selectNext)
    this.input.keyboard?.on('keydown-LEFT', this.changePrevious)
    this.input.keyboard?.on('keydown-RIGHT', this.changeNext)
    this.input.keyboard?.on('keydown-ENTER', this.confirmSelection)
    this.input.keyboard?.on('keydown-ESC', this.returnToMenu)
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.input.keyboard?.off('keydown-UP', this.selectPrevious)
      this.input.keyboard?.off('keydown-DOWN', this.selectNext)
      this.input.keyboard?.off('keydown-LEFT', this.changePrevious)
      this.input.keyboard?.off('keydown-RIGHT', this.changeNext)
      this.input.keyboard?.off('keydown-ENTER', this.confirmSelection)
      this.input.keyboard?.off('keydown-ESC', this.returnToMenu)
    })
    this.render()
  }

  private change(direction: number): void {
    if (this.row === 0) this.options.players = this.options.players === 1 ? 2 : 1
    if (this.row === 1) {
      const difficulties: Difficulty[] = ['rookie', 'arcade', 'expert']
      this.options.difficulty = difficulties[Phaser.Math.Wrap(difficulties.indexOf(this.options.difficulty) + direction, 0, difficulties.length)]
    }
    this.render()
  }

  private confirm(): void {
    if (this.row < 2) { this.change(1); return }
    if (this.row === 2) { window.dispatchEvent(new CustomEvent('open-controls')); return }
    this.registry.set('gameOptions', { ...this.options })
    this.scene.start('Gameplay', { options: { ...this.options } })
  }

  private render(): void {
    const values = [`${this.options.players} PLAYER${this.options.players === 2 ? 'S' : ''}`, this.options.difficulty.toUpperCase(), 'CROSSHAIRS', 'START SCORE ATTACK']
    this.values.forEach((value, index) => value.setText(values[index]).setStyle({ color: index === this.row ? '#050711' : '#ffffff', backgroundColor: index === this.row ? '#39f6f0' : '#12192d' }))
  }
}