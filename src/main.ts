import './style.css'
import Phaser from 'phaser'
import { WORLD } from './game/config'
import { BootScene } from './scenes/BootScene'
import { AttractScene } from './scenes/AttractScene'
import { MenuScene } from './scenes/MenuScene'
import { SetupScene } from './scenes/SetupScene'
import { GameplayScene } from './scenes/GameplayScene'
import { ResultsScene } from './scenes/ResultsScene'
import { StorageService } from './services/StorageService'
import { AudioManager } from './services/AudioManager'
import type { AccessibilitySettings } from './game/types'

document.querySelector<HTMLDivElement>('#app')!.innerHTML = `
  <main class="arcade-shell" aria-label="Invader Frenzy arcade cabinet">
    <header class="marquee"><span>INVADER</span><strong>FRENZY</strong></header>
    <aside class="cabinet-rail rail-left" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i></aside>
    <section class="screen-bezel"><div id="game" aria-label="Invader Frenzy game screen"></div><div class="led-grid" aria-hidden="true"></div><div class="screen-glass" aria-hidden="true"></div></section>
    <aside class="cabinet-rail rail-right" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i></aside>
    <footer class="cabinet-deck"><div class="speaker" aria-hidden="true"></div><button id="settings-button" class="deck-button" type="button" aria-label="Open settings">⚙<span>SETTINGS</span></button><div class="status"><span id="pad-one">P1 MOUSE</span><span id="pad-two">P2 KEYBOARD</span></div><button id="fullscreen-button" class="deck-button" type="button" aria-label="Toggle fullscreen">⛶<span>FULLSCREEN</span></button><div class="speaker" aria-hidden="true"></div></footer>
  </main>
  <dialog id="settings-dialog" class="arcade-dialog"></dialog><dialog id="controls-dialog" class="arcade-dialog"></dialog>`

const game = new Phaser.Game({
  type: Phaser.AUTO, parent: 'game', width: WORLD.width, height: WORLD.height, backgroundColor: '#02030a', pixelArt: true, antialias: false, roundPixels: true,
  input: { gamepad: true }, scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_BOTH, width: WORLD.width, height: WORLD.height },
  render: { powerPreference: 'high-performance', antialias: false, pixelArt: true }, scene: [BootScene, AttractScene, MenuScene, SetupScene, GameplayScene, ResultsScene],
})

const settingsDialog = document.querySelector<HTMLDialogElement>('#settings-dialog')!
const controlsDialog = document.querySelector<HTMLDialogElement>('#controls-dialog')!

function labeledRange(label: string, key: keyof AccessibilitySettings, value: number, min = 0, max = 1, step = 0.05): string {
  return `<label><span>${label}<output>${Math.round(value * 100)}</output></span><input data-key="${key}" type="range" min="${min}" max="${max}" step="${step}" value="${value}"></label>`
}

function toggle(label: string, key: keyof AccessibilitySettings, checked: boolean): string {
  return `<label class="toggle"><span>${label}</span><input data-key="${key}" type="checkbox" ${checked ? 'checked' : ''}><b aria-hidden="true"></b></label>`
}

