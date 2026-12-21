import type {
  AbilityHudSnapshot,
  AbilityId,
  AbilityRuntimeState,
} from './abilities';
import type { CosmeticEffectsRuntime } from './cosmeticEffects';
import type { EffectId, EquippedAccessoriesMap } from './cosmetics';
import type { DifficultyId } from './difficulty';
import type { GhostFacingBalancer } from './ghostFacing';
import type {
  HelperCompanionHudInfo,
  HelperCompanionState,
  HelperId,
} from './helperCompanion';
import type { RearSpawnZone, SpawnZoneBalancer } from './spawnZones';
import type { SwampDeformationMesh } from './swampDeformationMesh';

export type GamePhase = 'title' | 'playing' | 'paused' | 'gameover';

export type GameOverReason = 'time' | 'escaped_limit' | 'completed';

export type SwampDropKind = 'life' | 'gold';

export interface SwampDropItem {
  id: number;
  kind: SwampDropKind;
  /** World X coordinate on the swamp surface */
  x: number;
  /** World Y coordinate on the swamp surface */
  y: number;
  /** Coin amount for 'gold', or 1 for 'life' */
  amount: number;
  /** Source ghost ID that spawned this drop (for anti-duplicate auditing) */
  sourceGhostId: number;
  /** Elapsed visibility age in seconds */
  age: number;
  /** Total time before disappearing if uncollected (seconds) */
  maxLife: number;
  /** True once tapped and collected (guarantees strictly once collection) */
  collected: boolean;
  /** Short post-collection pop animation progress (0 while uncollected, >0..1 while animating out) */
  collectAnim: number;
  /** Deterministic pulse/bob phase offset */
  bobPhase: number;
  /** True for staged Level 6 Gold Magnet interactive demo coins (paused until player taps Magnet) */
  isIntroDemoDrop?: boolean;
  /** Optional stagger delay (seconds) before Magnet begins pulling this coin so streams look crisp */
  magnetDelaySec?: number;
}

export interface ItemIntroDemoState {
  level: number;
  abilityId: AbilityId;
  phase: 'staging' | 'awaiting_use' | 'effect_playing';
  effectElapsedSec: number;
  stagedDropIds: number[];
  stagedGhostIds: number[];
  shieldDemoTriggered?: boolean;
}

export type GhostKind =
  | 'normal'
  | 'small'
  | 'tall'
  | 'fat'
  | 'approacher'
  | 'rare'
  | 'giant'
  | 'scary'
  | 'scholar'
  | 'fiery'
  | 'prankster'
  | 'wealthy'
  | 'angry_boss'
  | 'poison_balloon'
  | 'swamp_monster';

export type DefeatedBossKind =
  | 'rare'
  | 'giant'
  | 'angry_boss'
  | 'poison_balloon'
  | 'swamp_monster';

export type DefeatedBossState = Record<DefeatedBossKind, boolean>;

export type EarlyIntroGhostKind = 'normal' | 'small' | 'approacher' | 'tall' | 'fat';

export type SecondGroupIntroGhostKind =
  | 'scholar'
  | 'scary'
  | 'fiery'
  | 'prankster'
  | 'wealthy';

export type SeenGhostIntroKey =
  | EarlyIntroGhostKind
  | SecondGroupIntroGhostKind
  | 'level6'
  | 'group11';

export type SeenGhostIntrosState = Record<SeenGhostIntroKey, boolean>;

/**
 * Strictly separates standard regular ghosts, Level 15+ Special 4-tap Rare Ghost encounters,
 * and post-defeat milestone Boss regular appearances (L15/25/35/45+).
 */
export type GhostEncounterCategory = 'standard' | 'rare_special' | 'defeated_boss';

export type BossAttackPhase = 'approach' | 'idle' | 'windup' | 'strike' | 'recover';

export type PranksterStage =
  | 'first_rise'
  | 'first_tease'
  | 'fake_sink'
  | 'fake_wait'
  | 'real';

export type GhostLifecycle =
  | 'bubbling'
  | 'rising'
  | 'hovering'
  | 'sinking'
  | 'dying';

export type GhostMovementMode = 'emerge' | 'approach';

export type ApproachStage = 'approaching' | 'holding' | 'striking' | 'retreating';

export interface ApproachMotion {
  /** 0 = emerging at distant swamp horizon, 1 = front foreground edge */
  progress: number;
  /** Seconds to traverse from distant swamp (0) to foreground edge (1) */
  duration: number;
  /** Perspective lane (-0.82 .. +0.82) relative to screen center vanishing corridor */
  lane: number;
  /** Small 0..1 variation in distant starting depth */
  startDepthJitter: number;
  /** Organic horizontal weaving frequency */
  swayFreq: number;
  /** Phase offset for organic sway & bob */
  swayPhase: number;
  /** Live perspective scale factor (~0.425 far -> ~1.24 foreground) */
  perspectiveScale: number;
  /** Live projected screen X */
  screenX: number;
  /** Live projected screen Y */
  screenY: number;
  /** Live surface wake strength (0..1) while gliding over the swamp */
  wakeStrength: number;
  /** Live normalized 1/Z depth progression (0 = distant horizon, 1 = foreground) */
  depthCurve?: number;
  /** Live visual prominence factor (0 = distant subtle silhouette, 1 = crisp bold foreground) */
  depthProminence?: number;
  /** Live analytical 1/Z^2 normalized apparent screen speed (0..1) */
  apparentSpeed?: number;
  /** Distant swamp emergence origin X (px) for perspective trailing wake convergence */
  originX?: number;
  /** Distant swamp emergence origin Y (px) for perspective trailing wake convergence */
  originY?: number;
  /** Current 4-stage approach lifecycle: back-to-front travel -> front hold -> lunge strike -> visual swamp sink */
  approachStage?: ApproachStage;
  /** Elapsed foreground hold time at final size/position before lunge strike (seconds) */
  holdTimer?: number;
  /** Configured fair foreground hold duration before lunge strike starts (seconds) */
  holdDuration?: number;
  /** Elapsed brief foreground attack lunge timer (seconds) */
  strikeTimer?: number;
  /** Configured foreground attack lunge duration (seconds) */
  strikeDuration?: number;
  /** True once the foreground strike impact has fired strictly once */
  strikeLanded?: boolean;
  /** Elapsed smooth retreat/submerge animation time back into the swamp (seconds) */
  retreatTimer?: number;
  /** Configured smooth retreat/submerge animation duration (seconds) */
  retreatDuration?: number;
  /** Balanced rear swamp spawn corridor ('left' | 'center' | 'right') */
  spawnZone?: RearSpawnZone;
  /** Optional character widthScale for exact edge-safe horizontal clamping */
  widthScale?: number;
}

