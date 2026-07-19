import Phaser from 'phaser'
import { COLORS, WORLD } from '../game/config'
import { StorageService } from '../services/StorageService'

export class AttractScene extends Phaser.Scene {
  private demoEnemies: Phaser.GameObjects.Image[] = []
  constructor() { super('Attract') }

  create(): void {
    this.cameras.main.setBackgroundColor('#03040b')
    this.addStarfield()
    this.add.text(WORLD.width / 2, 170, 'INVADER', { fontFamily: '"Black Ops One"', fontSize: '142px', color: '#ffffff', stroke: '#ff365e', strokeThickness: 9 }).setOrigin(0.5)
    this.add.text(WORLD.width / 2, 300, 'FRENZY', { fontFamily: '"Black Ops One"', fontSize: '170px', color: '#ffe74a', stroke: '#ff365e', strokeThickness: 10 }).setOrigin(0.5)
    this.add.text(WORLD.width / 2, 410, 'THE CANNONS ARE THE LAST LINE', { fontFamily: '"Chakra Petch"', fontSize: '28px', color: '#8cfaff', letterSpacing: 5 }).setOrigin(0.5)

    const colors = [COLORS.cyan, COLORS.magenta, COLORS.yellow, COLORS.green]
    for (let row = 0; row < 4; row++) for (let column = 0; column < 7; column++) {
      this.demoEnemies.push(this.add.image(190 + column * 116, 600 + row * 106, row === 0 ? 'enemy-armored' : 'enemy-standard').setTint(colors[row]).setScale(0.95))
    }
    const beam = this.add.line(0, 0, 360, 1670, 650, 920, COLORS.red, 0.5).setOrigin(0).setLineWidth(5).setBlendMode(Phaser.BlendModes.ADD)
    const cross = this.crosshair(650, 920, COLORS.red)
    this.tweens.add({ targets: cross, x: 220, y: 680, duration: 1900, yoyo: true, repeat: -1, ease: 'Sine.inOut', onUpdate: () => beam.setTo(360, 1670, cross.x, cross.y) })
    this.add.text(WORLD.width / 2, 1270, 'AIM ANYWHERE. HOLD TO FIRE.', { fontFamily: '"Chakra Petch"', fontSize: '38px', fontStyle: 'bold', color: '#ffffff' }).setOrigin(0.5)
    this.add.text(WORLD.width / 2, 1340, 'P2: GAMEPAD OR WASD + SPACE', { fontFamily: '"Chakra Petch"', fontSize: '27px', color: '#29b6ff' }).setOrigin(0.5)
    const scores = StorageService.scores().slice(0, 3)
    this.add.text(WORLD.width / 2, 1460, 'TOP DEFENDERS', { fontFamily: '"Black Ops One"', fontSize: '34px', color: '#ffe74a' }).setOrigin(0.5)
    this.add.text(WORLD.width / 2, 1510, scores.length ? scores.map((score, index) => `${index + 1}   ${score.teamScore.toLocaleString().padStart(8, '0')}`).join('\n') : '1   00000000\n2   00000000\n3   00000000', { fontFamily: '"Chakra Petch"', fontSize: '27px', color: '#b9c5db', align: 'center', lineSpacing: 8 }).setOrigin(0.5, 0)
    const start = this.add.text(WORLD.width / 2, 1745, 'PRESS START', { fontFamily: '"Black Ops One"', fontSize: '64px', color: '#ffffff', backgroundColor: '#ff365e', padding: { x: 30, y: 14 } }).setOrigin(0.5)
    this.tweens.add({ targets: start, alpha: 0.25, duration: 460, yoyo: true, repeat: -1 })
    this.input.once('pointerdown', () => this.scene.start('Menu'))
    this.input.keyboard?.once('keydown', () => this.scene.start('Menu'))
  }

  update(time: number): void {
    this.demoEnemies.forEach((enemy, index) => { enemy.x += Math.sin(time * 0.0014) * 0.7; enemy.y += Math.sin(time * 0.002 + index) * 0.08 })
  }

  private addStarfield(): void {
    for (let index = 0; index < 95; index++) this.add.circle(Phaser.Math.Between(20, 1060), Phaser.Math.Between(20, 1900), Phaser.Math.Between(1, 3), index % 4 ? COLORS.white : COLORS.cyan, Phaser.Math.FloatBetween(0.15, 0.65))
  }

  private crosshair(x: number, y: number, color: number): Phaser.GameObjects.Container {
    return this.add.container(x, y, [this.add.circle(0, 0, 36, color, 0).setStrokeStyle(5, color), this.add.line(0, 0, -55, 0, 55, 0, color).setLineWidth(4), this.add.line(0, 0, 0, -55, 0, 55, color).setLineWidth(4)]).setDepth(50)
  }
}