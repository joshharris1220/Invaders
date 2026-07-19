import { StorageService } from './StorageService'

class ProceduralAudio {
  private context?: AudioContext
  private master?: GainNode
  private music?: GainNode
  private effects?: GainNode
  private voice?: GainNode
  private reverb?: ConvolverNode
  private reverbWet?: GainNode
  private echo?: DelayNode
  private echoFeedback?: GainNode
  private bonusShipEngine?: { oscillators: OscillatorNode[]; modulation: OscillatorNode; output: GainNode }
  private beatTimer = 0
  private musicStep = 0
  private alarmTimer = 0

  async unlock(): Promise<void> {
    if (!this.context) {
      this.context = new AudioContext()
      this.master = this.context.createGain()
      this.music = this.context.createGain()
      this.effects = this.context.createGain()
      this.voice = this.context.createGain()
      this.reverb = this.context.createConvolver()
      this.reverbWet = this.context.createGain()
      this.echo = this.context.createDelay(1.5)
      this.echoFeedback = this.context.createGain()
      const impulse = this.context.createBuffer(2, this.context.sampleRate * 2.8, this.context.sampleRate)
      for (let channel = 0; channel < impulse.numberOfChannels; channel++) {
        const data = impulse.getChannelData(channel)
        for (let index = 0; index < data.length; index++) data[index] = (Math.random() * 2 - 1) * Math.pow(1 - index / data.length, 2.4)
      }
      this.reverb.buffer = impulse
      this.reverbWet.gain.value = 0.62
      this.echo.delayTime.value = 0.31
      this.echoFeedback.gain.value = 0.46
      this.music.connect(this.master)
      this.effects.connect(this.master)
      this.voice.connect(this.master)
      this.voice.connect(this.reverb).connect(this.reverbWet).connect(this.master)
      this.voice.connect(this.echo).connect(this.echoFeedback).connect(this.echo)
      this.echo.connect(this.reverb)
      this.master.connect(this.context.destination)
      this.applySettings()
    }
    if (this.context.state === 'suspended') await this.context.resume()
  }

  applySettings(): void {
    const settings = StorageService.settings()
    if (!this.context) return
    const now = this.context.currentTime
    this.master?.gain.setTargetAtTime(settings.master, now, 0.02)
    this.music?.gain.setTargetAtTime(settings.music * 0.35, now, 0.02)
    this.effects?.gain.setTargetAtTime(settings.effects * 0.38, now, 0.02)
    this.voice?.gain.setTargetAtTime(settings.voice * 0.45, now, 0.02)
  }

  tone(frequency: number, duration: number, type: OscillatorType = 'square', volume = 0.18, destination = this.effects): void {
    if (!this.context || !destination) return
    const oscillator = this.context.createOscillator()
    const gain = this.context.createGain()
    oscillator.type = type
    oscillator.frequency.setValueAtTime(frequency, this.context.currentTime)
    oscillator.frequency.exponentialRampToValueAtTime(Math.max(40, frequency * 0.6), this.context.currentTime + duration)
    gain.gain.setValueAtTime(volume, this.context.currentTime)
    gain.gain.exponentialRampToValueAtTime(0.001, this.context.currentTime + duration)
    oscillator.connect(gain).connect(destination)
    oscillator.start()
    oscillator.stop(this.context.currentTime + duration)
  }

  private noise(duration: number, volume = 0.12, destination = this.effects, highpass = 120): void {
    if (!this.context || !destination) return
    const length = Math.ceil(this.context.sampleRate * duration)
    const buffer = this.context.createBuffer(1, length, this.context.sampleRate)
    const data = buffer.getChannelData(0)
    for (let index = 0; index < length; index++) data[index] = (Math.random() * 2 - 1) * (1 - index / length)
    const source = this.context.createBufferSource()
    const filter = this.context.createBiquadFilter()
    const gain = this.context.createGain()
    source.buffer = buffer
    filter.type = 'highpass'
    filter.frequency.value = highpass
    gain.gain.setValueAtTime(volume, this.context.currentTime)
    gain.gain.exponentialRampToValueAtTime(0.001, this.context.currentTime + duration)
    source.connect(filter).connect(gain).connect(destination)
    source.start()
  }

