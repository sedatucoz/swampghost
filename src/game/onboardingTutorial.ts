import { ABILITY_DEFINITIONS, ABILITY_IDS } from './abilities';
import { CHARACTER_REGISTRY } from './characters';

export const ONBOARDING_TUTORIAL_STORAGE_KEY = 'swamp_ghost_first5_tutorial_v1';

export const TUTORIAL_LEVEL6_COMPLETION_TITLE = 'Artık kontrol sende!';
export const TUTORIAL_LEVEL6_COMPLETION_MESSAGE =
  'Tüm temel mekanikleri öğrendin. Yeteneklerini kullan, combo yap ve bataklığın sırlarını keşfet!';
export const TUTORIAL_SKIP_CONFIRM_MESSAGE = 'Eğitimi atlamak istediğine emin misin?';

export type TutorialCueZone = 'play_area' | 'combo_badge' | 'ability_bar' | 'escape_counter' | 'none';

export interface OnboardingTutorialStep {
  readonly id: string;
  readonly level: 1 | 2 | 3 | 4 | 5 | 6;
  readonly badge: string;
  readonly title: string;
  readonly instruction: string;
  readonly cueZone: TutorialCueZone;
  readonly requiresActionLabel?: string;
  readonly isCompletionBanner?: boolean;
}

export interface OnboardingTutorialState {
  readonly version: 1;
  readonly enabled: boolean;
  readonly skipped: boolean;
  readonly completedLevels: readonly number[];
  readonly completionShown: boolean;
  /** True once the player has seen at least one tutorial step so returning offers Resume vs Skip */
  readonly hasStarted?: boolean;
  /** Last tutorial level (1–5) seen by the player before leaving mid-tutorial */
  readonly lastActiveLevel?: number | null;
}

export interface OnboardingTutorialStorageLike {
  getItem: (key: string) => string | null;
  setItem: (key: string, value: string) => void;
}

export interface TutorialLiveProgress {
  readonly level: number;
  readonly levelCaught: number;
  readonly streak: number;
}

export function createInitialOnboardingTutorialState(): OnboardingTutorialState {
  return {
    version: 1,
    enabled: true,
    skipped: false,
    completedLevels: [],
    completionShown: false,
    hasStarted: false,
    lastActiveLevel: null,
  };
}

function getDefaultStorage(): OnboardingTutorialStorageLike | null {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      return window.localStorage;
    }
  } catch {
    // Ignore storage restrictions
  }
  return null;
}

