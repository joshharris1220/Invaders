import Phaser from 'phaser'
import { COLORS } from '../game/config'
import type { AccessibilitySettings } from '../game/types'

export class EffectsManager {
  private particles: Phaser.GameObjects.Particles.ParticleEmitter
  private settings: AccessibilitySettings
  private scene: Phaser.Scene

  constructor(scene: Phaser.Scene, settings: AccessibilitySettings) {
    this.scene = scene
    this.settings = settings
    this.particles = scene.add.particles(0, 0, 'spark', {
      lifespan: { min: 180, max: 520 }, speed: { min: 90, max: 360 }, scale: { start: 1.1, end: 0 },
      blendMode: Phaser.BlendModes.ADD, emitting: false, maxParticles: Math.round(360 * settings.particles),
    }).setDepth(30)
  }

  impact(x: number, y: number, color: number = COLORS.white, count = 7): void {
    this.particles.setParticleTint(color)
    this.particles.explode(Math.max(2, Math.round(count * this.settings.particles)), x, y)
    const ring = this.scene.add.circle(x, y, 14, color, 0).setStrokeStyle(5, color, 0.85).setBlendMode(Phaser.BlendModes.ADD).setDepth(25)
    this.scene.tweens.add({ targets: ring, radius: 58, alpha: 0, duration: this.settings.reducedMotion ? 100 : 220, onComplete: () => ring.destroy() })
    const core = this.scene.add.star(x, y, 6, 5, 22, COLORS.white, 0.95).setBlendMode(Phaser.BlendModes.ADD).setDepth(27)
    this.scene.tweens.add({ targets: core, scale: 0.15, angle: 45, alpha: 0, duration: this.settings.reducedMotion ? 80 : 150, onComplete: () => core.destroy() })
    if (!this.settings.reducedMotion) {
      const echo = this.scene.add.circle(x, y, 7, COLORS.white, 0).setStrokeStyle(2, color, 0.9).setDepth(26).setBlendMode(Phaser.BlendModes.ADD)
      this.scene.tweens.add({ targets: echo, radius: 92, alpha: 0, duration: 360, ease: 'Expo.easeOut', onComplete: () => echo.destroy() })
      this.hullFragments(x, y, color, Math.max(3, Math.min(8, Math.round(count / 2))))
    }
    const hotRing = this.scene.add.circle(x, y, 5, COLORS.white, 0).setStrokeStyle(7, COLORS.white, 0.95).setDepth(28).setBlendMode(Phaser.BlendModes.ADD)
    const colorRing = this.scene.add.circle(x, y, 11, color, 0).setStrokeStyle(5, color, 0.8).setDepth(27).setBlendMode(Phaser.BlendModes.ADD)
    this.scene.tweens.add({ targets: hotRing, radius: 36, alpha: 0, duration: 125, onComplete: () => hotRing.destroy() })
    this.scene.tweens.add({ targets: colorRing, radius: 72, scaleX: 1.45, alpha: 0, duration: 260, ease: 'Quad.easeOut', onComplete: () => colorRing.destroy() })
  }

  private hullFragments(x: number, y: number, color: number, count: number): void {
    for (let index = 0; index < count; index++) {
      const angle = Phaser.Math.FloatBetween(0, Math.PI * 2)
      const distance = Phaser.Math.Between(28, 88)
      const fragment = this.scene.add.triangle(x, y, 0, -7, 5, 6, -5, 6, index % 3 === 0 ? COLORS.white : color, 0.95)
        .setDepth(28).setBlendMode(Phaser.BlendModes.ADD).setRotation(angle)
      this.scene.tweens.add({
        targets: fragment,
        x: x + Math.cos(angle) * distance,
        y: y + Math.sin(angle) * distance + Phaser.Math.Between(-18, 18),
        angle: Phaser.Math.Between(-240, 240),
        scale: 0.15,
        alpha: 0,
        duration: Phaser.Math.Between(180, 360),
        ease: 'Cubic.easeOut',
        onComplete: () => fragment.destroy(),
      })
    }
  }

