import { BALANCE } from './config'
import type { StageDefinition } from './types'

export function scoreAttackStage(wave = 0): StageDefinition {
  return {
    stage: 0,
    name: 'Score Attack',
    kind: 'formation',
    rows: 5,
    columns: 10,
    time: BALANCE.scoreAttackSeconds,
    healthScale: 1 + wave * 0.08,
    speedScale: 1 + wave * 0.18,
    fireScale: 1,
  }
}