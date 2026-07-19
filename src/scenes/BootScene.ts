import Phaser from 'phaser'
import { COLORS } from '../game/config'

export class BootScene extends Phaser.Scene {
  constructor() { super('Boot') }

  create(): void {
    this.makeSpark()
    this.makeEnemy('enemy-small', [[0,1,0,0,1,0],[0,0,1,1,0,0],[0,1,1,1,1,0],[1,1,0,0,1,1],[1,1,1,1,1,1],[0,1,0,0,1,0]])
    this.makeEnemy('enemy-standard', [[0,1,0,0,0,1,0],[0,0,1,0,1,0,0],[0,1,1,1,1,1,0],[1,1,0,1,0,1,1],[1,1,1,1,1,1,1],[0,1,0,0,0,1,0]])
    this.makeEnemy('enemy-armored', [[0,0,1,1,1,0,0],[0,1,1,0,1,1,0],[1,1,1,1,1,1,1],[1,0,1,1,1,0,1],[1,1,1,0,1,1,1],[0,1,0,1,0,1,0]])
    this.makeEnemy('enemy-shielded', [[0,1,1,1,1,1,0],[1,1,0,1,0,1,1],[1,0,1,1,1,0,1],[1,1,1,1,1,1,1],[0,1,0,1,0,1,0],[1,0,0,0,0,0,1]])
    this.makeEnemy('enemy-splitter', [[0,0,1,1,0,0,1,1,0,0],[0,1,1,1,1,1,1,1,1,0],[1,1,0,1,1,1,1,0,1,1],[1,1,1,1,0,0,1,1,1,1],[0,1,1,1,1,1,1,1,1,0],[0,0,1,0,1,1,0,1,0,0]])
    this.scene.start('Attract')
  }

  private makeSpark(): void {
    const graphics = this.make.graphics({ x: 0, y: 0 }, false)
    graphics.fillStyle(COLORS.white).fillRect(0, 0, 6, 6)
    graphics.generateTexture('spark', 6, 6)
    graphics.destroy()
  }

  private makeEnemy(key: string, pixels: number[][]): void {
    const size = 12
    const graphics = this.make.graphics({ x: 0, y: 0 }, false)
    graphics.fillStyle(COLORS.white)
    pixels.forEach((row, y) => row.forEach((pixel, x) => { if (pixel) graphics.fillRect(x * size, y * size, size - 2, size - 2) }))
    graphics.generateTexture(key, pixels[0].length * size, pixels.length * size)
    graphics.destroy()
  }
}