export interface SpawnPoint {
  id: number;
  /** Normalized 0..1 coordinates used for deterministic layout calculations */
  nx: number;
  ny: number;
  /** Pixel center of the swamp emergence pocket */
  x: number;
  y: number;
  /** Perspective depth row (0 = far, 1 = mid, 2 = near) */
  row: 0 | 1 | 2;
  /** Visual scale multiplier based on depth & viewport */
  scale: number;
  /** Horizontal radius of the swamp surface cleft in px */
  poolRadiusX: number;
  /** Vertical radius of the swamp surface cleft in px */
  poolRadiusY: number;
  /** Seed for deterministic reeds / organic surface curves around this spot */
  decorSeed: number;
  /** Rear swamp horizontal spawn region ('left' | 'center' | 'right') */
  spawnZone?: RearSpawnZone;
}

/**
 * Live ephemeral deformation state of the swamp surface where a ghost is emerging or closing:
 * - tremor: pre-emergence localized organic upward surface swell (0..1)
 * - parting: 0 (flat uninterrupted swamp) .. 1 (naturally parted left & right)
 * - emergeProgress: mirrored ghost emergence height (0..1) for seamless base integration
 * - splashImpulse: decaying liquid splash energy triggered when a ghost drops back in
 */
export interface PoolSurfaceState {
  spawnId: number;
  tremor: number;
  parting: number;
  emergeProgress: number;
  splashImpulse: number;
  splashAge: number;
  /** True when driven by a forward-moving approaching ghost (renders trailing perspective wake) */
  isApproaching?: boolean;
}

/**
 * Small ambient swamp bubbles forming and popping at random points across the bog surface.
 */
export interface SwampBubble {
  active: boolean;
  x: number;
  y: number;
  radius: number;
  maxRadius: number;
  life: number;
  maxLife: number;
  popped: boolean;
}

/**
 * Minimalist flat-matte surface fleck / micro-ripple drifting across the entire swamp
 * in response to the 2D global deformation velocity field so distant water flow is visibly alive.
 */
export interface SwampSurfaceFleck {
  /** Current world X inside the swamp basin */
  x: number;
  /** Current world Y inside the swamp basin (always >= live horizon + margin) */
  y: number;
  /** Normalized rest anchor (0..1) used to gently re-seed if a fleck exits bounds */
  homeNx: number;
  homeNy: number;
  /** Minimal flat-matte dash half-length in px (2.2..6.5) */
  halfLen: number;
  /** Deterministic phase for subtle breathing shimmer */
  phase: number;
  /** Palette tone strictly within existing muted/light palette */
  tone: 'muted' | 'light';
}

