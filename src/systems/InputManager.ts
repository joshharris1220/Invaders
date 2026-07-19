import Phaser from 'phaser'
import { WORLD } from '../game/config'
import type { AccessibilitySettings, PlayerId } from '../game/types'

export interface AimState {
  id: PlayerId
  x: number
  y: number
  firing: boolean
  special: boolean
  device: string
}

export class InputManager {
  readonly players: AimState[]
  private keys: Record<string, Phaser.Input.Keyboard.Key>
  private settings: AccessibilitySettings
  private twoPlayers: boolean
  private scene: Phaser.Scene
  private mouseArmed = false

  constructor(scene: Phaser.Scene, settings: AccessibilitySettings, twoPlayers: boolean) {
    this.scene = scene
    this.settings = settings
    this.twoPlayers = twoPlayers
    this.players = [
      { id: 1, x: WORLD.width * 0.5, y: WORLD.height * 0.48, firing: false, special: false, device: 'Mouse' },
      { id: 2, x: WORLD.width * 0.62, y: WORLD.height * 0.52, firing: false, special: false, device: 'WASD' },
    ]
    const keyboard = scene.input.keyboard!
    this.keys = keyboard.addKeys('W,A,S,D,SPACE,Q,E,ESC') as Record<string, Phaser.Input.Keyboard.Key>
    scene.input.mouse?.disableContextMenu()
    scene.input.on('pointermove', (pointer: Phaser.Input.Pointer) => {
      this.players[0].x = Phaser.Math.Clamp(pointer.worldX, 40, WORLD.width - 40)
      this.players[0].y = Phaser.Math.Clamp(pointer.worldY, 100, WORLD.cannonY - 60)
    })
    scene.input.on('pointerdown', (pointer: Phaser.Input.Pointer) => {
      if (pointer.rightButtonDown()) this.players[0].special = true
    })
  }

  update(delta: number): void {
    const pointer = this.scene.input.activePointer
    if (!pointer.isDown) this.mouseArmed = true
    this.players[0].firing = this.mouseArmed && pointer.isDown && pointer.leftButtonDown()
    this.players[0].special ||= Phaser.Input.Keyboard.JustDown(this.keys.E)

    const gamepads = this.scene.input.gamepad?.gamepads.filter(Boolean) ?? []
    const first = gamepads[0]
    if (first) this.updateGamepad(this.players[0], first, delta)
    if (this.twoPlayers) {
      const secondPad = gamepads[1] ?? gamepads[0]
      if (secondPad) this.updateGamepad(this.players[1], secondPad, delta)
      else this.updateKeyboardTwo(delta)
    }
  }

  consumeSpecial(player: AimState): boolean {
    const active = player.special
    player.special = false
    return active
  }

  private updateKeyboardTwo(delta: number): void {
    const player = this.players[1]
    const speed = 760 * this.settings.sensitivity * delta / 1000
    if (this.keys.A.isDown) player.x -= speed
    if (this.keys.D.isDown) player.x += speed
    if (this.keys.W.isDown) player.y -= speed
    if (this.keys.S.isDown) player.y += speed
    player.x = Phaser.Math.Clamp(player.x, 40, WORLD.width - 40)
    player.y = Phaser.Math.Clamp(player.y, 100, WORLD.cannonY - 60)
    player.firing = this.keys.SPACE.isDown
    player.special ||= Phaser.Input.Keyboard.JustDown(this.keys.Q)
    player.device = 'WASD'
  }

  private updateGamepad(player: AimState, pad: Phaser.Input.Gamepad.Gamepad, delta: number): void {
    let horizontal = pad.axes[0]?.getValue() ?? 0
    let vertical = pad.axes[1]?.getValue() ?? 0
    if (Math.hypot(horizontal, vertical) < this.settings.deadZone) horizontal = vertical = 0
    const response = this.settings.acceleration ? Math.hypot(horizontal, vertical) : 1
    const speed = 920 * this.settings.sensitivity * response * delta / 1000
    player.x = Phaser.Math.Clamp(player.x + horizontal * speed, 40, WORLD.width - 40)
    player.y = Phaser.Math.Clamp(player.y + vertical * speed, 100, WORLD.cannonY - 60)
    player.firing ||= (pad.axes[5]?.getValue() ?? 0) > 0.35 || pad.A
    player.special ||= pad.B
    player.device = `Pad ${pad.index + 1}`
  }
}