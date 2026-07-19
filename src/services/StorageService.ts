import { DEFAULT_SETTINGS, type AccessibilitySettings, type RunResult } from '../game/types'

const SETTINGS_KEY = 'invader-frenzy.settings.v1'
const PROGRESS_KEY = 'invader-frenzy.progress.v1'
const SCORES_KEY = 'invader-frenzy.scores.v1'

function read<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key)
    return raw ? Object.assign(Array.isArray(fallback) ? [] : {}, fallback, JSON.parse(raw)) as T : fallback
  } catch {
    return fallback
  }
}

function write(key: string, value: unknown): void {
  try { localStorage.setItem(key, JSON.stringify(value)) } catch { /* Storage may be blocked. */ }
}

export const StorageService = {
  settings: (): AccessibilitySettings => read(SETTINGS_KEY, { ...DEFAULT_SETTINGS }),
  saveSettings: (settings: AccessibilitySettings): void => write(SETTINGS_KEY, settings),
  unlockedStage: (): number => read(PROGRESS_KEY, { stage: 1 }).stage,
  unlock(stage: number): void {
    write(PROGRESS_KEY, { stage: Math.max(this.unlockedStage(), Math.min(50, stage)) })
  },
  scores: (): RunResult[] => read<RunResult[]>(SCORES_KEY, []),
  addScore(result: RunResult): number {
    const scores = this.scores()
    scores.push(result)
    scores.sort((a, b) => b.teamScore - a.teamScore)
    write(SCORES_KEY, scores.slice(0, 10))
    return scores.indexOf(result) + 1
  },
}