  explosion(x: number, y: number, color: number, major = false): void {
    this.impact(x, y, color, major ? 28 : 14)
    const flash = this.scene.add.circle(x, y, major ? 85 : 44, color, 0.7).setBlendMode(Phaser.BlendModes.ADD).setDepth(24)
    this.scene.tweens.add({ targets: flash, scale: major ? 2.4 : 1.7, alpha: 0, duration: major ? 420 : 240, onComplete: () => flash.destroy() })
    const inner = this.scene.add.circle(x, y, major ? 40 : 22, COLORS.white, 0.9).setBlendMode(Phaser.BlendModes.ADD).setDepth(26)
    const outerRing = this.scene.add.circle(x, y, major ? 58 : 30, color, 0).setStrokeStyle(major ? 12 : 7, color, 0.8).setBlendMode(Phaser.BlendModes.ADD).setDepth(23)
    this.scene.tweens.add({ targets: inner, scale: major ? 2.1 : 1.5, alpha: 0, duration: major ? 260 : 160, onComplete: () => inner.destroy() })
    this.scene.tweens.add({ targets: outerRing, radius: major ? 190 : 92, alpha: 0, duration: major ? 520 : 300, ease: 'Cubic.easeOut', onComplete: () => outerRing.destroy() })
    if (!this.settings.reducedMotion) this.addShards(x, y, color, major ? 10 : 5)
    if (major && !this.settings.reducedMotion) this.scene.cameras.main.shake(90, 0.004 * this.settings.shake)
    if (major) this.energyArcs(x, y, color)
  }

  private energyArcs(x: number, y: number, color: number): void {
    const arcs = this.scene.add.graphics().setDepth(29).setBlendMode(Phaser.BlendModes.ADD)
    for (let ray = 0; ray < 7; ray++) {
      const angle = Phaser.Math.FloatBetween(0, Math.PI * 2)
      let px = x; let py = y
      arcs.lineStyle(Phaser.Math.Between(2, 5), ray % 3 ? color : COLORS.white, 0.75)
      arcs.beginPath().moveTo(px, py)
      for (let step = 1; step <= 4; step++) {
        const distance = step * Phaser.Math.Between(25, 42)
        px = x + Math.cos(angle) * distance + Phaser.Math.Between(-12, 12)
        py = y + Math.sin(angle) * distance + Phaser.Math.Between(-12, 12)
        arcs.lineTo(px, py)
      }
      arcs.strokePath()
    }
    this.scene.tweens.add({ targets: arcs, alpha: 0, scale: 1.25, duration: this.settings.reducedMotion ? 90 : 260, onComplete: () => arcs.destroy() })
  }

  pulse(x: number, y: number, color: number, radius = 110): void {
    const halo = this.scene.add.circle(x, y, 12, color, 0.28).setStrokeStyle(3, COLORS.white, 0.65).setBlendMode(Phaser.BlendModes.ADD).setDepth(20)
    this.scene.tweens.add({ targets: halo, radius, alpha: 0, duration: this.settings.reducedMotion ? 120 : 480, ease: 'Sine.easeOut', onComplete: () => halo.destroy() })
  }

  private addShards(x: number, y: number, color: number, count: number): void {
    for (let index = 0; index < count; index++) {
      const angle = Phaser.Math.FloatBetween(0, Math.PI * 2)
      const distance = Phaser.Math.Between(55, 150)
      const shard = this.scene.add.rectangle(x, y, Phaser.Math.Between(4, 9), Phaser.Math.Between(18, 40), index % 3 === 0 ? COLORS.white : color, 0.9)
        .setRotation(angle + Math.PI / 2).setBlendMode(Phaser.BlendModes.ADD).setDepth(25)
      this.scene.tweens.add({
        targets: shard,
        x: x + Math.cos(angle) * distance,
        y: y + Math.sin(angle) * distance,
        angle: Phaser.Math.Between(-160, 160),
        scaleY: 0.2,
        alpha: 0,
        duration: Phaser.Math.Between(220, 420),
        ease: 'Quad.easeOut',
        onComplete: () => shard.destroy(),
      })
    }
  }

  scoreText(x: number, y: number, text: string, color: string): void {
    const label = this.scene.add.text(x, y, text, { fontFamily: '"Chakra Petch"', fontSize: '32px', fontStyle: 'bold', color, stroke: '#02030a', strokeThickness: 7 }).setOrigin(0.5).setDepth(50)
    this.scene.tweens.add({ targets: label, y: y - 72, alpha: 0, duration: 680, ease: 'Cubic.easeOut', onComplete: () => label.destroy() })
    const ghost = this.scene.add.text(x, y, text, { fontFamily: '"Black Ops One"', fontSize: '42px', color, stroke: color, strokeThickness: 5 }).setOrigin(0.5).setAlpha(0.32).setBlendMode(Phaser.BlendModes.ADD).setDepth(49)
    this.scene.tweens.add({ targets: ghost, scale: 2.5, angle: Phaser.Math.Between(-8, 8), alpha: 0, duration: 420, onComplete: () => ghost.destroy() })
  }
}