  shot(player: 1 | 2): void { this.tone(player === 1 ? 390 : 540, 0.055, 'sawtooth', 0.12); this.noise(0.035, 0.035, this.effects, 1800) }
  hit(): void {
    this.tone(285, 0.13, 'square', 0.15)
    this.tone(142, 0.19, 'sawtooth', 0.1)
    this.tone(570, 0.07, 'triangle', 0.055)
    this.noise(0.1, 0.065, this.effects, 240)
  }
  armorHit(): void {
    this.tone(128, 0.2, 'square', 0.17)
    this.tone(76, 0.26, 'sawtooth', 0.105)
    this.tone(360, 0.12, 'triangle', 0.07)
    this.noise(0.15, 0.09, this.effects, 180)
  }
  shieldHit(breaking = false): void {
    this.tone(breaking ? 118 : 210, breaking ? 0.24 : 0.15, 'triangle', 0.12)
    this.tone(breaking ? 54 : 105, 0.28, 'sawtooth', 0.07)
    this.noise(breaking ? 0.22 : 0.1, 0.07, this.effects, 520)
  }
  miss(): void { this.tone(150, 0.045, 'sine', 0.035) }
  enemyShot(kind: 'bolt' | 'bomb' | 'missile'): void {
    const frequency = kind === 'missile' ? 105 : kind === 'bomb' ? 175 : 285
    this.tone(frequency, kind === 'missile' ? 0.18 : 0.1, kind === 'bolt' ? 'square' : 'sawtooth', 0.045)
  }
  explode(chain = 1): void { this.tone(Math.min(380, 150 + chain * 18), 0.2, 'sawtooth', 0.2); this.noise(0.23, 0.13, this.effects, 80) }
  combo(chain: number): void { if (chain < 3 || chain % 3) return; this.tone(520 + Math.min(chain, 12) * 28, 0.12, 'triangle', 0.11, this.voice); window.setTimeout(() => this.tone(780 + Math.min(chain, 12) * 24, 0.14, 'triangle', 0.08, this.voice), 70) }
  frenzy(): void { [110, 165, 220].forEach((frequency, index) => window.setTimeout(() => this.tone(frequency, 0.3, 'sawtooth', 0.16, this.voice), index * 105)) }
  reinforcement(): void { [660, 520, 390].forEach((frequency, index) => window.setTimeout(() => this.tone(frequency, 0.11, 'square', 0.08, this.voice), index * 65)) }
  highScore(): void {
    ;[196, 262, 330, 392, 523, 659, 784].forEach((frequency, index) => window.setTimeout(() => {
      this.tone(frequency, 0.42, index < 2 ? 'sawtooth' : 'triangle', 0.13, this.voice)
      this.tone(frequency / 2, 0.55, 'square', 0.055, this.voice)
    }, index * 90))
    window.setTimeout(() => this.noise(0.55, 0.1, this.voice, 900), 520)
  }
  victorySong(): void {
    const melody = [392, 523, 659, 784, 659, 784, 988, 1047, 988, 784, 880, 988, 1047]
    const bass = [98, 131, 165, 147, 131, 196]
    melody.forEach((frequency, index) => window.setTimeout(() => {
      this.tone(frequency, index === melody.length - 1 ? 0.72 : 0.24, 'square', 0.105, this.voice)
      this.tone(frequency * 1.5, 0.18, 'triangle', 0.035, this.voice)
    }, index * 210))
    bass.forEach((frequency, index) => window.setTimeout(() => {
      this.tone(frequency, 0.62, 'sawtooth', 0.115, this.music)
      this.tone(frequency * 2, 0.42, 'triangle', 0.045, this.voice)
    }, index * 420))
    for (let index = 0; index < 18; index++) window.setTimeout(() => {
      const chord = [523, 659, 784, 988][index % 4]
      this.tone(chord * 2, 0.11, 'sine', 0.045, this.voice)
      if (index % 2 === 0) this.noise(0.075, index % 4 === 0 ? 0.075 : 0.04, this.effects, index % 4 === 0 ? 180 : 2200)
    }, index * 150)
    window.setTimeout(() => {
      ;[131, 196, 262, 330, 392, 523].forEach(frequency => this.tone(frequency, 1.15, 'triangle', 0.07, this.voice))
      this.noise(0.75, 0.11, this.voice, 1100)
    }, 2740)
  }
  cannonDamage(destroyed = false): void { this.noise(destroyed ? 0.65 : 0.32, destroyed ? 0.24 : 0.16, this.effects, 55); this.tone(destroyed ? 62 : 92, destroyed ? 0.7 : 0.38, 'sawtooth', 0.24) }
  lowIntegrity(): void { const now = performance.now(); if (now - this.alarmTimer < 1700) return; this.alarmTimer = now; this.tone(185, 0.16, 'square', 0.08, this.voice); window.setTimeout(() => this.tone(145, 0.2, 'square', 0.065, this.voice), 190) }
  warning(): void { this.tone(220, 0.35, 'square', 0.2, this.voice) }
  power(): void { this.tone(440, 0.3, 'triangle', 0.18, this.voice); this.tone(880, 0.38, 'triangle', 0.12, this.voice) }
  announceStart(): void {
    const settings = StorageService.settings()
    this.grandVoiceBed()
    if (!('speechSynthesis' in window) || settings.master <= 0 || settings.voice <= 0) return
    window.speechSynthesis.cancel()
    const voices = window.speechSynthesis.getVoices()
    const selectedVoice = voices.find(candidate => /microsoft (david|mark)|google uk english male/i.test(candidate.name))
      ?? voices.find(candidate => candidate.lang.toLowerCase().startsWith('en'))
      ?? null
    const announcement = new SpeechSynthesisUtterance('Ready... Go! Protect the cannons!')
    announcement.voice = selectedVoice
    announcement.rate = 0.62
    announcement.pitch = 0.12
    announcement.volume = Phaser.Math.Clamp(settings.master * settings.voice, 0, 1)
    window.speechSynthesis.speak(announcement)
  }