export interface GhostEntity {
  id: number;
  spawnId: number;
  kind: GhostKind;
  /** 'emerge' = classic organic swamp rise/sink; 'approach' = 3D-perspective forward approach */
  movementMode: GhostMovementMode;
  /** Dedicated motion state populated only when movementMode === 'approach' */
  approach?: ApproachMotion;
  /** Assigned rear swamp spawn zone ('left' | 'center' | 'right') for non-boss ghosts */
  spawnZone?: RearSpawnZone;
  lifecycle: GhostLifecycle;
  /** Elapsed time inside the current lifecycle phase (seconds) */
  phaseTime: number;
  /** Duration of the current lifecycle phase (seconds) */
  phaseDuration: number;
  /** Total time alive for smooth sinusoidal idle motion */
  age: number;
  /** Normalized emergence height: 0 = submerged below surface, 1 = fully risen */
  emergeProgress: number;
  /** Squash & stretch factors for responsive animation */
  scaleX: number;
  scaleY: number;
  /** Slight horizontal drift/tilt during hover or squash-pop */
  tilt: number;
  /** Extra horizontal animation offset (px, scaled) for darting/swaying animations */
  offsetX: number;
  /** Extra vertical animation offset (px, scaled) for hopping/levitating animations */
  offsetY: number;
  /** Visual opacity 0..1 (fades rapidly at pop-burst) */
  opacity: number;
  /** Remaining white hit-flash duration (seconds) */
  hitFlash: number;
  /** True once the ghost has been caught (prevents any duplicate scoring) */
  caught: boolean;
  /** True when caught by an active Helper Companion (produces zero EXP/Gold/Combo) */
  caughtByHelper?: boolean;
  /** Emergence progress recorded at moment of catch so death fall never snaps upward */
  deathStartEmerge: number;
  /** True once the dying ghost has reached its mid-air squash-pop burst */
  burstTriggered: boolean;
  /** True once the squashed dying ghost has fallen back into the swamp surface */
  splashdownTriggered: boolean;
  /** Damped jelly spring amplitude for organic squash & stretch wobble */
  jellyAmp: number;
  /** Damped jelly spring oscillation phase */
  jellyPhase: number;
  /** Remaining taps required to catch this ghost (1 for normal/small/approacher, 2 for tall, 3 for fat) */
  hp: number;
  /** Maximum taps required to catch this ghost */
  maxHp: number;
  /** Brief active non-lethal tap recoil timer for multi-hit ghosts (seconds) */
  hitRecoilTimer: number;
  /** Points awarded when caught */
  points: number;
  /** Per-ghost movement animation speed multiplier (ramps with level & agile variants) */
  speedMultiplier: number;
  /** Deterministic phase offset for floating sway and bobbing */
  wobbleSeed: number;
  /** Visual-only horizontal mirror orientation (false = original, true = horizontally flipped) */
  mirrored?: boolean;
  /** Whether this ghost is an ambient decorative ghost on the title screen */
  ambient?: boolean;
  /** True when gracefully cleared during a level transition (should not count as missed) */
  noMissPenalty?: boolean;
  /** True ONLY for temporary attention-grabbing ghosts spawned during the pre-item-intro density surge */
  isIntroSurgeGhost?: boolean;
  /** True for Level 2-5 interactive playable demo ghosts that stay alive until the player taps the item */
  isIntroDemoGhost?: boolean;
  /** True once a real MISS has been processed for this ghost (prevents duplicate miss triggers) */
  missHandled?: boolean;
  /** True when spawned during active Magic Lantern so it completes natural swamp emergence before freezing */
  lanternAllowEmerge?: boolean;
  /** True when this ghost is a multi-hit Swamp King Boss encounter */
  isBoss?: boolean;
  /** Distinguishes standard ghosts, Level 15+ Special 4-tap Rare encounters, and defeated-Boss regular forms */
  encounterCategory?: GhostEncounterCategory;
  /** Dedicated Boss HP, distant-to-foreground approach, foreground attack cycle, and damage recoil state */
  boss?: BossMotionState;
  /** Korkunç Hayalet: remaining claw swipe counter-attack visual duration (seconds) */
  attackTimer?: number;
  /** Korkunç Hayalet: world X/Y tap point targeted by the non-lethal claw swipe */
  attackTargetX?: number;
  attackTargetY?: number;
  /** Korkunç Hayalet: brief post-hit backward retreat animation timer (seconds) */
  retreatTimer?: number;
  /** Ateşli Hayalet: smooth lateral dodge velocity, offset, and tap-1 escape dash state */
  dodgeVelX?: number;
  dodgeOffsetX?: number;
  dodgeCooldown?: number;
  fieryDodgeTimer?: number;
  fieryDodgeDuration?: number;
  fieryDodgeStartOffsetX?: number;
  fieryDodgeTargetOffsetX?: number;
  fieryDodgeDir?: -1 | 1;
  /** Şakacı Hayalet: two-stage fakeout state ('first_rise' -> 'first_tease' -> 'fake_sink' -> 'fake_wait' -> 'real') */
  prankStage?: PranksterStage;
  /** Bilgin Hayalet: smooth 0..1 head-lift peek factor when glancing up from its book */
  scholarPeek?: number;
  /** Zengin Hayalet: deterministic coin spin phase */
  coinOrbitPhase?: number;
  /** Buzul Hayalet: remaining freeze duration from helper burst (seconds, stays tappable) */
  helperFreezeTimer?: number;
  /** Buzul Hayalet: remaining slow duration from ice wave (seconds, slows motion while staying tappable) */
  helperSlowTimer?: number;
  /** Elektrik Hayalet: remaining AoE electric field stun duration (seconds, pauses motion while staying tappable) */
  helperStunTimer?: number;
  /** Captured emergeProgress at moment of level-complete retreat so ghost sinks smoothly from current height */
  retreatStartEmerge?: number;
}

export interface BossConfig {
  level: number;
  tier: number;
  kind: GhostKind;
  name: string;
  maxHp: number;
  approachDuration: number;
  swayFreq: number;
  swayAmpScale: number;
  knockbackStep: number;
  baseRewardPoints: number;
  timeLimitSeconds: number;
  sizeScale: number;
}

