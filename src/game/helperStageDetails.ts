import {
  CATALOG_HELPER_DEFINITIONS,
  CATALOG_HELPER_EVOLUTION_STAGES,
  CATALOG_HELPER_IDS,
  type CatalogHelperDefinition,
  type CatalogHelperEvolutionStageSpec,
  type CatalogHelperId,
  clampCatalogHelperEvolutionLevel,
  DRAGON_EVOLUTION_STAGES,
  DRAGON_HELPER_ID,
  getProposedHelperUpgradeCost,
  HELPER_EVOLUTION_MAX_LEVEL,
  type HelperEvolutionLevel,
  type HelperStageUpgradeCost,
  isHelperUpgradePricingApproved,
} from './economyConfig';

export type HelperStageStatus = 'completed' | 'current' | 'next' | 'locked';

export interface HelperStageDetailEntry {
  readonly level: HelperEvolutionLevel;
  readonly stageLabel: string;
  readonly stageName: string;
  readonly spritePath: string;
  readonly attackTitle: string;
  readonly tagline: string;
  readonly cadenceLabel: string;
  readonly targetSummary: string;
  readonly areaEffectLabel: string;
  readonly specialEffects: readonly string[];
  readonly status: HelperStageStatus;
  readonly statusLabel: string;
  /** Proposed upgrade cost to reach THIS stage from (level - 1) for the 11 Gold/Crystal helpers */
  readonly costToReachFromPrevious: HelperStageUpgradeCost | null;
  /** Dragon real-money target price label to reach THIS stage from (level - 1), if applicable */
  readonly dragonPriceToReachLabel: string | null;
}

export interface HelperFiveStageProfile {
  readonly helperId: CatalogHelperId;
  readonly definition: CatalogHelperDefinition;
  readonly isDragon: boolean;
  readonly owned: boolean;
  readonly equipped: boolean;
  readonly currentLevel: HelperEvolutionLevel;
  readonly activeStage: HelperStageDetailEntry;
  readonly stages: readonly HelperStageDetailEntry[];
  readonly nextUpgradeCost: HelperStageUpgradeCost | null;
  readonly upgradePricingApproved: boolean;
  readonly isMaxLevel: boolean;
}

export const ALL_EVOLUTION_LEVELS: readonly HelperEvolutionLevel[] = Object.freeze([
  1, 2, 3, 4, 5,
]);

function formatTurkishDecimal(value: number): string {
  const rounded = Math.round(value * 10) / 10;
  return Number.isInteger(rounded)
    ? String(rounded)
    : rounded.toFixed(1).replace('.', ',');
}

export function formatHelperStageCadence(attackIntervalSec: number): string {
  return `Her ${formatTurkishDecimal(attackIntervalSec)} sn`;
}

export function formatHelperStageTargetSummary(
  maxTargets: number,
  primaryHits: number
): string {
  const targetPart = maxTargets <= 1 ? 'Tek hedef' : `En fazla ${maxTargets} hedef`;
  if (primaryHits > 1) {
    return `${targetPart} · ${primaryHits}x darbe`;
  }
  return targetPart;
}

export function formatHelperStageAreaEffect(
  stage: CatalogHelperEvolutionStageSpec
): string {
  if (typeof stage.chainRadiusPx === 'number' && stage.chainRadiusPx > 0) {
    return `Zincir Sıçrama (${stage.chainRadiusPx} px)`;
  }
  if (typeof stage.fieldRadiusPx === 'number' && stage.fieldRadiusPx > 0) {
    return `Alan Etkisi (${stage.fieldRadiusPx} px)`;
  }
  if (stage.maxTargets > 1) {
    return `Çoklu Hedef (${stage.maxTargets} hayalet)`;
  }
  return 'Tek Hedef Odaklı';
}

export function extractHelperStageSpecialEffects(
  stage: CatalogHelperEvolutionStageSpec,
  helperId: CatalogHelperId
): readonly string[] {
  const effects: string[] = [];

  if (typeof stage.freezeDurationSec === 'number' && stage.freezeDurationSec > 0) {
    effects.push(`Dondurma: ${formatTurkishDecimal(stage.freezeDurationSec)} sn`);
  }
  if (typeof stage.slowDurationSec === 'number' && stage.slowDurationSec > 0) {
    effects.push(`Yavaşlatma: ${formatTurkishDecimal(stage.slowDurationSec)} sn`);
  }
  if (typeof stage.poisonSlowSec === 'number' && stage.poisonSlowSec > 0) {
    effects.push(`Zehirli yavaşlatma: ${formatTurkishDecimal(stage.poisonSlowSec)} sn`);
  }
  if (typeof stage.stunDurationSec === 'number' && stage.stunDurationSec > 0) {
    effects.push(`Sersemletme: ${formatTurkishDecimal(stage.stunDurationSec)} sn`);
  }
  if (typeof stage.bonusBurnHits === 'number' && stage.bonusBurnHits > 0) {
    effects.push(`Yanma etkisi: +${stage.bonusBurnHits} ek darbe`);
  }
  if (typeof stage.tapSupportInterval === 'number' && stage.tapSupportInterval > 0) {
    effects.push(`Her ${stage.tapSupportInterval} oyuncu dokunuşunda ek destek`);
  }
  if (typeof stage.chainRadiusPx === 'number' && stage.chainRadiusPx > 0) {
    effects.push(`Yakın hedeflere zincirleme sıçrama`);
  }
  if (helperId === DRAGON_HELPER_ID) {
    const dragonSpec = DRAGON_EVOLUTION_STAGES[stage.level];
    effects.push(dragonSpec.description);
  } else if (effects.length === 0) {
    if (stage.primaryHits > 1) {
      effects.push(`Hedefe ${stage.primaryHits} gerçek vuruş uygular`);
    } else {
      effects.push('Otomatik dokunuş ile XP, altın ve kombo kazandırır');
    }
  }

  return Object.freeze(effects);
}