  private grandVoiceBed(): void {
    if (!this.context || !this.voice) return
    const now = this.context.currentTime
    const output = this.context.createGain()
    const filter = this.context.createBiquadFilter()
    const modulation = this.context.createOscillator()
    const modulationDepth = this.context.createGain()
    filter.type = 'lowpass'
    filter.frequency.value = 520
    filter.Q.value = 4
    modulation.type = 'sine'
    modulation.frequency.value = 5.2
    modulationDepth.gain.value = 7
    output.gain.setValueAtTime(0.001, now)
    const syllables = [0, 0.42, 0.9, 1.45, 1.82, 2.18, 2.55, 2.96, 3.34]
    syllables.forEach((offset, index) => {
      output.gain.setValueAtTime(0.001, now + offset)
      output.gain.exponentialRampToValueAtTime(index === 2 ? 0.14 : 0.085, now + offset + 0.045)
      output.gain.exponentialRampToValueAtTime(0.001, now + offset + 0.32)
    })
    const frequencies = [48, 72, 96]
    frequencies.forEach((frequency, index) => {
      const oscillator = this.context!.createOscillator()
      oscillator.type = index === 0 ? 'sawtooth' : 'triangle'
      oscillator.frequency.value = frequency
      modulation.connect(modulationDepth).connect(oscillator.detune)
      oscillator.connect(filter)
      oscillator.start(now)
      oscillator.stop(now + 4.4)
    })
    filter.connect(output).connect(this.voice)
    modulation.start(now)
    modulation.stop(now + 4.4)
  }

  setBonusShipActive(active: boolean): void {
    if (!active) {
      if (!this.context || !this.bonusShipEngine) return
      const now = this.context.currentTime
      this.bonusShipEngine.output.gain.cancelScheduledValues(now)
      this.bonusShipEngine.output.gain.setTargetAtTime(0.001, now, 0.06)
      this.bonusShipEngine.oscillators.forEach(oscillator => oscillator.stop(now + 0.35))
      this.bonusShipEngine.modulation.stop(now + 0.35)
      this.bonusShipEngine = undefined
      return
    }
    if (!this.context || !this.effects || this.bonusShipEngine) return
    const now = this.context.currentTime
    const output = this.context.createGain()
    const carrier = this.context.createOscillator()
    const harmonic = this.context.createOscillator()
    const modulation = this.context.createOscillator()
    const modulationDepth = this.context.createGain()
    carrier.type = 'sawtooth'
    carrier.frequency.setValueAtTime(76, now)
    harmonic.type = 'triangle'
    harmonic.frequency.setValueAtTime(152, now)
    modulation.type = 'sine'
    modulation.frequency.setValueAtTime(5.5, now)
    modulationDepth.gain.setValueAtTime(12, now)
    modulation.connect(modulationDepth).connect(carrier.frequency)
    output.gain.setValueAtTime(0.001, now)
    output.gain.exponentialRampToValueAtTime(0.075, now + 0.18)
    carrier.connect(output)
    harmonic.connect(output)
    output.connect(this.effects)
    carrier.start(now)
    harmonic.start(now)
    modulation.start(now)
    this.bonusShipEngine = { oscillators: [carrier, harmonic], modulation, output }
  }

  beat(frenzy: boolean): void {
    const now = performance.now()
    const interval = frenzy ? 118 : 172
    if (now - this.beatTimer < interval) return
    this.beatTimer = now
    const step = this.musicStep++
    const progression = frenzy ? [110, 131, 147, 165] : [82.41, 98, 110, 73.42]
    const root = progression[Math.floor(step / 8) % progression.length]
    const arpeggio = frenzy ? [1, 1.5, 2, 2.5, 3, 2.5, 2, 1.5] : [1, 1.25, 1.5, 2, 1.5, 1.25, 2, 1.5]
    this.tone(root * arpeggio[step % 8] * 2, interval / 1000 * 1.35, step % 2 ? 'triangle' : 'square', frenzy ? 0.048 : 0.038, this.music)
    if (step % 4 === 0) {
      this.tone(root, frenzy ? 0.34 : 0.48, 'sawtooth', frenzy ? 0.095 : 0.075, this.music)
      this.tone(root / 2, 0.28, 'square', 0.045, this.music)
      this.noise(0.065, 0.045, this.music, 120)
    }
    if (step % 8 === 4) this.noise(0.11, frenzy ? 0.052 : 0.04, this.music, 1450)
    if (step % 8 === 6) this.tone(root * 4, 0.18, 'sine', 0.035, this.music)
    if (step % 16 === 0) {
      this.tone(root * 2, 1.8, 'triangle', 0.027, this.voice)
      this.tone(root * 3, 1.65, 'sine', 0.021, this.voice)
      this.tone(root * 4, 1.5, 'sine', 0.016, this.voice)
    }
  }
}

export const AudioManager = new ProceduralAudio()