export interface BossMotionState {
  tier: number;
  kind?: GhostKind;
  name: string;
  hp: number;
  maxHp: number;
  /** 0 = small distant swamp emergence, BOSS_ENGAGE_PROGRESS = full imposing foreground loom */
  approachProgress: number;
  approachDuration: number;
  lane: number;
  swayFreq: number;
  swayAmpScale: number;
  swayPhase: number;
  knockbackStep: number;
  sizeScale: number;
  perspectiveScale: number;
  depthCurve: number;
  depthProminence: number;
  /** Short active damage recoil / tremor timer (seconds) */
  damageRecoilTimer: number;
  /** Brief health-bar hit flash timer (seconds) */
  hitBarFlash: number;
  /** Horizontal pushback offset on hit (decays smoothly) */
  knockbackX: number;
  /** Vertical recoil hop on hit (decays smoothly) */
  knockbackLift: number;
  /** Directional recoil tilt on hit (decays smoothly) */
  recoilTilt: number;
  screenX: number;
  screenY: number;
  originX: number;
  originY: number;
  /** One-time per-cycle guard preventing duplicate escape/attack triggers */
  escapeTriggered: boolean;
  /** Total genuine attacks/escapes performed by this active Boss */
  escapeCount: number;
  /** Legacy submerge timer (kept at 0 under foreground Boss attack system) */
  reemergeDelay: number;
  /** Active foreground combat attack state machine */
  attackPhase: BossAttackPhase;
  /** Countdown timer (seconds) inside the active attack phase */
  attackTimer: number;
  /** Difficulty-calibrated cooldown between Boss foreground attacks (seconds) */
  attackCooldown: number;
  /** Difficulty-calibrated telegraph windup duration (seconds) */
  attackWindupDuration: number;
  /** Difficulty-calibrated forward strike lunge duration (seconds) */
  attackStrikeDuration: number;
  /** Difficulty-calibrated recovery duration back to foreground stance (seconds) */
  attackRecoverDuration: number;
  /** Difficulty-calibrated approach speed scale from distant swamp to foreground */
  approachSpeedScale: number;
  /** Atomic once-per-attack guard ensuring a single attack increments escape count strictly once */
  attackImpactApplied: boolean;
  /** Total foreground attacks completed by this active Boss */
  attackCount: number;
  /** Normalized 0..1 windup tension progress for visual telegraph */
  attackWindup: number;
  /** Normalized 0..1 forward strike lunge displacement for unmistakable attack animation */
  attackLunge: number;
}

export interface BossHudInfo {
  tier: number;
  name: string;
  hp: number;
  maxHp: number;
  approaching: boolean;
  defeated: boolean;
  attackPhase?: BossAttackPhase;
  attackCount?: number;
  attackCooldownRemaining?: number;
}

export interface BossDefeatInfo {
  tier: number;
  name: string;
  level: number;
  nextLevel: number | null;
  rewardPoints: number;
}

export interface Particle {
  active: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  life: number;
  maxLife: number;
  gravity: number;
  color: string;
  kind: 'splash' | 'ectoplasm' | 'bubble' | 'burst' | 'page' | 'flame' | 'coin';
  /** Optional rotation angle & spin rate for flying book pages & spinning coins */
  rotation?: number;
  spin?: number;
  /** Optional HUD flight target coordinates for coin magnet arc */
  targetX?: number;
  targetY?: number;
}

export interface Ripple {
  active: boolean;
  x: number;
  y: number;
  radiusX: number;
  radiusY: number;
  maxRadiusX: number;
  life: number;
  maxLife: number;
  color: string;
  /** 'water' for elliptical surface ripples, 'pop' for circular mid-air burst shockwave */
  shape: 'water' | 'pop';
}

export interface FloatingText {
  active: boolean;
  x: number;
  y: number;
  vy: number;
  text: string;
  life: number;
  maxLife: number;
  color: string;
}

export interface MistMote {
  nx: number;
  ny: number;
  phase: number;
  speedX: number;
  speedY: number;
  radius: number;
}

export interface LevelTransitionInfo {
  /** Level number that was just completed (e.g., 1 when advancing to Level 2) */
  completedLevel: number;
  level: number;
  /** Cumulative total score required to complete this new level (previous score + requiredPoints) */
  targetScore: number;
  /** Additional points benchmark retained for compatibility */
  requiredPoints: number;
  /** EXP required to complete this new level */
  requiredXp: number;
  tierTitle: string;
  unlockNotice: string | null;
}

export interface NewGhostUnlockBanner {
  kind: GhostKind;
  name: string;
  abilitySummary: string;
  basePoints: number;
  requiredHits: number;
  unlockLevel: number;
}

export interface ExpGainNotice {
  id: number;
  ghostKind: GhostKind;
  baseXp: number;
  difficulty: DifficultyId;
  difficultyLabel: string;
  difficultyMultiplier: number;
  comboMultiplier: number;
  earnedXp: number;
  isBoss?: boolean;
}

export type LevelIntroVariant =
  | 'ghost_unlock'
  | 'group_unlock'
  | 'boss_intro'
  | 'level_start';

export interface LevelIntroGhostItem {
  kind: GhostKind;
  name: string;
  requiredHits: number;
  note?: string;
}

export interface LevelIntroNotice {
  id: number;
  /** Stable semantic identifier for the level notification (e.g. 'level-2-small', 'level-6-all-ghosts', 'level-10-boss-rare') */
  noticeKey: string;
  variant: LevelIntroVariant;
  level: number;
  completedLevel?: number | null;
  badge: string;
  title: string;
  message: string;
  ghostKind?: GhostKind;
  /** Dynamically read from CHARACTER_REGISTRY[kind].requiredHits or getBossConfig(level).maxHp */
  requiredHits?: number;
  poolNote?: string;
  groupGhosts?: LevelIntroGhostItem[];
  bossHp?: number;
  bossAttackWarning?: string;
  /** Consolidated gameplay tip text folded directly into the ghost or Boss notification card */
  tipText?: string;
  requiredXp?: number;
  /** Display duration in seconds matching smooth CSS enter/exit animation */
  durationSec?: number;
}

