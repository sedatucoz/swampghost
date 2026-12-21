import { ABILITY_DEFINITIONS, ABILITY_IDS, type AbilityChargesMap, type AbilityId } from './abilities';

export interface VictoryShelfItem {
  readonly abilityId: AbilityId;
  readonly name: string;
  readonly count: number;
  /** Strictly true ONLY when player owns at least 1 unit (count > 0). Zero-count items NEVER show a badge. */
  readonly showCountBadge: boolean;
}

/**
 * Computes the grammatically correct Turkish dative suffix ('e / 'ye / 'a / 'ya)
 * for positive integer level numbers so prompts like:
 * - Seviye 1'e devam etmek istiyor musun?
 * - Seviye 2'ye devam etmek istiyor musun?
 * - Seviye 6'ya devam etmek istiyor musun?
 * - Seviye 9'a devam etmek istiyor musun?
 * - Seviye 10'a devam etmek istiyor musun?
 * - Seviye 12'ye devam etmek istiyor musun?
 * - Seviye 20'ye devam etmek istiyor musun?
 * always read naturally in Turkish.
 */
export function getTurkishLevelDativeSuffix(level: number): string {
  const safe = Math.max(1, Math.floor(Number.isFinite(level) ? level : 1));
  const lastDigit = safe % 10;
  const lastTwo = safe % 100;

  if (lastDigit !== 0) {
    // 1: bir -> 'e, 2: iki -> 'ye, 3: üç -> 'e, 4: dört -> 'e, 5: beş -> 'e,
    // 6: altı -> 'ya, 7: yedi -> 'ye, 8: sekiz -> 'e, 9: dokuz -> 'a
    switch (lastDigit) {
      case 2:
      case 7:
        return "'ye";
      case 6:
        return "'ya";
      case 9:
        return "'a";
      default:
        return "'e";
    }
  }

  // Exact tens (10, 20, 30, 40, 50, 60, 70, 80, 90) or 100
  if (lastTwo === 0) {
    return "'e"; // yüz'e
  }
  switch (lastTwo) {
    case 10: // on -> 'a
    case 30: // otuz -> 'a
    case 40: // kırk -> 'a
    case 60: // altmış -> 'a
    case 90: // doksan -> 'a
      return "'a";
    case 20: // yirmi -> 'ye
    case 50: // elli -> 'ye
      return "'ye";
    case 70: // yetmiş -> 'e
    case 80: // seksen -> 'e
    default:
      return "'e";
  }
}

export function formatLevelContinuePrompt(level: number): string {
  const safe = Math.max(1, Math.floor(Number.isFinite(level) ? level : 1));
  return `Seviye ${safe}${getTurkishLevelDativeSuffix(safe)} devam etmek istiyor musun?`;
}

/**
 * Builds the 5 standardized ability items displayed on the Victory / Level Complete wooden shelf.
 * Preserves canonical item order and enforces the rule:
 * ONLY items with count > 0 display a numeric badge; items with count === 0 NEVER display a number badge.
 */
export function buildVictoryShelfItems(
  abilityCharges?: Partial<AbilityChargesMap> | null
): readonly VictoryShelfItem[] {
  return ABILITY_IDS.map((abilityId) => {
    const raw = abilityCharges?.[abilityId] ?? 0;
    const count = Number.isFinite(raw) ? Math.max(0, Math.floor(raw)) : 0;
    return {
      abilityId,
      name: ABILITY_DEFINITIONS[abilityId].name,
      count,
      showCountBadge: count > 0,
    };
  });
}