export function resolveHelperStageStatus(
  stageLevel: HelperEvolutionLevel,
  owned: boolean,
  currentLevel: HelperEvolutionLevel
): { readonly status: HelperStageStatus; readonly statusLabel: string } {
  if (!owned) {
    return {
      status: 'locked',
      statusLabel: stageLevel === 1 ? 'Satın Alınca Açılır' : 'Kilitli',
    };
  }
  if (stageLevel < currentLevel) {
    return { status: 'completed', statusLabel: 'Açık' };
  }
  if (stageLevel === currentLevel) {
    return { status: 'current', statusLabel: 'Mevcut' };
  }
  if (stageLevel === currentLevel + 1) {
    return { status: 'next', statusLabel: 'Sonraki Aşama' };
  }
  return { status: 'locked', statusLabel: 'Kilitli' };
}

/**
 * Builds the complete 5-stage evolution inspection profile for any of the 12 catalog helper ghosts.
 * Strictly sourced from `CATALOG_HELPER_DEFINITIONS`, `CATALOG_HELPER_EVOLUTION_STAGES`,
 * `DRAGON_EVOLUTION_STAGES`, and `PROPOSED_HELPER_UPGRADE_COSTS` — zero invented stats.
 */
export function buildHelperFiveStageProfile(
  helperId: CatalogHelperId,
  options: {
    readonly owned: boolean;
    readonly equipped: boolean;
    readonly currentLevel?: number;
  }
): HelperFiveStageProfile {
  const definition = CATALOG_HELPER_DEFINITIONS[helperId];
  const isDragon = helperId === DRAGON_HELPER_ID;
  const safeLevel: HelperEvolutionLevel = options.owned
    ? clampCatalogHelperEvolutionLevel(options.currentLevel ?? 1)
    : 1;

  const stageMap = CATALOG_HELPER_EVOLUTION_STAGES[helperId];
  const stages: HelperStageDetailEntry[] = ALL_EVOLUTION_LEVELS.map((lvl) => {
    const spec = stageMap[lvl];
    const { status, statusLabel } = resolveHelperStageStatus(lvl, options.owned, safeLevel);
    const costToReachFromPrevious =
      !isDragon && lvl > 1 ? getProposedHelperUpgradeCost(helperId, lvl - 1) : null;
    const dragonPriceToReachLabel =
      isDragon && lvl > 1
        ? DRAGON_EVOLUTION_STAGES[lvl].upgradeFromPrevious?.defaultTargetPriceTry ?? null
        : null;

    return Object.freeze({
      level: lvl,
      stageLabel: `Seviye ${lvl}`,
      stageName: spec.name,
      spritePath: spec.spritePath,
      attackTitle: spec.attackTitle,
      tagline: spec.tagline,
      cadenceLabel: formatHelperStageCadence(spec.attackIntervalSec),
      targetSummary: formatHelperStageTargetSummary(spec.maxTargets, spec.primaryHits),
      areaEffectLabel: formatHelperStageAreaEffect(spec),
      specialEffects: extractHelperStageSpecialEffects(spec, helperId),
      status,
      statusLabel,
      costToReachFromPrevious,
      dragonPriceToReachLabel,
    });
  });

  const activeStage = stages[safeLevel - 1];
  const nextUpgradeCost =
    !isDragon && options.owned && safeLevel < HELPER_EVOLUTION_MAX_LEVEL
      ? getProposedHelperUpgradeCost(helperId, safeLevel)
      : null;

  return Object.freeze({
    helperId,
    definition,
    isDragon,
    owned: options.owned,
    equipped: options.equipped,
    currentLevel: safeLevel,
    activeStage,
    stages: Object.freeze(stages),
    nextUpgradeCost,
    upgradePricingApproved: isHelperUpgradePricingApproved(helperId),
    isMaxLevel: options.owned && safeLevel >= HELPER_EVOLUTION_MAX_LEVEL,
  });
}

export function getAllTwelveHelperIds(): readonly CatalogHelperId[] {
  return CATALOG_HELPER_IDS;
}