export interface AdminGhostSpawnOptions {
  /** Optional normalized horizontal spawn position (0.14..0.86) */
  nx?: number;
  /** Optional test-only speed multiplier (0.4..2.5); never mutates CHARACTER_REGISTRY */
  speedMultiplier?: number;
  /** Optional spawn count for batch testing (1..5) */
  count?: number;
  /** Optional movement mode override ('emerge' | 'approach') */
  movementMode?: GhostMovementMode;
  /** Optional encounter category override (e.g. 'rare_special' for L15+ 4-tap Rare Ghost testing) */
  encounterCategory?: GhostEncounterCategory;
}

export type AdminIntroTriggerRequest =
  | { variant: 'level_start'; level: number }
  | { variant: 'ghost_unlock'; level: 1 | 2 | 3 | 4 | 5 | 11 | 12 | 13 | 14 | 15 }
  | { variant: 'group_unlock' }
  | { variant: 'boss_intro'; level: 10 | 20 | 30 | 40 | 50 };

export interface NewGhostRunCounts {
  giant: number;
  scary: number;
  scholar: number;
  fiery: number;
  prankster: number;
  wealthy: number;
}

export interface RunSummary {
  score: number;
  bestScore: number;
  isNewBest: boolean;
  difficulty: DifficultyId;
  difficultyMultiplier: number;
  levelReached: number;
  caughtCount: number;
  missedCount: number;
  maxCombo: number;
  accuracy: number;
  durationSec: number;
  runId: number;
  earnedXp: number;
  earnedCoins: number;
  earnedLives: number;
  goldDropsCollected: number;
  goldDropCoins: number;
  maxEscapedGhosts: number;
  gameOverReason: GameOverReason;
  reviveUsedInSession: boolean;
  newGhostCounts: NewGhostRunCounts;
  /** True when this run was launched from the isolated Admin Test Panel */
  isAdminTest?: boolean;
  /** Remaining run lives when round ended (0 when escaped-ghost quota exhausted all 3 lives) */
  livesRemaining?: number;
}

export interface HudSnapshot {
  phase: GamePhase;
  difficulty: DifficultyId;
  difficultyMultiplier: number;
  level: number;
  levelCaught: number;
  /** Points earned inside the current level (resets to 0 on level completion; includes COMBO bonuses) */
  levelScore: number;
  /** Preserved total score when entering the current level */
  levelStartScore: number;
  /** Additional points required inside the current level */
  levelRequiredPoints: number;
  /** Cumulative total score target to complete the current level (levelStartScore + levelRequiredPoints) */
  levelTarget: number;
  /** Points remaining until the current level target is reached: max(0, levelRequiredPoints - levelScore) */
  levelRemaining: number;
  levelTransition: LevelTransitionInfo | null;
  score: number;
  bestScore: number;
  timeRemaining: number;
  caughtCount: number;
  missedCount: number;
  /** Escaped ghost limit for the active difficulty (BEBEK: 50, ÇOCUK: 40, ERGEN: 30, YETİŞKİN: 20, USTA: 10) */
  maxEscapedGhosts: number;
  gameOverReason: GameOverReason | null;
  /** True once the max-1 rewarded ad revive has been consumed in this game session */
  reviveUsedInSession: boolean;
  /** Active run lives remaining (starts at 3 full lives per run; 0 triggers Game Over) */
  lives: number;
  /** Maximum starting run lives displayed in the HUD heart bar (3) */
  maxLives: number;
  /** Extra lives collected via rare swamp life drops during this active run */
  runLivesCollected: number;
  /** Trigger counter incremented whenever a rare Life drop is tapped */
  lifeGainTick: number;
  /** Trigger counter incremented strictly once whenever a life is lost via escaped-ghost quota */
  lifeLossTick: number;
  streak: number;
  maxCombo: number;
  /** Active combo multiplier (1..5) */
  comboMultiplier: number;
  /** Next multiplier tier (2..5) or null at max x5 */
  comboNextMultiplier: number | null;
  /** Cumulative streak milestone for next multiplier tier (5, 10, 15, 20) or null at max x5 */
  comboNextThreshold: number | null;
  /** Progress catches within current 5-step combo tier (0..5) */
  comboProgressInTier: number;
  /** Catches required per combo multiplier tier (5) */
  comboStepSize: number;
  /** Active combo break animation countdown (>0 right after a real miss resets streak) */
  comboBreakActive: boolean;
  /** Previous multiplier before combo broke (e.g., 2, 3, 4, 5) */
  comboBreakPrevMultiplier: number;
  /** Active combo level-up celebration countdown (>0 right after reaching x2/x3/x4/x5) */
  comboLevelUpActive: boolean;
  /** EXP earned inside the current level (carries overflow across level-ups; drives level progression) */
  levelXp: number;
  /** EXP required inside the current level to advance to the next level (difficulty-independent) */
  levelRequiredXp: number;
  /** Current level EXP completion percentage (0..100) */
  levelXpPercent: number;
  /** Remaining EXP needed to reach the next level (0 at Level 50 max level) */
  levelXpRemaining: number;
  /** True at Level 50 (final game level — no Level 51) */
  isMaxLevel: boolean;
  /** Active short EXP gain notification with multiplier breakdown */
  lastExpGain: ExpGainNotice | null;
  /** Active non-blocking level start / ghost unlock / group unlock / boss encounter intro card */
  levelIntro: LevelIntroNotice | null;
  /** XP earned during the active run (separate from score & coins) */
  runXp: number;
  /** Coins earned during the active run (separate from score & XP) */
  runCoins: number;
  /** Trigger counter incremented whenever coins are earned so HUD plays a subtle coin pop */
  coinGainTick: number;
  /** Last coin drop amount for brief +N HUD callout */
  lastCoinGain: number;
  /** Active "YENİ HAYALET AÇILDI!" notification banner (Levels 1–5) */
  newGhostUnlock: NewGhostUnlockBanner | null;
  /** Active Boss encounter readout (null on regular non-boss levels) */
  boss: BossHudInfo | null;
  /** Short celebration notice displayed right after defeating a Boss */
  bossDefeat: BossDefeatInfo | null;
  /** True when the active session was launched via the isolated Admin Test Panel */
  isAdminTest?: boolean;
  /** Test-only speed multiplier active in Admin Test Mode (1.0 in normal gameplay) */
  adminSpeedMultiplier?: number;
  /** Active Helper Companion HUD readout (null when no helper is equipped) */
  helperCompanion: HelperCompanionHudInfo | null;
  /** Active ability runtime snapshot for the compact in-game Ability Bar */
  abilities: AbilityHudSnapshot;
  /** True during the ~1s pre-item-intro transition effect & temporary ghost surge */
  itemIntroSurgeActive?: boolean;
  /** Active interactive Level 2-6 item demo level/ability (if awaiting player tap or playing effect) */
  activeItemDemoLevel?: number | null;
  activeItemDemoAbilityId?: AbilityId | null;
  summary: RunSummary | null;
}