function openSettings(): void {
  const settings = StorageService.settings()
  settingsDialog.innerHTML = `<form method="dialog"><header><div><small>SYSTEM CONFIG</small><h2>SETTINGS</h2></div><button value="cancel" aria-label="Close settings">×</button></header><div class="settings-grid">
    <section><h3>AUDIO</h3>${labeledRange('Master', 'master', settings.master)}${labeledRange('Music', 'music', settings.music)}${labeledRange('Effects', 'effects', settings.effects)}${labeledRange('Voice', 'voice', settings.voice)}</section>
    <section><h3>CONTROLS</h3>${labeledRange('Aim sensitivity', 'sensitivity', settings.sensitivity, 0.5, 2, 0.1)}${labeledRange('Gamepad dead zone', 'deadZone', settings.deadZone, 0.05, 0.4, 0.01)}${toggle('Aim acceleration', 'acceleration', settings.acceleration)}${toggle('Colorblind IDs', 'colorblind', settings.colorblind)}</section>
    <section><h3>VISUALS</h3>${labeledRange('Screen shake', 'shake', settings.shake)}${labeledRange('Particle density', 'particles', settings.particles, 0.2, 1, 0.1)}${labeledRange('LED grid', 'led', settings.led)}${labeledRange('Bloom', 'bloom', settings.bloom)}</section>
    <section><h3>ACCESSIBILITY</h3>${toggle('Reduced motion', 'reducedMotion', settings.reducedMotion)}${toggle('Reduce flashes', 'reducedFlash', settings.reducedFlash)}${toggle('Ticket result', 'tickets', settings.tickets)}<button id="mute-button" type="button">${settings.master > 0 ? 'MUTE ALL' : 'RESTORE AUDIO'}</button></section></div><footer><button value="cancel">DONE</button></footer></form>`
  settingsDialog.querySelectorAll<HTMLInputElement>('input').forEach(input => input.addEventListener('input', () => {
    const key = input.dataset.key as keyof AccessibilitySettings
    const current = StorageService.settings()
    Object.assign(current, { [key]: input.type === 'checkbox' ? input.checked : Number(input.value) })
    StorageService.saveSettings(current)
    input.closest('label')?.querySelector('output')?.replaceChildren(document.createTextNode(String(Math.round(Number(input.value) * 100))))
    applyVisualSettings(current)
    AudioManager.applySettings()
  }))
  settingsDialog.querySelector<HTMLButtonElement>('#mute-button')?.addEventListener('click', event => {
    const current = StorageService.settings()
    current.master = current.master > 0 ? 0 : 0.8
    StorageService.saveSettings(current)
    AudioManager.applySettings()
    ;(event.currentTarget as HTMLButtonElement).textContent = current.master > 0 ? 'MUTE ALL' : 'RESTORE AUDIO'
  })
  settingsDialog.showModal()
}

function openControls(): void {
  controlsDialog.innerHTML = `<form method="dialog"><header><div><small>INPUT CALIBRATION</small><h2>CONTROLS</h2></div><button value="cancel" aria-label="Close controls">×</button></header><div class="control-columns"><section><h3>PLAYER ONE <i class="p1-mark">○</i></h3><dl><dt>AIM</dt><dd>Mouse / gamepad stick</dd><dt>FIRE</dt><dd>Hold left mouse / trigger / A</dd><dt>SPECIAL</dt><dd>Right mouse / E / B</dd></dl></section><section><h3>PLAYER TWO <i class="p2-mark">◇</i></h3><dl><dt>AIM</dt><dd>Gamepad stick / W A S D</dd><dt>FIRE</dt><dd>Trigger / A / Space</dd><dt>SPECIAL</dt><dd>B / Q</dd></dl></section></div><p class="control-note">Crosshairs aim independently. Cannons remain fixed. Hostile bombs, bolts, and missiles can be shot out of the air.</p><footer><button value="cancel">READY</button></footer></form>`
  controlsDialog.showModal()
}

function applyVisualSettings(settings: AccessibilitySettings): void {
  document.documentElement.style.setProperty('--led-opacity', String(settings.led))
  document.documentElement.style.setProperty('--bloom-strength', `${settings.bloom * 14}px`)
  document.body.classList.toggle('reduced-motion', settings.reducedMotion)
  document.body.classList.toggle('colorblind', settings.colorblind)
}

document.querySelector('#settings-button')?.addEventListener('click', openSettings)
document.querySelector('#fullscreen-button')?.addEventListener('click', () => document.fullscreenElement ? void document.exitFullscreen() : void document.documentElement.requestFullscreen())
window.addEventListener('open-settings', openSettings)
window.addEventListener('open-controls', openControls)
window.addEventListener('gamepadconnected', event => { const pad = (event as GamepadEvent).gamepad; const element = document.querySelector(pad.index === 0 ? '#pad-one' : '#pad-two'); if (element) element.textContent = `P${pad.index + 1} PAD CONNECTED` })
window.addEventListener('gamepaddisconnected', event => { const pad = (event as GamepadEvent).gamepad; const element = document.querySelector(pad.index === 0 ? '#pad-one' : '#pad-two'); if (element) element.textContent = pad.index === 0 ? 'P1 MOUSE' : 'P2 KEYBOARD' })
document.addEventListener('pointerdown', () => void AudioManager.unlock(), { once: true })
applyVisualSettings(StorageService.settings())
window.addEventListener('beforeunload', () => game.destroy(true))