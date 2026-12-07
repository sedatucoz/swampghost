/**
 * Swamp Ghost Visual Effects & Visual Settings Module.
 *
 * Pure, decoupled logic module with ZERO DOM or Canvas dependencies:
 * - Centralized ID list for the 5 Catch & Motion Effects
 * - Persistent Visual Settings (`effectsEnabled`) toggle
 * - Backwards-compatible legacy accessory types returning empty maps/lists
 *   (wearable accessories and Wardrobe have been permanently retired)
 */

import { type AccessorySubgroup } from './shopCatalog';

export type EffectId =
  | 'fx_golden_sparkle'
  | 'fx_blue_magic'
  | 'fx_purple_star'
  | 'fx_green_nature'
  | 'fx_rainbow_trail';

export const EFFECT_IDS: readonly EffectId[] = Object.freeze([
  'fx_golden_sparkle',
  'fx_blue_magic',
  'fx_purple_star',
  'fx_green_nature',
  'fx_rainbow_trail',
]);

export function isEffectId(value: unknown): value is EffectId {
  return typeof value === 'string' && (EFFECT_IDS as readonly string[]).includes(value);
}

/** Legacy compatibility types — wearable accessories are permanently removed */
export type AccessoryId = never;
export const ACCESSORY_IDS: readonly string[] = Object.freeze([]);
export type EquippedAccessoriesMap = Readonly<Partial<Record<AccessorySubgroup, string>>>;

export function isAccessoryId(_value: unknown): _value is AccessoryId {
  return false;
}

export function normalizeEquippedAccessories(
  _raw: unknown,
  _ownedSet?: ReadonlySet<string>
): Partial<Record<AccessorySubgroup, string>> {
  return {};
}

export function getOrderedEquippedAccessoryIds(
  _equipped: EquippedAccessoriesMap
): string[] {
  return [];
}

// ============================================================================
// Persistent Visual Settings (Effects Enable/Disable Toggle)
// ============================================================================

export const VISUAL_SETTINGS_STORAGE_KEY = 'swamp_ghost_visual_settings_v1';

export interface VisualSettingsState {
  readonly effectsEnabled: boolean;
}

export interface SettingsStorageLike {
  getItem: (key: string) => string | null;
  setItem: (key: string, value: string) => void;
}

export const DEFAULT_VISUAL_SETTINGS: VisualSettingsState = Object.freeze({
  effectsEnabled: true,
});

export function normalizeVisualSettings(raw: unknown): VisualSettingsState {
  if (!raw || typeof raw !== 'object') {
    return DEFAULT_VISUAL_SETTINGS;
  }
  const obj = raw as Record<string, unknown>;
  return {
    effectsEnabled:
      typeof obj.effectsEnabled === 'boolean' ? obj.effectsEnabled : true,
  };
}

export function loadVisualSettings(
  storage?: SettingsStorageLike | null
): VisualSettingsState {
  const store =
    storage ?? (typeof window !== 'undefined' ? window.localStorage : null);
  if (!store) return DEFAULT_VISUAL_SETTINGS;
  try {
    const raw = store.getItem(VISUAL_SETTINGS_STORAGE_KEY);
    if (!raw) return DEFAULT_VISUAL_SETTINGS;
    return normalizeVisualSettings(JSON.parse(raw));
  } catch {
    return DEFAULT_VISUAL_SETTINGS;
  }
}

export function saveVisualSettings(
  settings: VisualSettingsState,
  storage?: SettingsStorageLike | null
): boolean {
  const store =
    storage ?? (typeof window !== 'undefined' ? window.localStorage : null);
  if (!store) return false;
  try {
    store.setItem(
      VISUAL_SETTINGS_STORAGE_KEY,
      JSON.stringify(normalizeVisualSettings(settings))
    );
    return true;
  } catch {
    return false;
  }
}