export interface GhostVisualBounds {
  /** Center X of the ghost body */
  cx: number;
  /** Center Y of the ghost body */
  cy: number;
  /** Visual half-width */
  rx: number;
  /** Visual half-height */
  ry: number;
  /** Full sprite width in px */
  width: number;
  /** Full sprite height in px */
  height: number;
  /** Waterline Y of the spawn pocket (clip boundary) */
  waterlineY: number;
  /** Vertical center of the visible above-water hitbox */
  hitCy: number;
  /** Forgiving pointer/touch hit radius X */
  hitRx: number;
  /** Forgiving pointer/touch hit radius Y */
  hitRy: number;
}

export interface TapResult {
  hit: boolean;
  ghostId?: number;
  ghostKind?: GhostKind;
  basePoints: number;
  combo: number;
  pointsAwarded: number;
  leveledUpTo?: number;
  /** True when a non-lethal tap damaged a multi-hit regular ghost (Uzun/Şişman) */
  partialHit?: boolean;
  /** Remaining taps on a multi-hit regular ghost after this tap */
  ghostHp?: number;
  /** Maximum taps required for this regular ghost */
  ghostMaxHp?: number;
  /** True when this tap damaged or defeated an active Boss */
  bossHit?: boolean;
  /** True when this tap dealt the final killing blow to the Boss */
  bossDefeated?: boolean;
  bossHp?: number;
  bossMaxHp?: number;
  /** XP awarded on this catch (5 normal, 30 Bilgin; 0 on partial/miss) */
  xpAwarded?: number;
  /** Coins awarded on this catch (5-10 Zengin; 0 otherwise) */
  coinsAwarded?: number;
  /** True when this catch stepped the combo multiplier up to the next tier (x2..x5) */
  comboLeveledUp?: boolean;
  /** True when Korkunç Hayalet executed its non-lethal counter claw-swipe on tap 1 */
  scaryAttack?: boolean;
  /** True when Ateşli Hayalet triggered its tap-1 lateral escape dash instead of being caught */
  fieryDodge?: boolean;
  /** Chosen escape direction (-1 = left, +1 = right) when fieryDodge is true */
  fieryDodgeDir?: -1 | 1;
  /** True when Şakacı Hayalet ducked into its fakeout dive on stage 1 */
  prankFakeout?: boolean;
  /** Populated when tapping a rare swamp Life or Gold drop collectible */
  collectedDrop?: {
    id: number;
    kind: SwampDropKind;
    amount: number;
    /** True only when a Life drop actually restored a missing heart (< 3/3) */
    lifeRestored?: boolean;
  };
  /** Populated when an equipped Helper Companion triggered 1 automatic normal-ghost catch on this valid tap */
  helperAutoCaught?: {
    ghostId: number;
    ghostKind: GhostKind;
    helperId: HelperId;
    leveledUpTo?: number;
    bossDefeated?: boolean;
  };
  /** True when this real hit/kill was executed by Efsanevi Anka Hayaleti's 3-second auto-attack */
  phoenixAutoAttack?: boolean;
  /** Populated when manual Sihirli Ağ targeting successfully immobilized this exact tapped ghost */
  netAppliedGhostId?: number;
  /** Populated when manual Sihirli Ağ tap hit empty swamp or a Boss (zero charge consumed) */
  netTargetRejected?: 'empty' | 'boss';
  x: number;
  y: number;
}

export interface GameStepEvents {
  spawnedBubbles: number;
  poppedAmbientBubbles: number;
  emergedGhosts: number;
  emergedKinds: GhostKind[];
  bossEmerged: boolean;
  burstGhosts: number;
  splashdownKinds: GhostKind[];
  sankGhosts: number;
  bossEscaped?: boolean;
  bossAttacked?: boolean;
  shieldBlockedEscape?: boolean;
  /** Populated when Efsanevi Anka Hayaleti fires a real 3-second automatic attack */
  phoenixAutoAttack?: TapResult | null;
  leveledUpTo: number | null;
  endedRound: boolean;
}

export interface PendingGuaranteedIntro {
  level: number;
  kind: GhostKind;
}

