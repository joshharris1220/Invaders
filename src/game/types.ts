export type GameMode = 'score'
export type Difficulty = 'rookie' | 'arcade' | 'expert'
export type PlayerId = 1 | 2
export type PowerUpType = 'bomb' | 'missiles' | 'pierce' | 'spread' | 'rapid' | 'shield' | 'freeze' | 'repair' | 'surge' | 'chain'

export interface GameOptions {
  mode: GameMode
  players: 1 | 2
  difficulty: Difficulty
  startStage: number
}

export interface AccessibilitySettings {
  master: number
  music: number
  effects: number
  voice: number
  sensitivity: number
  deadZone: number
  acceleration: boolean
  shake: number
  particles: number
  led: number
  bloom: number
  reducedMotion: boolean
  reducedFlash: boolean
  colorblind: boolean
  tickets: boolean
}

export interface PlayerStats {
  id: PlayerId
  score: number
  shots: number
  hits: number
  kills: number
  ufos: number
  largestChain: number
  integrity: number
}

export interface RunResult {
  options: GameOptions
  players: PlayerStats[]
  teamScore: number
  bonusTarget: number
  bonusReached: boolean
  stage: number
  victory: boolean
}

export interface StageDefinition {
  stage: number
  name: string
  kind: 'formation' | 'ufo' | 'sequence' | 'bombers' | 'defense' | 'armor' | 'frenzy' | 'chain' | 'accuracy' | 'repair' | 'cloak' | 'elite' | 'finale'
  rows: number
  columns: number
  time: number
  healthScale: number
  speedScale: number
  fireScale: number
}

export const DEFAULT_SETTINGS: AccessibilitySettings = {
  master: 0.8,
  music: 0.55,
  effects: 0.8,
  voice: 0.75,
  sensitivity: 1,
  deadZone: 0.18,
  acceleration: true,
  shake: 0.7,
  particles: 0.8,
  led: 0.34,
  bloom: 0.7,
  reducedMotion: false,
  reducedFlash: false,
  colorblind: false,
  tickets: true,
}