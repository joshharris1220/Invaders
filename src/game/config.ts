export const WORLD = { width: 1080, height: 1920, cannonY: 1770, shieldY: 1515 } as const

export const BALANCE = {
  player: {
    fireInterval: 78,
    rapidInterval: 50,
    shotRadius: 50,
    heatPerShot: 0.072,
    coolPerSecond: 0.42,
    maxIntegrity: 3,
  },
  formation: {
    baseSpeed: 62,
    descent: 54,
    edgePadding: 74,
    frenzyMultiplier: 2.05,
  },
  enemies: {
    baseFireInterval: 1450,
    boltSpeed: 620,
    missileSpeed: 940,
    bombSpeed: 390,
  },
  score: {
    small: 100,
    standard: 140,
    armored: 260,
    shielded: 220,
    bomb: 80,
    projectile: 45,
    ufo: 1250,
    frenzyMultiplier: 1.5,
    dangerMultiplier: 1.4,
    bonusTarget: 50000,
    highScoreThreshold: 1000,
  },
  frenzy: {
    lowerY: 1250,
    remainingRatio: 0.22,
    scoreTimeRemaining: 16,
  },
  powerUps: {
    dropChance: 0.09,
    duration: 9000,
    weights: { bomb: 12, missiles: 10, pierce: 9, spread: 12, rapid: 14, shield: 12, freeze: 10, repair: 5, surge: 10, chain: 6 },
  },
  particles: { maximum: 360 },
  scoreAttackSeconds: 70,
} as const

export const COLORS = {
  red: 0xff365e,
  blue: 0x29b6ff,
  cyan: 0x39f6f0,
  yellow: 0xffe74a,
  green: 0x72ff70,
  orange: 0xff8b3d,
  magenta: 0xff4bd8,
  white: 0xffffff,
  ink: 0x050711,
} as const

export const DIFFICULTY_SCALE = {
  rookie: { health: 0.8, speed: 0.82, fire: 0.72 },
  arcade: { health: 1, speed: 1, fire: 1 },
  expert: { health: 1.3, speed: 1.22, fire: 1.3 },
} as const