export function loadOnboardingTutorialState(
  storage: OnboardingTutorialStorageLike | null = getDefaultStorage()
): OnboardingTutorialState {
  const fallback = createInitialOnboardingTutorialState();
  if (!storage) return fallback;
  try {
    const raw = storage.getItem(ONBOARDING_TUTORIAL_STORAGE_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as Partial<OnboardingTutorialState> | null;
    if (!parsed || typeof parsed !== 'object') return fallback;
    const completedLevels = Array.isArray(parsed.completedLevels)
      ? Array.from(
          new Set(
            parsed.completedLevels
              .map((n) => Math.floor(Number(n)))
              .filter((n) => Number.isFinite(n) && n >= 1 && n <= 6)
          )
        ).sort((a, b) => a - b)
      : [];
    const rawLastLevel = Number(parsed.lastActiveLevel);
    const lastActiveLevel =
      Number.isFinite(rawLastLevel) && rawLastLevel >= 1 && rawLastLevel <= 5
        ? Math.floor(rawLastLevel)
        : null;
    return {
      version: 1,
      enabled: parsed.enabled !== false,
      skipped: Boolean(parsed.skipped),
      completedLevels,
      completionShown: Boolean(parsed.completionShown),
      hasStarted: Boolean(parsed.hasStarted) || completedLevels.length > 0 || lastActiveLevel !== null,
      lastActiveLevel,
    };
  } catch {
    return fallback;
  }
}

export function saveOnboardingTutorialState(
  state: OnboardingTutorialState,
  storage: OnboardingTutorialStorageLike | null = getDefaultStorage()
): void {
  if (!storage) return;
  try {
    storage.setItem(ONBOARDING_TUTORIAL_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage restrictions
  }
}

export function markTutorialStarted(
  state: OnboardingTutorialState,
  level: number
): OnboardingTutorialState {
  if (state.skipped || !state.enabled) return state;
  const safe = Math.floor(level);
  if (safe < 1 || safe > 5) return state;
  if (state.hasStarted && state.lastActiveLevel === safe) return state;
  return {
    ...state,
    hasStarted: true,
    lastActiveLevel: safe,
  };
}

export function getNextIncompleteTutorialLevel(
  state: OnboardingTutorialState
): 1 | 2 | 3 | 4 | 5 | null {
  if (state.skipped || !state.enabled) return null;
  for (const lvl of [1, 2, 3, 4, 5] as const) {
    if (!state.completedLevels.includes(lvl)) {
      return lvl;
    }
  }
  return null;
}

/**
 * Returns true if the player previously began the 5-level interactive tutorial,
 * neither completed all 5 levels nor skipped it, and is returning to a tutorial level.
 * Used to offer Resume vs Skip instead of silently restarting from Step 1.
 */
export function hasInterruptedOnboardingTutorial(
  state: OnboardingTutorialState,
  currentLevel?: number
): boolean {
  if (state.skipped || !state.enabled || state.completionShown) return false;
  const started = Boolean(state.hasStarted) || state.completedLevels.length > 0;
  if (!started) return false;
  const nextLevel = getNextIncompleteTutorialLevel(state);
  if (nextLevel === null) return false;
  if (currentLevel !== undefined) {
    const safeLvl = Math.floor(currentLevel);
    if (safeLvl < 1 || safeLvl > 5) return false;
    if (state.completedLevels.includes(safeLvl)) return false;
  }
  return true;
}

export function markTutorialLevelCompleted(
  state: OnboardingTutorialState,
  level: number
): OnboardingTutorialState {
  const safe = Math.floor(level);
  if (safe < 1 || safe > 5) return state;
  if (state.completedLevels.includes(safe)) return state;
  return {
    ...state,
    hasStarted: true,
    lastActiveLevel: safe,
    completedLevels: [...state.completedLevels, safe].sort((a, b) => a - b),
  };
}

export function skipOnboardingTutorial(
  state: OnboardingTutorialState
): OnboardingTutorialState {
  return {
    ...state,
    skipped: true,
    enabled: false,
    completionShown: true,
  };
}

export function dismissLevel6CompletionBanner(
  state: OnboardingTutorialState
): OnboardingTutorialState {
  return {
    ...state,
    completionShown: true,
  };
}

/**
 * Resolves the single active interactive tutorial step for the current gameplay level.
 * Strictly layered ON TOP of Levels 1–5 + Level 6 completion without altering spawns,
 * economy, difficulty, or scoring. Never repeats once skipped or completed.
 */
export function resolveActiveOnboardingTutorialStep(
  state: OnboardingTutorialState,
  progress: TutorialLiveProgress
): OnboardingTutorialStep | null {
  if (!state.enabled || state.skipped) return null;

  const lvl = Math.floor(progress.level);
  if (lvl < 1 || lvl > 6) return null;

  if (lvl === 6) {
    if (state.completionShown) return null;
    return {
      id: 'tutorial_l6_complete',
      level: 6,
      badge: 'EĞİTİM TAMAMLANDI',
      title: TUTORIAL_LEVEL6_COMPLETION_TITLE,
      instruction: TUTORIAL_LEVEL6_COMPLETION_MESSAGE,
      cueZone: 'none',
      isCompletionBanner: true,
    };
  }

  if (state.completedLevels.includes(lvl)) return null;

  const fatHits = CHARACTER_REGISTRY.fat.requiredHits;

  if (lvl === 1) {
    if (progress.levelCaught < 1) {
      return {
        id: 'tutorial_l1_catch',
        level: 1,
        badge: 'ADIM 1 / 5 · TEMEL YAKALAMA',
        title: 'Hayaletlere Dokun ve Yakala',
        instruction:
          'Bataklıktan çıkan hayaletin üzerine dokunarak onu yakala ve puan kazan!',
        cueZone: 'play_area',
        requiresActionLabel: '1 hayalet yakala',
      };
    }
    return null;
  }

  if (lvl === 2) {
    if (progress.levelCaught < 1) {
      return {
        id: 'tutorial_l2_durability',
        level: 2,
        badge: 'ADIM 2 / 5 · KÜÇÜK HAYALET',
        title: 'Küçük Hayaleti Hızlı Yakala',
        instruction:
          'Küçük Hayalet çevik ve hızlıdır! Bataklığa dönmeden tek dokunuşla hemen yakala.',
        cueZone: 'play_area',
        requiresActionLabel: '1 hayalet yakala veya devam et',
      };
    }
    return null;
  }

  if (lvl === 3) {
    if (progress.streak < 5) {
      return {
        id: 'tutorial_l3_combo',
        level: 3,
        badge: 'ADIM 3 / 5 · COMBO X2',
        title: 'Serini Koru, Combo X2 Aç',
        instruction:
          'Hayalet kaçırmadan art arda 5 yakalamada Combo X2 aktif olur ve puanın katlanır!',
        cueZone: 'combo_badge',
        requiresActionLabel: 'Art arda 5 yakalama ile Combo X2 aç',
      };
    }
    return null;
  }

  if (lvl === 4) {
    const names = ABILITY_IDS.map((id) => ABILITY_DEFINITIONS[id].name).join(', ');
    return {
      id: 'tutorial_l4_abilities',
      level: 4,
      badge: 'ADIM 4 / 5 · 5 YETENEK',
      title: 'Alt Bardaki Yeteneklerini Tanı',
      instruction: `Zor anlarda alttaki 5 yeteneği kullanabilirsin: ${names}.`,
      cueZone: 'ability_bar',
      requiresActionLabel: 'Alt yetenek barını incele',
    };
  }

  // Level 5
  return {
    id: 'tutorial_l5_strategy',
    level: 5,
    badge: 'ADIM 5 / 5 · ÖZEL HAYALETLER & STRATEJİ',
    title: 'Kaçan Hayaletlere Dikkat Et',
    instruction: `Şişman Hayalet ${fatHits} dokunuş ister! Sol üstteki kaçan hayalet sayacı dolarsa can kaybedersin; önce yaklaşan ve dayanıklı hayaletleri hedefle.`,
    cueZone: 'escape_counter',
    requiresActionLabel: '1 hayalet yakala veya devam et',
  };
}

/**
 * Evaluates whether real gameplay progress satisfies the current interactive tutorial step
 * automatically so the player never gets stuck.
 */
export function shouldAutoCompleteTutorialLevel(
  level: number,
  progress: TutorialLiveProgress
): boolean {
  const lvl = Math.floor(level);
  if (lvl === 1) return progress.levelCaught >= 1;
  if (lvl === 2) return progress.levelCaught >= 1;
  if (lvl === 3) return progress.streak >= 5;
  if (lvl === 5) return progress.levelCaught >= 2;
  return false;
}
