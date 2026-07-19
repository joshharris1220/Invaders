import Phaser from 'phaser'
import { AudioManager } from '../services/AudioManager'
import { WORLD } from '../game/config'

export class MenuScene extends Phaser.Scene {
  private selection = 0
  private items: Phaser.GameObjects.Text[] = []
  private selectPrevious = () => { this.selection = Phaser.Math.Wrap(this.selection - 1, 0, this.items.length); this.updateSelection() }
  private selectNext = () => { this.selection = Phaser.Math.Wrap(this.selection + 1, 0, this.items.length); this.updateSelection() }
  private confirmSelection = () => this.activate()
  constructor() { super('Menu') }

  create(): void {
    this.selection = 0
    this.items = []
    this.cameras.main.setBackgroundColor('#050711')
    this.add.rectangle(WORLD.width / 2, WORLD.height / 2, 910, 1600, 0x090d1d).setStrokeStyle(6, 0x39f6f0, 0.45)
    this.add.text(WORLD.width / 2, 220, 'INVADER FRENZY', { fontFamily: '"Black Ops One"', fontSize: '108px', color: '#ffe74a', stroke: '#ff365e', strokeThickness: 8 }).setOrigin(0.5)
    this.add.text(WORLD.width / 2, 340, 'HOME ARCADE EDITION', { fontFamily: '"Chakra Petch"', fontSize: '28px', color: '#39f6f0', letterSpacing: 7 }).setOrigin(0.5)
    const entries = ['PLAY', 'SETTINGS', 'CONTROLS', 'RETURN TO ATTRACT']
    this.items = entries.map((entry, index) => this.add.text(WORLD.width / 2, 700 + index * 145, entry, { fontFamily: '"Black Ops One"', fontSize: '52px', color: '#dce6ff', backgroundColor: '#12192d', padding: { x: 40, y: 20 }, fixedWidth: 640, align: 'center' }).setOrigin(0.5).setInteractive({ useHandCursor: true }).on('pointerdown', () => { this.selection = index; this.activate() }))
    this.add.text(WORLD.width / 2, 1445, 'MOUSE / ARROWS TO SELECT  •  ENTER TO CONFIRM', { fontFamily: '"Chakra Petch"', fontSize: '24px', color: '#8793aa' }).setOrigin(0.5)
    this.add.text(WORLD.width / 2, 1550, 'No ship movement. Your aim is the weapon.', { fontFamily: '"Chakra Petch"', fontSize: '32px', color: '#ff8b3d' }).setOrigin(0.5)
    this.updateSelection()
    this.input.keyboard?.on('keydown-UP', this.selectPrevious)
    this.input.keyboard?.on('keydown-DOWN', this.selectNext)
    this.input.keyboard?.on('keydown-ENTER', this.confirmSelection)
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.input.keyboard?.off('keydown-UP', this.selectPrevious)
      this.input.keyboard?.off('keydown-DOWN', this.selectNext)
      this.input.keyboard?.off('keydown-ENTER', this.confirmSelection)
    })
    void AudioManager.unlock()
  }

  private updateSelection(): void { this.items.forEach((item, index) => item.setStyle({ color: index === this.selection ? '#050711' : '#dce6ff', backgroundColor: index === this.selection ? '#ffe74a' : '#12192d' })) }
  private activate(): void {
    if (this.selection === 0) this.scene.start('Setup')
    else if (this.selection === 1) window.dispatchEvent(new CustomEvent('open-settings'))
    else if (this.selection === 2) window.dispatchEvent(new CustomEvent('open-controls'))
    else this.scene.start('Attract')
  }
}