export interface CompletedLevelStats {
  completionId: string;
  difficulty: DifficultyId;
  level: number;
  score: number;
  coins: number;
  xp: number;
  escapedCount: number;
  escapeLimit: number;
  livesRemaining: number;
  isBoss: boolean;
  rewardPoints: number;
}

export interface GameState {
  phase: GamePhase;
  /** True when the level arena is loaded and frozen behind the OYUNA BAŞLA? confirmation popup */
  awaitingStartConfirm?: boolean;
  /** True after level-complete retreat starts until LevelCompleteModal closes/advances (blocks premature next-level spawns & timer drain) */
  awaitingLevelCompleteModal?: boolean;
  /** Globally unique monotonic engine instance ID preventing completionId collisions across canvas remounts */
  engineInstanceId?: number;
  /** Locked difficulty level for the active run (editable on title screen) */
  difficulty: DifficultyId;
  /** Monotonic run counter distinguishing consecutive finished rounds */
  runCounter: number;
  /** Set of ghost IDs already awarded points during the active run (anti-double-award guard) */
  scoredGhostIds: Set<number>;
  /** Set of ghost IDs already awarded XP/coins during the active run (anti-double-reward guard) */
  rewardedGhostIds: Set<number>;
  /** Set of ghost IDs that already rolled rare capture drops (strictly once per final capture) */
  dropRolledGhostIds: Set<number>;
  /** Set of collectible drop IDs already tapped & collected (strictly once per drop) */
  collectedDropIds: Set<number>;
  /** Active tap-to-collect rare Life and Gold drops floating on the swamp surface */
  drops: SwampDropItem[];
  nextDropId: number;
  /** XP earned in this run (separate from score & coins) */
  runXp: number;
  /** Coins earned in this run (separate from score & XP) */
  runCoins: number;
  /** Extra lives collected via rare swamp drops during this run */
  runLivesCollected: number;
  /** Number of rare Gold Drops tapped during this run */
  runGoldDropsCollected: number;
  /** Total coins earned specifically from tapped Gold Drops during this run */
  runGoldDropCoins: number;
  /** Incrementing tick for HUD coin gain animation */
  coinGainTick: number;
  lastCoinGain: number;
  /** Incrementing tick for HUD life gain animation */
  lifeGainTick: number;
  /** Incrementing tick for subtle HUD heart loss glow/pulse animation */
  lifeLossTick: number;
  /** Current run lives remaining (every new run starts at 3 full lives) */
  lives: number;
  /** Maximum starting run lives (3) */
  maxLives: number;
  /** Maximum escaped ghosts permitted per life quota for the active difficulty */
  maxEscapedGhosts: number;
  /** Reason the current round ended (null while not in gameover) */
  gameOverReason: GameOverReason | null;
  /** True once the max-1 rewarded ad revive has been used in the current game session */
  reviveUsedInSession: boolean;
  /** Total revives (ad or extra-life) performed in the current game session */
  reviveCount: number;
  /** Per-new-ghost catch counts accumulated during this run */
  newGhostCounts: NewGhostRunCounts;
  /** Last spawned ghost kind to prevent back-to-back special ghost flooding */
  lastSpawnedKind: GhostKind | null;
  /** Balanced ~50/50 normal vs horizontally mirrored visual facing state */
  facingBalancer: GhostFacingBalancer;
  /** Balanced 3-zone rear swamp spawn state (left / center / right) */
  spawnZoneBalancer: SpawnZoneBalancer;
  /** Live pointer coordinates for Ateşli Hayalet smooth proximity dodging */
  pointerX: number;
  pointerY: number;
  pointerActive: boolean;
  /** Countdown timers for HUD combo break & combo tier-up animations */
  comboBreakTimer: number;
  comboBreakPrevMultiplier: number;
  comboLevelUpTimer: number;
  /** Remaining duration & payload for one-time early ghost introduction notification (Levels 1–5) */
  newGhostUnlockTimer: number;
  newGhostUnlockInfo: NewGhostUnlockBanner | null;
  /** Monotonic sequence and active payload for Level / Ghost / Group / Boss intro notifications */
  levelIntroSeq: number;
  levelIntroTimer: number;
  levelIntroInfo: LevelIntroNotice | null;
  /** Monotonic sequence and active payload for short EXP gain breakdown toast */
  expGainSeq: number;
  expGainTimer: number;
  lastExpGain: ExpGainNotice | null;
  /** Persisted flags tracking historically seen ghost intros (used for L11–15 second-group unlocks) */
  seenGhostIntros: SeenGhostIntrosState;
  /** Per-run level notification deduplication map (prevents duplicate fires on the same level without blocking subsequent levels or new runs) */
  shownLevelNoticesInRun: Record<number, boolean>;
  /** One-shot guaranteed introduction appearance queued for the current level (Levels 1–5 & 11–15) */
  pendingGuaranteedIntro: PendingGuaranteedIntro | null;
  /** Per-run flags preventing duplicate guaranteed introduction spawns for the same level */
  guaranteedIntroSpawnedLevels: Record<number, boolean>;
  width: number;
  height: number;
  /** Normalized Y coordinate (0..1) where the lower swamp surface begins */
  swampHorizonRatio: number;
  elapsedTime: number;
  /** Exact active gameplay seconds elapsed inside the current level (excludes loading, videos, pauses & transitions) */
  levelPlayElapsedSec: number;
  /** Current level (1..MAX_GAME_LEVEL) */
  level: number;
  /** Ghosts caught inside the current level */
  levelCaught: number;
  /** EXP accumulated inside the current level (drives EXP-based level-ups; overflow carries over) */
  levelXp: number;
  /** EXP required to finish the current level */
  levelRequiredXp: number;
  /** Points earned inside the current level (resets to 0 when completing the level; total score stays preserved) */
  levelScore: number;
  /** Gold earned inside the current level (ghost catches + gold drops) */
  levelEarnedCoins: number;
  /** Total EXP earned inside the current level (for real level-complete display) */
  levelEarnedXp: number;
  /** Total escaped ghosts + Boss attacks inside the current level (for 3-star evaluation; never alters missedCount) */
  levelEscapedCount: number;
  /** Monotonic counter creating unique idempotent completion IDs per completed level */
  levelCompletionSeq: number;
  /** Snapshot of the most recently completed level's exact real stats before counters reset */
  lastCompletedLevelStats: CompletedLevelStats | null;
  /** Preserved total score when entering the current level */
  levelStartScore: number;
  /** Additional points benchmark retained for score compatibility */
  levelRequiredPoints: number;
  /** Cumulative total score target benchmark */
  levelTarget: number;
  /** Duration of the current level timer in seconds */
  levelDuration: number;
  /** Countdown remaining to complete the current level */
  timeRemaining: number;
  /** Remaining duration (seconds) of the 1.5–2.0s level start preparation pause (0 ghosts, paused timer) */
  levelPrepTimer: number;
  /** Remaining duration (seconds) of the short level-up celebration transition */
  levelTransitionTimer: number;
  /** Remaining duration (seconds) of the 2s level-complete ghost retreat window (inputs locked, 0 spawns) */
  levelCompleteRetreatTimer: number;
  /** Metadata shown during the short level-up transition */
  levelTransitionInfo: LevelTransitionInfo | null;
  score: number;
  bestScore: number;
  caughtCount: number;
  missedCount: number;
  totalTaps: number;
  streak: number;
  maxCombo: number;
  spawnPoints: SpawnPoint[];
  poolSurfaces: PoolSurfaceState[];
  ghosts: GhostEntity[];
  nextGhostId: number;
  nextSpawnId: number;
  spawnCooldown: number;
  ambientBubbleCooldown: number;
  lastSpawnX: number;
  lastSpawnY: number;
  /** Sim-level hitstop freeze timer in seconds */
  hitstopTimer: number;
  /** Camera trauma 0..1 for subtle impact shake */
  shakeTrauma: number;
  /** Decaying visual aura pulse 0..1 triggered on 2x+ COMBO catches */
  comboPulse: number;
  /** Combo multiplier tier associated with the current comboPulse */
  comboPulseTier: number;
  /** Pre-allocated zero-GC pools */
  ambientBubbles: SwampBubble[];
  ambientBubbleCursor: number;
  particles: Particle[];
  particleCursor: number;
  ripples: Ripple[];
  rippleCursor: number;
  floatingTexts: FloatingText[];
  floatingTextCursor: number;
  mistMotes: MistMote[];
  /** Live 2D global swamp vertex deformation mesh & velocity field */
  swampMesh: SwampDeformationMesh;
  /** Minimalist surface flecks drifting along the global swamp deformation field */
  surfaceFlecks: SwampSurfaceFleck[];
  /** Remaining duration (seconds) of the short Boss Defeated celebration banner */
  bossDefeatTimer: number;
  /** Metadata shown in the short Boss Defeated celebration banner */
  bossDefeatInfo: BossDefeatInfo | null;
  /** Authoritative per-Boss defeat progression flags unlocking 5% post-defeat rare regular encounters */
  defeatedBosses: DefeatedBossState;
  /** Legacy mirror of defeatedBosses.giant (Level 20 Dev Ghost Boss defeated) */
  devBossDefeated: boolean;
  /** Last spawned rare-Boss regular ghost kind (prevents back-to-back repeats) */
  lastRareBossKind: GhostKind | null;
  /** Remaining non-Dev regular ghost spawns required before another regular Dev Ghost may appear */
  devGhostCooldownSpawns: number;
  /** Remaining non-special-rare spawns required before another Level 15+ 4-tap Rare Ghost may appear */
  specialRareCooldownSpawns: number;
  /** Short decaying screen-front flash timer (seconds) when a Boss lands a foreground attack */
  bossAttackFlash: number;
  /** True when launched via the Admin Test Panel (strictly isolated from player progression) */
  isAdminTest: boolean;
  /** Test-only speed multiplier applied exclusively inside Admin Test sessions */
  adminSpeedMultiplier: number;
  /** Stage 7 active Helper Companion tap counter & effective cadence state */
  helperCompanion: HelperCompanionState;
  /** Active ability timers, cooldowns, and per-level usage tracking */
  abilities: AbilityRuntimeState;
  /** Legacy field kept empty (wearable accessories removed) */
  equippedAccessories: EquippedAccessoriesMap;
  /** Stage 8 active cosmetic catch & pointer motion trail effect ID (null when none equipped) */
  equippedEffectId: EffectId | null;
  /** Stage 8 persistent settings flag allowing players to disable cosmetic effects */
  effectsEnabled: boolean;
  /** Stage 8 lightweight pooled runtime for cosmetic catch bursts & motion trails */
  cosmeticEffects: CosmeticEffectsRuntime;
  /** Temporary pre-item-intro ghost emergence density surge flag (never persists or alters difficulty) */
  itemIntroSurgeActive: boolean;
  /** Active Level 2-6 playable interactive item demo state (null when inactive) */
  activeItemDemo: ItemIntroDemoState | null;
  summary: RunSummary | null;
}
