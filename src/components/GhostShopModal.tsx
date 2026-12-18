import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowUpCircle,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronUp,
  Clock,
  Crown,
  Flame,
  Gift,
  Heart,
  Info,
  Lock,
  Package,
  Power,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Star,
  Tag,
  Zap,
} from 'lucide-react';
import {
  ABILITY_DEFINITIONS,
  ABILITY_IDS,
  ABILITY_MAX_CHARGES,
  getAbilityCooldownSec,
  getAbilityMaxUsesPerLevel,
  type AbilityId,
} from '../game/abilities';
import {
  type AnyShopChestType,
  type DailyDealActionResult,
  type DailyMixedDealOffer,
  type MagicItemPackQuantity,
  type PermanentExtraLifeState,
  PREMIUM_CHEST_DROP_TABLES,
  type PremiumShopChestType,
  type PurchaseDailyMixedDealResult,
  SHOP_CHEST_OFFERS,
  type ShopChestOffer,
  type SpecialOfferActionResult,
  type SpecialOfferDefinition,
  type SwampCrystalWalletState,
  WEEKLY_CRYSTAL_QUESTS,
  formatLifeCapacityDisplay,
  getDailyDealsSnapshot,
  getMagicItemPackOptions,
  getSpecialOffersCatalog,
  isSpecialOfferActiveAt,
} from '../game/crystalAndShopSystem';
import {
  DEFAULT_DIFFICULTY,
  DIFFICULTY_PROFILES,
  type DifficultyId,
} from '../game/difficulty';
import {
  CATALOG_HELPER_IDS,
  type CatalogHelperId,
  clampCatalogHelperEvolutionLevel,
  type DailyDealQuantity,
  DRAGON_EVOLUTION_STAGES,
  DRAGON_HELPER_ID,
  DRAGON_MAX_EVOLUTION_LEVEL,
  DRAGON_STARTER_PACK_CONFIG,
  evaluateShopPurchaseLock,
  getCatalogHelperDefinition,
  getCatalogHelperStage,
  getDragonEvolutionStage,
  getLegendaryPremiumPackHelpers,
  getSortedCatalogHelpers,
  GOLD_SHOP_DUAL_LOCKS,
} from '../game/economyConfig';
import {
  type EquipShopItemResult,
  getDragonEvolutionLevel,
  type GoldWalletState,
  type HelperUpgradeResult,
  isDragonHelperOwned,
  isShopItemEquipped,
  type PurchaseResult,
} from '../game/goldEconomy';
import {
  GOOGLE_PLAY_PHOENIX_PACK,
  type GooglePlayCrystalStoreProduct,
  type GooglePlayDragonFullEvolutionStoreProduct,
  type GooglePlayDragonSingleUpgradeStoreProduct,
  type GooglePlayDragonStoreCatalog,
  type GooglePlayExtraLifeStoreProduct,
  type GooglePlayPhoenixStoreProduct,
  type GooglePlayProductId,
  type GooglePlayStoreProduct,
  mergeDragonStoreProducts,
  type ServerBillingStatusResponse,
} from '../game/googlePlayBilling';
import {
  getHelperDifficultySupportPercent,
  getHelperSpritePath,
  type HelperId,
  PHOENIX_BONUS_DIAMONDS_AMOUNT,
  PHOENIX_BONUS_EACH_ABILITY_COUNT,
  PHOENIX_BONUS_GOLD_AMOUNT,
  PHOENIX_HELPER_ID,
} from '../game/helperCompanion';
import {
  formatPhoenixQuotaCompact,
  PHOENIX_DAILY_QUOTA_SECONDS,
} from '../game/phoenixDailyQuota';
import {
  CHEST_DEFINITIONS,
  type ChestDropRateRow,
  type ProgressionState,
  type TreasureChestType,
} from '../game/progressionSystem';
import {
  formatHelperTapRange,
  getHelperLevelSpec,
  getHelperShopEffectiveInterval,
  getHelperUpgradeCost,
  getShopCatalogByCategory,
  HELPER_MAX_LEVEL,
  type ShopCatalogItem,
  type ShopItemCategory,
  SHOP_RARITY_META,
} from '../game/shopCatalog';
import {
  CrystalPackArt,
  PermanentExtraLifeArt,
  ShopChestArt,
  ShopGoldCoinIcon,
  ShopItemArt,
  SwampCrystalIcon,
} from './ShopItemArt';
import { PhoenixGhostArt } from './PhoenixGhostArt';
import { HelperEvolutionDetailModal } from './HelperEvolutionDetailModal';

export type PremiumShopTabId =
  | 'magic_items'
  | 'chests'
  | 'daily_deals'
  | 'crystals'
  | 'special_offers';

export interface ShopChestRevealItem {
  readonly chestLabel: string;
  readonly summary: string;
  readonly goldWon: number;
  readonly crystalsWon: number;
  readonly itemsWon: readonly { readonly name: string; readonly count: number }[];
}

export interface ShopActionOutcome {
  readonly ok: boolean;
  readonly message: string;
  readonly reveal?: ShopChestRevealItem | null;
}

export interface GhostShopModalProps {
  open: boolean;
  goldWallet: GoldWalletState;
  displayGold: number;
  crystalWallet: SwampCrystalWalletState;
  permanentExtraLife: PermanentExtraLifeState;
  progression: ProgressionState;
  trustedNowMs: number;
  selectedDifficulty?: DifficultyId;
  initialTab?: ShopItemCategory | PremiumShopTabId;
  singleTabOnly?: boolean;
  effectsEnabled?: boolean;
  isAdminTest?: boolean;
  pausedFromGameplay?: boolean;
  parentalPurchaseProtection?: boolean;
  isAndroidPlayRuntime: boolean;
  billingStatus: ServerBillingStatusResponse | null;
  billingBusyProductId: GooglePlayProductId | null;
  billingRestoring: boolean;
  crystalStoreProducts: readonly GooglePlayCrystalStoreProduct[];
  goldStoreProducts?: readonly GooglePlayStoreProduct[];
  extraLifeStoreProduct: GooglePlayExtraLifeStoreProduct;
  phoenixStoreProduct?: GooglePlayPhoenixStoreProduct;
  phoenixQuotaRemainingSec?: number;
  phoenixQuotaExhausted?: boolean;
  dragonStoreCatalog?: GooglePlayDragonStoreCatalog;
  playerMaxLevel?: number;
  unlockedDifficulties?: readonly DifficultyId[];
  helperEnabled?: boolean;
  onOpenPhoenixOffer?: () => void;
  onToggleHelperEnabled?: () => void;
  onSelectActiveHelper?: (helperId: HelperId) => void;
  onPurchaseCatalogHelper?: (helperId: CatalogHelperId) => ShopActionOutcome;
  onUpgradeCatalogHelper?: (helperId: CatalogHelperId) => ShopActionOutcome;
  onPurchaseDailyMixedDeal?: (
    offerId: DailyMixedDealOffer['id'],
    quantity: DailyDealQuantity
  ) => PurchaseDailyMixedDealResult;
  onRequireParentalGate?: (
    title: string,
    description: string,
    onVerified: () => void
  ) => void;
  onPurchaseItem: (itemId: string) => PurchaseResult;
  onPurchaseMagicItemPack: (
    abilityId: AbilityId,
    quantity: MagicItemPackQuantity
  ) => ShopActionOutcome;
  onPurchaseChest: (chestType: AnyShopChestType) => ShopActionOutcome;
  onOpenChest: (chestType: AnyShopChestType) => ShopActionOutcome;
  onOpenAllChestsOfType: (chestType: AnyShopChestType) => ShopActionOutcome;
  onOpenAllChests: () => ShopActionOutcome;
  onClaimDailyFreeGift: () => DailyDealActionResult;
  onPurchaseDailyDiscount: () => DailyDealActionResult;
  onPurchaseDailyCrystalDeal: () => DailyDealActionResult;
  onPurchaseSpecialOffer: (offerId: string) => SpecialOfferActionResult;
  onClaimWeeklyCrystalQuest: (questId: string) => ShopActionOutcome;
  onPurchaseGooglePlayCrystalPack: (productId: GooglePlayProductId) => Promise<ShopActionOutcome>;
  onPurchaseGooglePlayGoldPack?: (productId: GooglePlayProductId) => Promise<ShopActionOutcome>;
  onPurchasePermanentExtraLife: () => Promise<ShopActionOutcome>;
  onPurchaseDragonStarterPack?: () => Promise<ShopActionOutcome>;
  onPurchaseDragonSingleUpgrade?: (
    offer: GooglePlayDragonSingleUpgradeStoreProduct
  ) => Promise<ShopActionOutcome>;
  onPurchaseDragonFullEvolution?: (
    offer: GooglePlayDragonFullEvolutionStoreProduct
  ) => Promise<ShopActionOutcome>;
  onRestoreGooglePlayPurchases: () => Promise<ShopActionOutcome>;
  onUpgradeHelper: (helperId: string) => HelperUpgradeResult;
  onToggleEquipItem: (itemId: string) => EquipShopItemResult;
  onToggleEffectsEnabled?: () => void;
  onClose: () => void;
}

interface ShopToastState {
  readonly tone: 'success' | 'info' | 'warn';
  readonly message: string;
}

/** Exact 4 premium shop categories — Eşyalar & Sandıklar merged per user specification */
export const PREMIUM_SHOP_TABS: readonly {
  readonly id: PremiumShopTabId;
  readonly label: string;
  readonly shortLabel: string;
}[] = [
  { id: 'crystals', label: 'Altın ve Kristal', shortLabel: 'Altın ve Kristal' },
  { id: 'special_offers', label: 'Özel Hayaletler', shortLabel: 'Özel Hayaletler' },
  { id: 'magic_items', label: 'Eşyalar ve Sandıklar', shortLabel: 'Eşyalar ve Sandıklar' },
  { id: 'daily_deals', label: 'Fırsatlar', shortLabel: 'Fırsatlar' },
];

function resolveInitialPremiumTab(
  tab: ShopItemCategory | PremiumShopTabId | undefined
): PremiumShopTabId {
  if (tab === 'chests') return 'magic_items';
  if (
    tab === 'crystals' ||
    tab === 'special_offers' ||
    tab === 'magic_items' ||
    tab === 'daily_deals'
  ) {
    return tab;
  }
  if (tab === 'helper') return 'special_offers';
  return 'crystals';
}

function formatNumber(n: number): string {
  return Math.max(0, Math.floor(n)).toLocaleString('tr-TR');
}

function formatCountdown(ms: number): string {
  const safeSec = Math.max(0, Math.floor(ms / 1000));
  const days = Math.floor(safeSec / 86400);
  const hours = Math.floor((safeSec % 86400) / 3600);
  const mins = Math.floor((safeSec % 3600) / 60);
  if (days > 0) return `${days}g ${hours}sa`;
  return `${String(hours).padStart(2, '0')}sa ${String(mins).padStart(2, '0')}dk`;
}

function getCrystalArtTier(productId: string): 'small' | 'medium' | 'large' | 'giant' {
  if (productId.includes('small') || productId.endsWith('_50')) return 'small';
  if (productId.includes('medium') || productId.endsWith('_120')) return 'medium';
  if (productId.includes('large') || productId.endsWith('_280')) return 'large';
  return 'giant';
}

export function GhostShopModal({
  open,
  goldWallet,
  displayGold,
  crystalWallet,
  permanentExtraLife,
  progression,
  trustedNowMs,
  selectedDifficulty = DEFAULT_DIFFICULTY,
  initialTab = 'crystals',
  singleTabOnly = false,
  isAdminTest = false,
  pausedFromGameplay = false,
  parentalPurchaseProtection = false,
  isAndroidPlayRuntime,
  billingStatus,
  billingBusyProductId,
  billingRestoring,
  crystalStoreProducts,
  goldStoreProducts = [],
  extraLifeStoreProduct,
  phoenixStoreProduct,
  phoenixQuotaRemainingSec = PHOENIX_DAILY_QUOTA_SECONDS,
  phoenixQuotaExhausted = false,
  dragonStoreCatalog,
  playerMaxLevel = 1,
  unlockedDifficulties = ['very_easy'],
  helperEnabled = true,
  onOpenPhoenixOffer,
  onToggleHelperEnabled,
  onSelectActiveHelper,
  onPurchaseCatalogHelper,
  onUpgradeCatalogHelper,
  onPurchaseDailyMixedDeal,
  onRequireParentalGate,
  onPurchaseItem,
  onPurchaseMagicItemPack,
  onPurchaseChest,
  onOpenChest,
  onOpenAllChestsOfType,
  onOpenAllChests,
  onClaimDailyFreeGift,
  onPurchaseDailyDiscount,
  onPurchaseDailyCrystalDeal,
  onPurchaseSpecialOffer,
  onClaimWeeklyCrystalQuest,
  onPurchaseGooglePlayCrystalPack,
  onPurchaseGooglePlayGoldPack,
  onPurchasePermanentExtraLife,
  onPurchaseDragonStarterPack,
  onPurchaseDragonSingleUpgrade,
  onPurchaseDragonFullEvolution,
  onRestoreGooglePlayPurchases,
  onUpgradeHelper,
  onToggleEquipItem,
  onClose,
}: GhostShopModalProps) {
  const [activeTab, setActiveTab] = useState<PremiumShopTabId>(() =>
    resolveInitialPremiumTab(initialTab)
  );
  const [toast, setToast] = useState<ShopToastState | null>(null);
  const [openRatesChest, setOpenRatesChest] = useState<AnyShopChestType | null>(null);
  const [chestReveal, setChestReveal] = useState<ShopChestRevealItem | null>(null);
  const [chestActionLocked, setChestActionLocked] = useState(false);
  const [helpersExpanded, setHelpersExpanded] = useState(true);
  const [inspectedHelperId, setInspectedHelperId] = useState<CatalogHelperId | null>(null);
  const [purchaseSuccess, setPurchaseSuccess] = useState<{
    readonly cardId: string;
    readonly key: number;
    readonly badgeText: string;
  } | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const purchaseSuccessTimerRef = useRef<number | null>(null);
  const purchaseLockRef = useRef(false);
  const wasOpenRef = useRef(false);
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);

  const helpers = useMemo(() => getShopCatalogByCategory('helper'), []);
  const diffProfile = DIFFICULTY_PROFILES[selectedDifficulty];

  const showToast = (tone: ShopToastState['tone'], message: string) => {
    setToast({ tone, message });
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(() => {
      setToast(null);
      toastTimerRef.current = null;
    }, 3200);
  };

  const triggerPurchaseSuccess = (cardId: string, badgeText = 'Alındı!') => {
    setPurchaseSuccess({ cardId, key: Date.now(), badgeText });
    if (purchaseSuccessTimerRef.current !== null) {
      window.clearTimeout(purchaseSuccessTimerRef.current);
    }
    purchaseSuccessTimerRef.current = window.setTimeout(() => {
      setPurchaseSuccess(null);
      purchaseSuccessTimerRef.current = null;
    }, 2000);
  };

  const runDirectPurchase = (fn: () => void) => {
    if (purchaseLockRef.current) return;
    purchaseLockRef.current = true;
    try {
      fn();
    } finally {
      window.setTimeout(() => {
        purchaseLockRef.current = false;
      }, 220);
    }
  };

  useEffect(() => {
    return () => {
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
      }
      if (purchaseSuccessTimerRef.current !== null) {
        window.clearTimeout(purchaseSuccessTimerRef.current);
      }
    };
  }, []);

  // Only initialize activeTab on closed -> open transition; NEVER reset tab or scroll on purchases or chest reveal!
  useEffect(() => {
    if (!open) {
      wasOpenRef.current = false;
      setToast(null);
      setChestReveal(null);
      setOpenRatesChest(null);
      setChestActionLocked(false);
      setPurchaseSuccess(null);
      setInspectedHelperId(null);
      purchaseLockRef.current = false;
      return;
    }
    if (!wasOpenRef.current) {
      wasOpenRef.current = true;
      setActiveTab(resolveInitialPremiumTab(initialTab));
      if (initialTab === 'helper') {
        setHelpersExpanded(true);
      }
    }
  }, [open, initialTab]);

  // Independent Escape key handler that never resets activeTab
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        if (inspectedHelperId) {
          setInspectedHelperId(null);
        } else if (chestReveal) {
          setChestReveal(null);
        } else {
          onClose();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose, chestReveal, inspectedHelperId]);

  if (!open) return null;

  const dailyDeals = getDailyDealsSnapshot(crystalWallet, trustedNowMs);
  const specialOffers = getSpecialOffersCatalog(trustedNowMs);
  const lifeCapDisplay = formatLifeCapacityDisplay(permanentExtraLife.purchasedPackCount);

  const ownedNormalChests = progression.chests.normal ?? 0;
  const ownedGoldChests = progression.chests.gold ?? 0;
  const ownedSpecialChests = progression.chests.special ?? 0;
  const ownedRareChests = crystalWallet.premiumChests.rare_item ?? 0;
  const ownedWeeklyChests = crystalWallet.premiumChests.weekly_special ?? 0;
  const totalOwnedShopChests =
    ownedNormalChests +
    ownedGoldChests +
    ownedSpecialChests +
    ownedRareChests +
    ownedWeeklyChests;

  const ownedChestCountForType = (type: AnyShopChestType): number => {
    if (type === 'gold') return ownedGoldChests;
    if (type === 'special') return ownedSpecialChests;
    if (type === 'normal') return ownedNormalChests;
    if (type === 'rare_item') return ownedRareChests;
    return ownedWeeklyChests;
  };

  const getChestRates = (type: AnyShopChestType): readonly ChestDropRateRow[] => {
    if (type === 'gold' || type === 'special' || type === 'normal') {
      return CHEST_DEFINITIONS[type].dropTable;
    }
    return PREMIUM_CHEST_DROP_TABLES[type as PremiumShopChestType];
  };

  const guardParental = (
    title: string,
    description: string,
    action: () => void
  ) => {
    if (parentalPurchaseProtection && onRequireParentalGate) {
      onRequireParentalGate(title, description, action);
      return;
    }
    action();
  };

  // Direct 1-tap Gold / Crystal shop purchases — NO second confirmation popup, guarded against double-clicks!
  const handleBuyMagicPack = (
    abilityId: AbilityId,
    quantity: MagicItemPackQuantity
  ) => {
    runDirectPurchase(() => {
      const res = onPurchaseMagicItemPack(abilityId, quantity);
      showToast(res.ok ? 'success' : 'warn', res.message);
      if (res.ok) {
        triggerPurchaseSuccess(`magic-${abilityId}`, `+${quantity} Eklendi!`);
      }
    });
  };

  const handleBuyChest = (offer: ShopChestOffer) => {
    runDirectPurchase(() => {
      const res = onPurchaseChest(offer.chestType);
      showToast(res.ok ? 'success' : 'warn', res.message);
      if (res.ok) {
        triggerPurchaseSuccess(`chest-${offer.chestType}`, '+1 Sandık!');
      }
    });
  };

  const handleOpenSingleChest = (chestType: AnyShopChestType) => {
    if (chestActionLocked) return;
    setChestActionLocked(true);
    try {
      const res = onOpenChest(chestType);
      if (res.ok && res.reveal) {
        setChestReveal(res.reveal);
      }
      showToast(res.ok ? 'success' : 'warn', res.message);
    } finally {
      window.setTimeout(() => setChestActionLocked(false), 260);
    }
  };

  const handleOpenAllChestsOfType = (chestType: AnyShopChestType) => {
    if (chestActionLocked) return;
    setChestActionLocked(true);
    try {
      const res = onOpenAllChestsOfType(chestType);
      if (res.ok && res.reveal) {
        setChestReveal(res.reveal);
      }
      showToast(res.ok ? 'success' : 'warn', res.message);
    } finally {
      window.setTimeout(() => setChestActionLocked(false), 320);
    }
  };

  const handleOpenAllOwnedChests = () => {
    if (chestActionLocked) return;
    setChestActionLocked(true);
    try {
      const res = onOpenAllChests();
      if (res.ok && res.reveal) {
        setChestReveal(res.reveal);
      }
      showToast(res.ok ? 'success' : 'warn', res.message);
    } finally {
      window.setTimeout(() => setChestActionLocked(false), 320);
    }
  };

  // Real-money Google Play purchases keep official parental protection & server verification intact
  const handleRealMoneyCrystalBuy = (pack: GooglePlayCrystalStoreProduct) => {
    guardParental(
      'Gerçek Para Satın Alma Onayı',
      `${pack.name} (${formatNumber(pack.crystalAmount)} Kristal) Google Play üzerinden satın alınacak.`,
      () => {
        void onPurchaseGooglePlayCrystalPack(pack.productId).then((res) => {
          showToast(res.ok ? 'success' : 'warn', res.message);
          if (res.ok) {
            triggerPurchaseSuccess(`crystal-${pack.productId}`, `+${formatNumber(pack.crystalAmount)} Kristal!`);
          }
        });
      }
    );
  };

  const handleRealMoneyGoldBuy = (pack: GooglePlayStoreProduct) => {
    if (!onPurchaseGooglePlayGoldPack) return;
    guardParental(
      'Gerçek Para Satın Alma Onayı',
      `${pack.name} (${formatNumber(pack.goldAmount)} Altın) Google Play üzerinden satın alınacak.`,
      () => {
        void onPurchaseGooglePlayGoldPack(pack.productId).then((res) => {
          showToast(res.ok ? 'success' : 'warn', res.message);
          if (res.ok) {
            triggerPurchaseSuccess(`gold-pack-${pack.productId}`, `+${formatNumber(pack.goldAmount)} Altın!`);
          }
        });
      }
    );
  };

  const handleRealMoneyExtraLifeBuy = () => {
    guardParental(
      'Kalıcı +1 Can Onayı',
      `Maksimum can kapasiteni kalıcı olarak ${extraLifeStoreProduct.currentCapacityLabel} → ${extraLifeStoreProduct.nextCapacityLabel} yapmak için onayla.`,
      () => {
        void onPurchasePermanentExtraLife().then((res) => {
          showToast(res.ok ? 'success' : 'warn', res.message);
          if (res.ok) {
            triggerPurchaseSuccess('perm-life', '+1 Kalıcı Can!');
          }
        });
      }
    );
  };

  const dragonOwnedFromWallet = isDragonHelperOwned(goldWallet);
  const dragonLevelFromWallet = getDragonEvolutionLevel(goldWallet);
  const resolvedDragonCatalog: GooglePlayDragonStoreCatalog =
    dragonStoreCatalog ??
    mergeDragonStoreProducts([], false, dragonOwnedFromWallet, dragonLevelFromWallet);

  const handleRealMoneyDragonStarterBuy = () => {
    if (!onPurchaseDragonStarterPack) return;
    guardParental(
      'Efsanevi Ejderha Paketi Onayı',
      `Efsanevi Ejderha Paketi (${resolvedDragonCatalog.starterPack.displayPrice}) Google Play üzerinden satın alınacak.`,
      () => {
        void onPurchaseDragonStarterPack().then((res) => {
          showToast(res.ok ? 'success' : 'warn', res.message);
          if (res.ok) {
            triggerPurchaseSuccess('dragon-pack', 'Ejderha Açıldı!');
          }
        });
      }
    );
  };

  const handleRealMoneyDragonSingleUpgrade = (
    offer: GooglePlayDragonSingleUpgradeStoreProduct
  ) => {
    if (!onPurchaseDragonSingleUpgrade) return;
    guardParental(
      `Ejderha Gelişim Onayı (Sv. ${offer.fromLevel} → ${offer.toLevel})`,
      `${offer.targetStageName} gelişimi (${offer.displayPrice}) Google Play üzerinden satın alınacak.`,
      () => {
        void onPurchaseDragonSingleUpgrade(offer).then((res) => {
          showToast(res.ok ? 'success' : 'warn', res.message);
          if (res.ok) {
            triggerPurchaseSuccess('dragon-pack', `Sv. ${offer.toLevel} Açıldı!`);
          }
        });
      }
    );
  };

  const handleRealMoneyDragonFullEvolution = (
    offer: GooglePlayDragonFullEvolutionStoreProduct
  ) => {
    if (!onPurchaseDragonFullEvolution) return;
    guardParental(
      'Ejderha Tam Gelişim Paketi Onayı',
      `Kalan tüm ejderha aşamaları (Sv. ${offer.fromLevel} → 5 · ${offer.displayPrice}) Google Play üzerinden satın alınacak.`,
      () => {
        void onPurchaseDragonFullEvolution(offer).then((res) => {
          showToast(res.ok ? 'success' : 'warn', res.message);
          if (res.ok) {
            triggerPurchaseSuccess('dragon-pack', 'Sv. 5 Tam Gelişim!');
          }
        });
      }
    );
  };

  const handleRestorePurchases = () => {
    void onRestoreGooglePlayPurchases().then((res) => {
      showToast(res.ok ? 'info' : 'warn', res.message);
    });
  };

  const handleSpecialOfferBuy = (offer: SpecialOfferDefinition) => {
    runDirectPurchase(() => {
      const res = onPurchaseSpecialOffer(offer.id);
      showToast(res.ok ? 'success' : 'warn', res.message);
      if (res.ok) {
        triggerPurchaseSuccess(`special-${offer.id}`, 'Satın Alındı!');
      }
    });
  };

  const ownedHelpersSet = new Set(goldWallet.ownedItemIds);

  const isPurchaseFxActive = (cardId: string): boolean =>
    purchaseSuccess !== null && purchaseSuccess.cardId === cardId;

  const renderPurchaseSuccessBadge = (cardId: string) => {
    if (!purchaseSuccess || purchaseSuccess.cardId !== cardId) return null;
    return (
      <div
        key={purchaseSuccess.key}
        data-testid="shop-purchase-success-fx"
        data-fx-key={cardId}
        role="status"
        aria-live="polite"
        className="shop-purchase-success-badge absolute top-2 right-2 z-10 inline-flex items-center gap-1 rounded-full border border-[#FDE68A]/85 bg-gradient-to-r from-[#065F46]/95 to-[#047857]/95 px-2 py-0.5 text-[10px] font-black text-[#FEF3C7] shadow-[0_4px_14px_rgba(16,185,129,0.45)]"
      >
        <Check className="w-3 h-3 text-[#6EE7B7] shrink-0" />
        <span>{purchaseSuccess.badgeText}</span>
      </div>
    );
  };

  return (
    <div
      data-testid="ghost-shop-modal"
      role="dialog"
      aria-modal="true"
      aria-label="Swamp Ghost Premium Mağaza"
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#040B0E]/82 backdrop-blur-[5px] p-2 sm:p-4 pointer-events-auto"
      onClick={(e) => {
        if (e.target === e.currentTarget && !chestReveal) {
          onClose();
        }
      }}
    >
      {/* OUTER METALLIC GOLD + DEEP SWAMP PREMIUM FRAME */}
      <div className="relative w-full max-w-[min(100vw-0.75rem,780px)] max-h-[96dvh] flex flex-col rounded-[22px] p-[2px] bg-gradient-to-b from-[#EED081] via-[#B48A3E] to-[#6B5022] shadow-[0_24px_64px_rgba(0,0,0,0.75)]">
        <div className="relative flex-1 min-h-0 flex flex-col rounded-[20px] bg-gradient-to-b from-[#0D1E26] via-[#0B191E] to-[#081316] text-[#F2F6F3] overflow-hidden">
          {/* Subtle top emerald crystal glow ambient */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -top-20 left-1/2 -translate-x-1/2 w-[360px] h-[140px] rounded-full bg-[#10B981]/14 blur-3xl"
          />

          {/* HEADER: Back, Title, Dual Live Balance (Altın + Bataklık Kristali) */}
          <header className="relative shrink-0 px-3 sm:px-5 pt-3 pb-2.5 border-b border-[#D6AE5A]/25 bg-[#09151B]/90">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <button
                  type="button"
                  data-testid="shop-close-btn"
                  onClick={onClose}
                  aria-label="Mağazayı Kapat"
                  className="w-9 h-9 rounded-xl border border-[#D6AE5A]/45 bg-[#12262F] hover:bg-[#193440] active:scale-95 text-[#F6E2A9] flex items-center justify-center transition cursor-pointer shrink-0"
                >
                  <ChevronLeft className="w-5 h-5" />
                </button>
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <Sparkles className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-[#EED081] shrink-0" />
                    <h2 className="text-[13px] sm:text-lg font-extrabold tracking-wide uppercase text-[#F8E7B9] whitespace-nowrap">
                      {singleTabOnly && activeTab === 'daily_deals' ? (
                        <span>Fırsatlar</span>
                      ) : (
                        <>
                          <span className="sm:hidden">Mağaza</span>
                          <span className="hidden sm:inline">Hayalet Mağazası</span>
                        </>
                      )}
                    </h2>
                  </div>
                  <p className="text-[10px] sm:text-xs text-[#8FB3A8] truncate">
                    {singleTabOnly && activeTab === 'daily_deals'
                      ? 'Günlük indirimler, haftalık teklifler ve özel paketler'
                      : pausedFromGameplay
                      ? 'Duraklatıldı · Anında cüzdana işlenir'
                      : 'Eşyalar, sandıklar ve kristaller'}
                  </p>
                </div>
              </div>

              {/* LIVE DUAL CURRENCY HEADER */}
              <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
                {/* Gold Balance */}
                <div
                  data-testid="shop-gold-balance"
                  title="Mevcut Altın Bakiyesi"
                  className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border border-[#E5BE67]/50 bg-[#1B1A12]/90 shadow-[inset_0_1px_0_rgba(255,244,200,0.18)]"
                >
                  <ShopGoldCoinIcon className="w-4 h-4 sm:w-[18px] sm:h-[18px] shrink-0" />
                  <span className="font-mono-num text-xs sm:text-sm font-extrabold text-[#FDE68A] tabular-nums">
                    {formatNumber(displayGold)}
                  </span>
                </div>

                {/* Bataklık Kristali Balance */}
                {singleTabOnly ? (
                  <div
                    data-testid="shop-crystal-balance"
                    title="Bataklık Kristali Bakiyesi"
                    className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border border-[#34D399]/55 bg-[#08241E]/95 shadow-[0_0_14px_rgba(16,185,129,0.22)]"
                  >
                    <SwampCrystalIcon className="w-4 h-4 sm:w-[18px] sm:h-[18px] shrink-0" />
                    <span className="font-mono-num text-xs sm:text-sm font-extrabold text-[#A7F3D0] tabular-nums">
                      {formatNumber(crystalWallet.balance)}
                    </span>
                  </div>
                ) : (
                  <button
                    type="button"
                    data-testid="shop-crystal-balance"
                    title="Bataklık Kristali Bakiyesi — Kristal Mağazasına git"
                    onClick={() => setActiveTab('crystals')}
                    className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border border-[#34D399]/55 bg-[#08241E]/95 shadow-[0_0_14px_rgba(16,185,129,0.22)] hover:border-[#6EE7B7] transition cursor-pointer"
                  >
                    <SwampCrystalIcon className="w-4 h-4 sm:w-[18px] sm:h-[18px] shrink-0" />
                    <span className="font-mono-num text-xs sm:text-sm font-extrabold text-[#A7F3D0] tabular-nums">
                      {formatNumber(crystalWallet.balance)}
                    </span>
                  </button>
                )}
              </div>
            </div>

            {isAdminTest && (
              <div className="mt-2 px-2.5 py-1 rounded-lg bg-[#3B2610]/80 border border-[#F59E0B]/45 text-[11px] text-[#FDE68A] font-semibold">
                Admin Test Modu aktif — gerçek satın alma ve kalıcı kayıt işlemleri izole edilir.
              </div>
            )}

            {/* 4-CATEGORY PREMIUM NAVIGATION BAR (Hidden in Direct Single-Tab Fırsatlar Mode) */}
            {!singleTabOnly && (
              <nav
                aria-label="Mağaza Kategorileri"
                className="mt-2.5 grid grid-cols-4 gap-1 sm:gap-1.5"
              >
                {PREMIUM_SHOP_TABS.map((tab) => {
                  const isActive = activeTab === tab.id;
                  const hasFreeGiftDot =
                    tab.id === 'daily_deals' && !dailyDeals.freeGift.claimed;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      data-testid={`shop-tab-${tab.id}`}
                      aria-selected={isActive}
                      onClick={() => setActiveTab(tab.id)}
                      className={`relative px-1 sm:px-2 py-1.5 sm:py-2 min-h-[38px] rounded-xl text-[9.5px] sm:text-xs font-extrabold tracking-tight leading-[1.12] text-center flex items-center justify-center transition-all cursor-pointer ${
                        isActive
                          ? 'bg-gradient-to-b from-[#E5BE67] to-[#B78B36] text-[#171209] shadow-[0_3px_12px_rgba(229,190,103,0.32)] border border-[#FFF2C6]/65'
                          : 'bg-[#12262E]/85 text-[#B4CEC6] hover:bg-[#18333D] border border-[#2C4A52]/65'
                      }`}
                    >
                      <span className="hidden sm:inline">{tab.label}</span>
                      <span className="sm:hidden">{tab.shortLabel}</span>
                      {hasFreeGiftDot && (
                        <span
                          aria-label="Ücretsiz günlük hediye hazır"
                          className="absolute top-1 right-1 w-2 h-2 rounded-full bg-[#34D399] shadow-[0_0_8px_#34D399]"
                        />
                      )}
                    </button>
                  );
                })}
              </nav>
            )}
          </header>

          {/* TOAST BANNER */}
          {toast && (
            <div
              data-testid="shop-toast"
              role="status"
              className={`mx-3 sm:mx-5 mt-2.5 px-3 py-2 rounded-xl text-xs font-bold border flex items-center gap-2 ${
                toast.tone === 'success'
                  ? 'bg-[#083026]/95 border-[#34D399]/60 text-[#A7F3D0]'
                  : toast.tone === 'warn'
                  ? 'bg-[#361619]/95 border-[#FB7185]/60 text-[#FECDD3]'
                  : 'bg-[#102636]/95 border-[#60A5FA]/55 text-[#DBEAFE]'
              }`}
            >
              <Sparkles className="w-3.5 h-3.5 shrink-0" />
              <span className="leading-snug">{toast.message}</span>
            </div>
          )}

          {/* MAIN SCROLLABLE CONTENT */}
          <div
            ref={scrollContainerRef}
            data-testid="shop-scroll-container"
            className="flex-1 min-h-0 overflow-y-auto px-3 sm:px-5 py-3 space-y-3"
          >
            {/* ============================================================
                MERGED TAB: EŞYALAR VE SANDIKLAR (Single-Unit Items + All Chests)
               ============================================================ */}
            {activeTab === 'magic_items' && (
              <div data-testid="shop-panel-magic-items" className="space-y-4">
                <section className="space-y-2.5">
                  <div className="flex items-center justify-between gap-2 px-1">
                    <div>
                      <h3 className="text-xs sm:text-sm font-extrabold text-[#F8E7B9]">
                        Sihirli Eşyalar
                      </h3>
                      <p className="text-[11px] sm:text-xs text-[#9ABAB0]">
                        Tekli satın alım · Envanterine anında eklenir (En fazla {ABILITY_MAX_CHARGES} stok).
                      </p>
                    </div>
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-[#122C34] border border-[#2E545F] text-[#A7F3D0] shrink-0">
                      {diffProfile.label}
                    </span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {ABILITY_IDS.map((abilityId) => {
                      const def = ABILITY_DEFINITIONS[abilityId];
                      const currentStock = goldWallet.abilityCharges[abilityId] ?? 0;
                      const singlePack = getMagicItemPackOptions(abilityId)[0];
                      const cooldownSec = getAbilityCooldownSec(abilityId, selectedDifficulty);
                      const maxUses = getAbilityMaxUsesPerLevel(abilityId, selectedDifficulty);
                      const isFull = currentStock >= ABILITY_MAX_CHARGES;
                      const canAfford = goldWallet.balance >= singlePack.goldPrice;
                      const fitsCapacity = currentStock + 1 <= ABILITY_MAX_CHARGES;
                      const lockRule = GOLD_SHOP_DUAL_LOCKS[`${abilityId}_1x`];
                      const lockEval = lockRule
                        ? evaluateShopPurchaseLock({
                            paymentCurrency: 'gold',
                            requiredLevel: lockRule.requiredLevel,
                            requiredDifficulty: lockRule.requiredDifficulty,
                            playerMaxLevel,
                            unlockedDifficulties,
                          })
                        : null;
                      const isDualLocked = Boolean(lockEval && !lockEval.allowed);
                      const disabled = isFull || !fitsCapacity;
                      const fxKey = `magic-${abilityId}`;
                      const fxActive = isPurchaseFxActive(fxKey);

                      return (
                        <article
                          key={abilityId}
                          data-testid={`magic-item-card-${abilityId}`}
                          className={`relative rounded-2xl border border-[#D6AE5A]/30 bg-gradient-to-b from-[#132931]/95 to-[#0D1E25]/95 p-3 flex flex-col justify-between gap-2.5 shadow-[0_6px_18px_rgba(0,0,0,0.3)] ${
                            fxActive ? 'shop-purchase-success-card' : ''
                          }`}
                        >
                          {renderPurchaseSuccessBadge(fxKey)}
                          <div className="flex items-start gap-2.5">
                            <div
                              className={`w-14 h-14 rounded-xl border border-[#E5BE67]/35 bg-[#0A181F] p-1.5 shrink-0 flex items-center justify-center ${
                                fxActive ? 'shop-purchase-icon-shine' : ''
                              }`}
                            >
                              <ShopItemArt itemId={abilityId} className="w-full h-full" />
                            </div>
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center justify-between gap-1.5">
                                <h4 className="text-xs sm:text-sm font-extrabold text-[#F8E7B9] truncate">
                                  {abilityId === 'ability_gold_magnet'
                                    ? 'Altın Mıknatısı Stoğu'
                                    : def.name}
                                </h4>
                                <span
                                  data-testid={`magic-stock-${abilityId}`}
                                  className="font-mono-num text-[10px] font-extrabold px-1.5 py-0.5 rounded-md bg-[#0B2A24] border border-[#34D399]/40 text-[#A7F3D0] shrink-0"
                                >
                                  Stok: {currentStock}
                                </span>
                              </div>
                              <p className="mt-1 text-[11px] leading-snug text-[#B7D0C8]">
                                {def.description}
                              </p>
                              <div className="mt-1.5 flex items-center gap-2 text-[10px] text-[#83A79E]">
                                <span className="inline-flex items-center gap-0.5">
                                  <Clock className="w-3 h-3" /> {cooldownSec}sn bekleme
                                </span>
                                <span>·</span>
                                <span className="inline-flex items-center gap-0.5">
                                  <Zap className="w-3 h-3" /> Bölüm başı {maxUses} kullanım
                                </span>
                              </div>
                            </div>
                          </div>

                          {/* Single-Unit Direct Purchase Button (No 2x/3x Pack Discounts) */}
                          <button
                            type="button"
                            data-testid={`buy-pack-${abilityId}-1x`}
                            disabled={disabled}
                            onClick={() => {
                              if (isDualLocked && lockEval?.reason) {
                                showToast('warn', lockEval.reason);
                                return;
                              }
                              handleBuyMagicPack(abilityId, 1);
                            }}
                            className={`w-full rounded-xl px-3 py-2 border text-xs font-extrabold transition cursor-pointer flex items-center justify-center gap-1.5 ${
                              disabled || isDualLocked
                                ? 'bg-[#0D1A20] border-[#263C44] text-[#6B8580] cursor-not-allowed'
                                : canAfford
                                ? 'bg-gradient-to-b from-[#1A3841] to-[#11262D] hover:from-[#224A56] hover:to-[#17343D] border-[#E5BE67]/55 text-[#FFF4D6] active:scale-[0.98]'
                                : 'bg-[#172128] border-[#4A3B28] text-[#B9A78A] hover:border-[#8C6E3B]'
                            }`}
                          >
                            {isDualLocked && lockRule ? (
                              <>
                                <Lock className="w-3.5 h-3.5 text-[#FBBF24]" />
                                <span>Kilitli · Sv.{lockRule.requiredLevel}</span>
                              </>
                            ) : isFull ? (
                              <span>Stok Dolu ({ABILITY_MAX_CHARGES}/{ABILITY_MAX_CHARGES})</span>
                            ) : (
                              <>
                                <span>Satın Al</span>
                                <ShopGoldCoinIcon className="w-3.5 h-3.5" />
                                <span className="font-mono-num text-[#FDE68A]">
                                  {formatNumber(singlePack.goldPrice)}
                                </span>
                              </>
                            )}
                          </button>
                        </article>
                      );
                    })}
                  </div>
                </section>

                {/* SECTION 2: SANDIKLAR (Merged directly under Sihirli Eşyalar) */}
                <section data-testid="shop-panel-chests" className="space-y-3 pt-1 border-t border-[#D6AE5A]/20">
                  <div className="flex items-center justify-between gap-2 px-1 pt-1">
                    <h3 className="text-xs sm:text-sm font-extrabold text-[#F8E7B9]">
                      Sandıklar
                    </h3>
                    <span className="text-[10px] font-bold text-[#9ABAB0]">
                      Şeffaf ödül olasılıkları
                    </span>
                  </div>
                  {/* Summary Bar */}
                  <div className="rounded-2xl border border-[#D6AE5A]/30 bg-[#10242C]/90 px-3 py-2.5 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <Package className="w-4 h-4 text-[#EED081] shrink-0" />
                    <div className="text-xs">
                      <span className="font-extrabold text-[#F8E7B9]">
                        Toplam Sandığın: {totalOwnedShopChests}
                      </span>
                      <span className="ml-2 text-[11px] text-[#9ABAB0]">
                        (Normal: {ownedNormalChests} · Altın: {ownedGoldChests} · Özel:{' '}
                        {ownedSpecialChests} · Nadir: {ownedRareChests} · Haftalık:{' '}
                        {ownedWeeklyChests})
                      </span>
                    </div>
                  </div>
                  {totalOwnedShopChests > 3 && (
                    <button
                      type="button"
                      data-testid="shop-open-all-chests-btn"
                      disabled={chestActionLocked}
                      onClick={handleOpenAllOwnedChests}
                      className="px-3 py-1.5 rounded-xl bg-gradient-to-r from-[#E5BE67] to-[#C89B3C] text-[#1A1308] text-xs font-extrabold shadow-[0_3px_12px_rgba(229,190,103,0.3)] hover:brightness-105 active:scale-95 transition cursor-pointer"
                    >
                      Tüm Sandıkları Aç ({totalOwnedShopChests})
                    </button>
                  )}
                </div>

                {/* Chest Cards Grid (Includes owned Normal Chests + all 4 Shop Chest Offers) */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {ownedNormalChests > 0 && (() => {
                    const normalDef = CHEST_DEFINITIONS.normal;
                    const normalRates = getChestRates('normal');
                    const normalRatesVisible = openRatesChest === 'normal';
                    return (
                      <article
                        key="normal"
                        data-testid="shop-chest-card-normal"
                        className="relative rounded-2xl border border-[#D6AE5A]/35 bg-gradient-to-b from-[#132932]/95 to-[#0B1B22]/95 p-3 flex flex-col justify-between gap-2.5"
                      >
                        <div className="flex items-start gap-2.5">
                          <div className="w-14 h-14 rounded-xl border border-[#E5BE67]/35 bg-[#09161C] p-1 shrink-0 flex items-center justify-center">
                            <ShopChestArt chestType="gold" className="w-full h-full opacity-90" />
                          </div>
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center justify-between gap-1.5">
                              <h3 className="text-xs sm:text-sm font-extrabold text-[#F8E7B9] truncate">
                                {normalDef.name}
                              </h3>
                              <span className="text-[9px] font-extrabold px-1.5 py-0.5 rounded bg-[#142F38] border border-[#3B6B7A] text-[#BAE6FD] shrink-0">
                                Oyun Ödülü
                              </span>
                            </div>
                            <p className="mt-0.5 text-[11px] leading-snug text-[#B6D0C8]">
                              {normalDef.subtitle}
                            </p>
                            <div className="mt-1.5 flex items-center justify-between gap-2">
                              <span
                                data-testid="shop-chest-owned-normal"
                                className="font-mono-num text-[10px] font-bold text-[#9AC2B7]"
                              >
                                Sende: {ownedNormalChests} adet
                              </span>
                              <button
                                type="button"
                                data-testid="shop-chest-rates-toggle-normal"
                                onClick={() =>
                                  setOpenRatesChest(normalRatesVisible ? null : 'normal')
                                }
                                className="inline-flex items-center gap-1 text-[10px] font-bold text-[#EED081] hover:underline cursor-pointer"
                              >
                                <Info className="w-3 h-3" />
                                {normalRatesVisible ? 'Oranları Gizle' : 'Açılış Oranları'}
                              </button>
                            </div>
                          </div>
                        </div>

                        {normalRatesVisible && (
                          <div
                            data-testid="shop-chest-rates-normal"
                            className="rounded-xl bg-[#08151B] border border-[#2C4E58] p-2 space-y-1"
                          >
                            <p className="text-[10px] font-extrabold uppercase tracking-wider text-[#EED081]">
                              Şeffaf Ödül Olasılıkları (%100)
                            </p>
                            {normalRates.map((row) => (
                              <div
                                key={row.label}
                                className="flex items-center justify-between text-[10px] text-[#C8DDD6]"
                              >
                                <span>{row.label}</span>
                                <span className="font-mono-num font-bold text-[#6EE7B7]">
                                  %{row.chancePercent}
                                </span>
                              </div>
                            ))}
                          </div>
                        )}

                        <div className="flex flex-wrap items-center gap-1.5">
                          <button
                            type="button"
                            data-testid="shop-open-chest-normal"
                            disabled={chestActionLocked}
                            onClick={() => handleOpenSingleChest('normal')}
                            className="flex-1 py-2 px-3 rounded-xl bg-gradient-to-b from-[#EED081] to-[#C29336] text-[#1A1308] text-xs font-extrabold hover:brightness-105 active:scale-95 transition cursor-pointer"
                          >
                            Aç ({ownedNormalChests})
                          </button>
                          {ownedNormalChests > 3 && (
                            <button
                              type="button"
                              data-testid="shop-open-all-chest-normal"
                              disabled={chestActionLocked}
                              onClick={() => handleOpenAllChestsOfType('normal')}
                              className="flex-1 py-2 px-2.5 rounded-xl bg-gradient-to-b from-[#34D399] to-[#059669] text-[#04241B] text-xs font-extrabold hover:brightness-105 active:scale-95 transition cursor-pointer whitespace-nowrap"
                            >
                              Tümünü Aç ({ownedNormalChests})
                            </button>
                          )}
                        </div>
                      </article>
                    );
                  })()}

                  {SHOP_CHEST_OFFERS.map((offer) => {
                    const owned = ownedChestCountForType(offer.chestType);
                    const rates = getChestRates(offer.chestType);
                    const ratesVisible = openRatesChest === offer.chestType;
                    const isCrystal = offer.currency === 'crystal';
                    const chestLockRule = !isCrystal ? GOLD_SHOP_DUAL_LOCKS[offer.id] : undefined;
                    const chestLockEval = chestLockRule
                      ? evaluateShopPurchaseLock({
                          paymentCurrency: 'gold',
                          requiredLevel: chestLockRule.requiredLevel,
                          requiredDifficulty: chestLockRule.requiredDifficulty,
                          playerMaxLevel,
                          unlockedDifficulties,
                        })
                      : null;
                    const chestLocked = Boolean(chestLockEval && !chestLockEval.allowed);
                    const canAfford = isCrystal
                      ? crystalWallet.balance >= offer.price
                      : goldWallet.balance >= offer.price;
                    const fxKey = `chest-${offer.chestType}`;
                    const fxActive = isPurchaseFxActive(fxKey);

                    return (
                      <article
                        key={offer.chestType}
                        data-testid={`shop-chest-card-${offer.chestType}`}
                        className={`relative rounded-2xl border border-[#D6AE5A]/35 bg-gradient-to-b from-[#132932]/95 to-[#0B1B22]/95 p-3 flex flex-col justify-between gap-2.5 ${
                          fxActive ? 'shop-purchase-success-card' : ''
                        }`}
                      >
                        {renderPurchaseSuccessBadge(fxKey)}
                        <div className="flex items-start gap-2.5">
                          <div
                            className={`w-14 h-14 rounded-xl border border-[#E5BE67]/35 bg-[#09161C] p-1 shrink-0 flex items-center justify-center ${
                              fxActive ? 'shop-purchase-icon-shine' : ''
                            }`}
                          >
                            <ShopChestArt
                              chestType={
                                offer.chestType === 'normal' ? 'gold' : offer.chestType
                              }
                              className="w-full h-full"
                            />
                          </div>
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center justify-between gap-1.5">
                              <h3 className="text-xs sm:text-sm font-extrabold text-[#F8E7B9] truncate">
                                {offer.name}
                              </h3>
                              {offer.badge && (
                                <span className="text-[9px] font-extrabold px-1.5 py-0.5 rounded bg-[#0C332B] border border-[#34D399]/45 text-[#6EE7B7] shrink-0">
                                  {offer.badge}
                                </span>
                              )}
                            </div>
                            <p className="mt-0.5 text-[11px] leading-snug text-[#B6D0C8]">
                              {offer.subtitle}
                            </p>
                            <div className="mt-1.5 flex items-center justify-between gap-2">
                              <span
                                data-testid={`shop-chest-owned-${offer.chestType}`}
                                className="font-mono-num text-[10px] font-bold text-[#9AC2B7]"
                              >
                                Sende: {owned} adet
                              </span>
                              <button
                                type="button"
                                data-testid={`shop-chest-rates-toggle-${offer.chestType}`}
                                onClick={() =>
                                  setOpenRatesChest(ratesVisible ? null : offer.chestType)
                                }
                                className="inline-flex items-center gap-1 text-[10px] font-bold text-[#EED081] hover:underline cursor-pointer"
                              >
                                <Info className="w-3 h-3" />
                                {ratesVisible ? 'Oranları Gizle' : 'Açılış Oranları'}
                              </button>
                            </div>
                          </div>
                        </div>

                        {/* Transparent Drop Rates Table (Visible Before Opening) */}
                        {ratesVisible && (
                          <div
                            data-testid={`shop-chest-rates-${offer.chestType}`}
                            className="rounded-xl bg-[#08151B] border border-[#2C4E58] p-2 space-y-1"
                          >
                            <p className="text-[10px] font-extrabold uppercase tracking-wider text-[#EED081]">
                              Şeffaf Ödül Olasılıkları (%100)
                            </p>
                            {rates.map((row) => (
                              <div
                                key={row.label}
                                className="flex items-center justify-between text-[10px] text-[#C8DDD6]"
                              >
                                <span>{row.label}</span>
                                <span className="font-mono-num font-bold text-[#6EE7B7]">
                                  %{row.chancePercent}
                                </span>
                              </div>
                            ))}
                          </div>
                        )}

                        <div className="space-y-1.5">
                          {chestLocked && chestLockEval?.reason && (
                            <p
                              data-testid={`shop-chest-lock-${offer.chestType}`}
                              className="text-[10px] font-bold text-[#FDE68A] inline-flex items-center gap-1"
                            >
                              <Lock className="w-3 h-3 shrink-0" />
                              <span>{chestLockEval.reason}</span>
                            </p>
                          )}
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              data-testid={`shop-buy-chest-${offer.chestType}`}
                              onClick={() => {
                                if (chestLocked) {
                                  showToast(
                                    'warn',
                                    chestLockEval?.reason ||
                                      'Bu sandık için seviye ve zorluk kilidi henüz açılmadı.'
                                  );
                                  return;
                                }
                                handleBuyChest(offer);
                              }}
                              className={`flex-1 py-2 px-2.5 rounded-xl border text-xs font-extrabold flex items-center justify-center gap-1.5 transition cursor-pointer active:scale-[0.98] ${
                                chestLocked
                                  ? 'bg-[#122026] border-[#2C424B] text-[#7D9793]'
                                  : canAfford
                                  ? isCrystal
                                    ? 'bg-gradient-to-b from-[#0E4A3B] to-[#08342A] border-[#34D399]/65 text-[#ECFDF5] hover:brightness-110'
                                    : 'bg-gradient-to-b from-[#2A3927] to-[#1A291C] border-[#E5BE67]/60 text-[#FEF3C7] hover:brightness-110'
                                  : 'bg-[#142027] border-[#3B4B52] text-[#8DA3A0]'
                              }`}
                            >
                              {chestLocked ? (
                                <>
                                  <Lock className="w-3.5 h-3.5" />
                                  <span>Kilitli</span>
                                </>
                              ) : (
                                <>
                                  <span>Satın Al</span>
                                  {isCrystal ? (
                                    <SwampCrystalIcon className="w-3.5 h-3.5" />
                                  ) : (
                                    <ShopGoldCoinIcon className="w-3.5 h-3.5" />
                                  )}
                                  <span className="font-mono-num">{formatNumber(offer.price)}</span>
                                </>
                              )}
                            </button>

                            {owned > 0 && (
                              <button
                                type="button"
                                data-testid={`shop-open-chest-${offer.chestType}`}
                                disabled={chestActionLocked}
                                onClick={() => handleOpenSingleChest(offer.chestType)}
                                className="px-3 py-2 rounded-xl bg-gradient-to-b from-[#EED081] to-[#C29336] text-[#1A1308] text-xs font-extrabold hover:brightness-105 active:scale-95 transition cursor-pointer shrink-0"
                              >
                                Aç ({owned})
                              </button>
                            )}
                          </div>

                          {owned > 3 && (
                            <button
                              type="button"
                              data-testid={`shop-open-all-chest-${offer.chestType}`}
                              disabled={chestActionLocked}
                              onClick={() => handleOpenAllChestsOfType(offer.chestType)}
                              className="w-full py-1.5 px-3 rounded-xl bg-gradient-to-b from-[#34D399] to-[#059669] text-[#04241B] text-xs font-extrabold shadow-[0_3px_10px_rgba(16,185,129,0.28)] hover:brightness-105 active:scale-[0.98] transition cursor-pointer"
                            >
                              Tümünü Aç ({owned})
                            </button>
                          )}
                        </div>
                      </article>
                    );
                  })}
                </div>
                </section>
              </div>
            )}

            {/* ============================================================
                TAB 3: GÜNLÜK FIRSATLAR (Strictly Separate From Daily Login!)
               ============================================================ */}
            {activeTab === 'daily_deals' && (
              <div data-testid="shop-panel-daily-deals" className="space-y-3">
                <div className="rounded-2xl border border-[#D6AE5A]/30 bg-[#10242C]/90 px-3 py-2.5 flex items-center justify-between gap-2">
                  <div>
                    <h3 className="text-xs sm:text-sm font-extrabold text-[#F8E7B9]">
                      Günün Bataklık Fırsatları
                    </h3>
                    <p className="text-[11px] text-[#9ABAB0]">
                      Günlük giriş ödüllerinden bağımsızdır · Her gün 00:00 UTC yenilenir.
                    </p>
                  </div>
                  <div
                    data-testid="daily-deals-countdown"
                    className="flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#09181F] border border-[#34D399]/35 font-mono-num text-[11px] font-bold text-[#A7F3D0] shrink-0"
                  >
                    <Clock className="w-3.5 h-3.5 text-[#34D399]" />
                    {formatCountdown(Math.max(0, dailyDeals.nextResetMs - trustedNowMs))}
                  </div>
                </div>

                {/* MIXED DAILY DEALS (Single-Unit Gold & Crystal Daily Discounts — No 2x/3x Multi-Buy) */}
                {dailyDeals.mixedOffers.length > 0 && onPurchaseDailyMixedDeal && (
                  <section
                    data-testid="daily-mixed-deals-section"
                    className="space-y-2"
                  >
                    <div className="flex items-center justify-between px-1">
                      <span className="text-[11px] font-extrabold text-[#F8E7B9]">
                        Karışık Altın &amp; Kristal Fırsatları
                      </span>
                      <span className="text-[10px] font-bold text-[#6EE7B7]">
                        Tekli Günlük İndirim
                      </span>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                      {dailyDeals.mixedOffers.map((offer) => {
                        const isGold = offer.currency === 'gold';
                        const pricing = offer.pricingByQty[1];
                        const soldOut = offer.remainingToday <= 0;
                        const canAfford = isGold
                          ? goldWallet.balance >= pricing.finalTotalPrice
                          : crystalWallet.balance >= pricing.finalTotalPrice;
                        const fxKey = `mixed-${offer.id}`;
                        const fxActive = isPurchaseFxActive(fxKey);

                        return (
                          <article
                            key={offer.id}
                            data-testid={`daily-mixed-deal-card-${offer.id}`}
                            className={`relative rounded-2xl border p-3 flex flex-col justify-between gap-2.5 ${
                              isGold
                                ? 'border-[#E5BE67]/50 bg-gradient-to-b from-[#252315]/95 to-[#161812]/95'
                                : 'border-[#38BDF8]/45 bg-gradient-to-b from-[#10293B]/95 to-[#0B1A28]/95'
                            } ${fxActive ? 'shop-purchase-success-card' : ''}`}
                          >
                            {renderPurchaseSuccessBadge(fxKey)}
                            <div>
                              <div className="flex items-center justify-between gap-1">
                                <span
                                  className={`inline-flex items-center gap-1 text-[10px] font-extrabold uppercase ${
                                    isGold ? 'text-[#FDE68A]' : 'text-[#7DD3FC]'
                                  }`}
                                >
                                  {isGold ? (
                                    <ShopGoldCoinIcon className="w-3.5 h-3.5" />
                                  ) : (
                                    <SwampCrystalIcon className="w-3.5 h-3.5" />
                                  )}
                                  {isGold ? 'Altın Fırsatı' : 'Kristal Fırsatı'}
                                </span>
                                <span className="px-1.5 py-0.5 rounded bg-[#7C2D12] text-[#FDE68A] text-[10px] font-black">
                                  -%{pricing.effectiveCombinedDiscountPercent}
                                </span>
                              </div>

                              <div className="mt-2 flex items-center gap-2">
                                <div className="w-10 h-10 rounded-lg bg-[#0D1A1F] border border-[#D6AE5A]/30 p-1 shrink-0 flex items-center justify-center">
                                  {offer.rewardKind === 'rare_item_chest' ? (
                                    <ShopChestArt chestType="rare_item" className="w-full h-full" />
                                  ) : offer.abilityId ? (
                                    <ShopItemArt itemId={offer.abilityId} className="w-full h-full" />
                                  ) : null}
                                </div>
                                <div className="min-w-0">
                                  <h4 className="text-xs font-extrabold text-[#FEF3C7] leading-tight truncate">
                                    {offer.title}
                                  </h4>
                                  <p className="mt-0.5 text-[10px] text-[#9ABAB0] leading-snug line-clamp-2">
                                    {offer.description}
                                  </p>
                                </div>
                              </div>
                            </div>

                            <button
                              type="button"
                              data-testid={`buy-daily-mixed-${offer.id}`}
                              disabled={soldOut}
                              onClick={() => {
                                runDirectPurchase(() => {
                                  const res = onPurchaseDailyMixedDeal(offer.id, 1);
                                  showToast(res.ok ? 'success' : 'warn', res.message);
                                  if (res.ok) {
                                    triggerPurchaseSuccess(fxKey, '+1 Alındı!');
                                  }
                                });
                              }}
                              className={`w-full py-2 rounded-xl text-xs font-extrabold flex items-center justify-center gap-1.5 transition cursor-pointer ${
                                soldOut
                                  ? 'bg-[#172024] border border-[#2D3F46] text-[#6E8683] cursor-not-allowed'
                                  : canAfford
                                  ? isGold
                                    ? 'bg-gradient-to-b from-[#EED081] to-[#C29336] text-[#1A1308] hover:brightness-105 active:scale-95'
                                    : 'bg-gradient-to-b from-[#10B981] to-[#047857] text-[#ECFDF5] hover:brightness-110 active:scale-95'
                                  : 'bg-[#19262C] border border-[#3E4F55] text-[#9EB2AE]'
                              }`}
                            >
                              {soldOut ? (
                                'Bugün Alındı ✓'
                              ) : (
                                <>
                                  {pricing.originalTotalPrice > pricing.finalTotalPrice && (
                                    <span className="font-mono-num text-[10px] line-through opacity-75">
                                      {formatNumber(pricing.originalTotalPrice)}
                                    </span>
                                  )}
                                  {isGold ? (
                                    <ShopGoldCoinIcon className="w-3.5 h-3.5" />
                                  ) : (
                                    <SwampCrystalIcon className="w-3.5 h-3.5" />
                                  )}
                                  <span className="font-mono-num">
                                    {formatNumber(pricing.finalTotalPrice)}
                                  </span>
                                </>
                              )}
                            </button>
                          </article>
                        );
                      })}
                    </div>
                  </section>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  {/* SLOT 1: GÜNÜN ÜCRETSİZ HEDİYESİ */}
                  <article
                    data-testid="daily-deal-free-gift"
                    className={`relative rounded-2xl border border-[#34D399]/45 bg-gradient-to-b from-[#0E2F29]/95 to-[#091E1B]/95 p-3 flex flex-col justify-between gap-3 ${
                      isPurchaseFxActive('daily-free') ? 'shop-purchase-success-card' : ''
                    }`}
                  >
                    {renderPurchaseSuccessBadge('daily-free')}
                    <div>
                      <div className="flex items-center justify-between gap-1">
                        <span className="inline-flex items-center gap-1 text-[10px] font-extrabold uppercase text-[#6EE7B7]">
                          <Gift className="w-3.5 h-3.5" /> Ücretsiz Hediye
                        </span>
                        <span className="text-[10px] font-bold text-[#A7F3D0]">1x / Gün</span>
                      </div>
                      <h4 className="mt-1.5 text-sm font-extrabold text-[#ECFDF5]">
                        {dailyDeals.freeGift.title}
                      </h4>
                      <p className="mt-1 text-[11px] leading-snug text-[#B4DDD1]">
                        {dailyDeals.freeGift.subtitle}
                      </p>
                    </div>
                    <button
                      type="button"
                      data-testid="claim-daily-free-gift-btn"
                      disabled={dailyDeals.freeGift.claimed}
                      onClick={() => {
                        runDirectPurchase(() => {
                          const res = onClaimDailyFreeGift();
                          showToast(res.ok ? 'success' : 'info', res.message);
                          if (res.ok) {
                            triggerPurchaseSuccess('daily-free', 'Hediye Alındı!');
                          }
                        });
                      }}
                      className={`w-full py-2 rounded-xl text-xs font-extrabold transition cursor-pointer ${
                        dailyDeals.freeGift.claimed
                          ? 'bg-[#102624] border border-[#274B44] text-[#6B968B] cursor-not-allowed'
                          : 'bg-gradient-to-b from-[#34D399] to-[#059669] text-[#04241B] shadow-[0_3px_12px_rgba(16,185,129,0.32)] hover:brightness-105 active:scale-95'
                      }`}
                    >
                      {dailyDeals.freeGift.claimed ? 'Bugün Alındı ✓' : 'Ücretsiz Al'}
                    </button>
                  </article>

                  {/* SLOT 2: GÜNÜN İNDİRİMİ (Direct 1-tap Gold purchase) */}
                  <article
                    data-testid="daily-deal-discount"
                    className={`relative rounded-2xl border border-[#E5BE67]/45 bg-gradient-to-b from-[#252416]/95 to-[#171913]/95 p-3 flex flex-col justify-between gap-3 ${
                      isPurchaseFxActive('daily-discount') ? 'shop-purchase-success-card' : ''
                    }`}
                  >
                    {renderPurchaseSuccessBadge('daily-discount')}
                    <div>
                      <div className="flex items-center justify-between gap-1">
                        <span className="inline-flex items-center gap-1 text-[10px] font-extrabold uppercase text-[#FDE68A]">
                          <Tag className="w-3.5 h-3.5" /> Günün İndirimi
                        </span>
                        <span className="px-1.5 py-0.5 rounded bg-[#7C2D12] text-[#FDE68A] text-[10px] font-black">
                          -%{dailyDeals.discount.discountPercent}
                        </span>
                      </div>
                      <div className="mt-2 flex items-center gap-2">
                        <div
                          className={`w-11 h-11 rounded-lg bg-[#0D1A1F] border border-[#E5BE67]/30 p-1 shrink-0 ${
                            isPurchaseFxActive('daily-discount') ? 'shop-purchase-icon-shine' : ''
                          }`}
                        >
                          <ShopItemArt
                            itemId={dailyDeals.discount.abilityId}
                            className="w-full h-full"
                          />
                        </div>
                        <div className="min-w-0">
                          <h4 className="text-xs sm:text-sm font-extrabold text-[#FEF3C7] leading-tight">
                            {dailyDeals.discount.title}
                          </h4>
                          <div className="mt-1 flex items-center gap-1.5 font-mono-num">
                            <span className="text-[11px] line-through text-[#9A8B6F]">
                              {formatNumber(dailyDeals.discount.originalGoldPrice)}
                            </span>
                            <span className="inline-flex items-center gap-0.5 text-xs font-extrabold text-[#FDE68A]">
                              <ShopGoldCoinIcon className="w-3.5 h-3.5" />
                              {formatNumber(dailyDeals.discount.discountedGoldPrice)}
                            </span>
                          </div>
                        </div>
                      </div>
                    </div>
                    <button
                      type="button"
                      data-testid="buy-daily-discount-btn"
                      disabled={dailyDeals.discount.claimed}
                      onClick={() => {
                        runDirectPurchase(() => {
                          const res = onPurchaseDailyDiscount();
                          showToast(res.ok ? 'success' : 'warn', res.message);
                          if (res.ok) {
                            triggerPurchaseSuccess('daily-discount', 'Satın Alındı!');
                          }
                        });
                      }}
                      className={`w-full py-2 rounded-xl text-xs font-extrabold transition cursor-pointer ${
                        dailyDeals.discount.claimed
                          ? 'bg-[#1D1E19] border border-[#3E3C2F] text-[#7A7763] cursor-not-allowed'
                          : 'bg-gradient-to-b from-[#EED081] to-[#C29336] text-[#1A1308] hover:brightness-105 active:scale-95'
                      }`}
                    >
                      {dailyDeals.discount.claimed ? 'Satın Alındı ✓' : 'İndirimli Al'}
                    </button>
                  </article>

                  {/* SLOT 3: GÜNÜN ÖZEL FIRSATI (Direct 1-tap Crystal purchase) */}
                  <article
                    data-testid="daily-deal-crystal"
                    className={`relative rounded-2xl border border-[#38BDF8]/45 bg-gradient-to-b from-[#10283B]/95 to-[#0B1A28]/95 p-3 flex flex-col justify-between gap-3 ${
                      isPurchaseFxActive('daily-crystal') ? 'shop-purchase-success-card' : ''
                    }`}
                  >
                    {renderPurchaseSuccessBadge('daily-crystal')}
                    <div>
                      <div className="flex items-center justify-between gap-1">
                        <span className="inline-flex items-center gap-1 text-[10px] font-extrabold uppercase text-[#7DD3FC]">
                          <Flame className="w-3.5 h-3.5" /> Günün Özel Fırsatı
                        </span>
                        <span className="text-[10px] font-bold text-[#6EE7B7]">Kristal</span>
                      </div>
                      <h4 className="mt-1.5 text-sm font-extrabold text-[#E0F2FE]">
                        {dailyDeals.crystalDeal.title}
                      </h4>
                      <p className="mt-1 text-[11px] leading-snug text-[#B4D4E6]">
                        {dailyDeals.crystalDeal.description}
                      </p>
                    </div>
                    <button
                      type="button"
                      data-testid="buy-daily-crystal-deal-btn"
                      disabled={dailyDeals.crystalDeal.claimed}
                      onClick={() => {
                        runDirectPurchase(() => {
                          const res = onPurchaseDailyCrystalDeal();
                          showToast(res.ok ? 'success' : 'warn', res.message);
                          if (res.ok) {
                            triggerPurchaseSuccess('daily-crystal', 'Satın Alındı!');
                          }
                        });
                      }}
                      className={`w-full py-2 rounded-xl text-xs font-extrabold flex items-center justify-center gap-1.5 transition cursor-pointer ${
                        dailyDeals.crystalDeal.claimed
                          ? 'bg-[#12202C] border border-[#2C4252] text-[#6E899E] cursor-not-allowed'
                          : 'bg-gradient-to-b from-[#10B981] to-[#047857] text-[#ECFDF5] shadow-[0_3px_12px_rgba(16,185,129,0.28)] hover:brightness-110 active:scale-95'
                      }`}
                    >
                      {dailyDeals.crystalDeal.claimed ? (
                        'Bugün Alındı ✓'
                      ) : (
                        <>
                          <SwampCrystalIcon className="w-3.5 h-3.5" />
                          <span>{formatNumber(dailyDeals.crystalDeal.crystalPrice)} Kristal</span>
                        </>
                      )}
                    </button>
                  </article>
                </div>

                {/* MOVED SPECIAL OFFER CATEGORIES: Haftalık Teklif, Nadir Paket, Özel Sandık, Koleksiyon */}
                <section data-testid="daily-deals-special-offers-section" className="space-y-2 pt-1">
                  <div className="flex items-center justify-between gap-2 px-1">
                    <div>
                      <h3 className="text-xs sm:text-sm font-extrabold text-[#F8E7B9]">
                        Haftalık &amp; Koleksiyon Fırsatları
                      </h3>
                      <p className="text-[10.5px] text-[#9ABAB0]">
                        Haftalık Teklif, Nadir Paket, Özel Sandık ve Koleksiyon teklifleri tek yerde.
                      </p>
                    </div>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {specialOffers.map((offer) => {
                      const activeCheck = isSpecialOfferActiveAt(offer, trustedNowMs);
                      const active = activeCheck.active;
                      const remainingMs =
                        offer.endsAtMs !== null ? Math.max(0, offer.endsAtMs - trustedNowMs) : null;
                      const ownedOneTime =
                        Boolean(offer.oneTimeOnly) &&
                        crystalWallet.ownedSpecialProductIds.includes(offer.id);
                      const offerBadge =
                        offer.category === 'weekly_offer'
                          ? 'Haftalık Teklif'
                          : offer.category === 'rare_pack'
                          ? 'Nadir Paket'
                          : offer.category === 'special_chest'
                          ? 'Özel Sandık'
                          : 'Koleksiyon';

                      const fxKey = `special-${offer.id}`;
                      const fxActive = isPurchaseFxActive(fxKey);

                      return (
                        <article
                          key={offer.id}
                          data-testid={`special-offer-card-${offer.id}`}
                          className={`relative rounded-2xl border border-[#D6AE5A]/35 bg-gradient-to-b from-[#132932]/95 to-[#0B1A22]/95 p-3 flex flex-col justify-between gap-2.5 ${
                            fxActive ? 'shop-purchase-success-card' : ''
                          }`}
                        >
                          {renderPurchaseSuccessBadge(fxKey)}
                          <div>
                            <div className="flex items-center justify-between gap-1.5">
                              <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-[#2A2210] border border-[#E5BE67]/40 text-[9px] font-extrabold uppercase text-[#FDE68A]">
                                <Crown className="w-3 h-3" /> {offerBadge}
                              </span>
                              <span
                                className={`inline-flex items-center gap-1 font-mono-num text-[10px] font-bold ${
                                  active ? 'text-[#6EE7B7]' : 'text-[#FCA5A5]'
                                }`}
                              >
                                <Clock className="w-3 h-3" />
                                {!active
                                  ? 'Süresi Doldu'
                                  : remainingMs !== null
                                  ? formatCountdown(remainingMs)
                                  : 'Kalıcı'}
                              </span>
                            </div>
                            <h4 className="mt-1.5 text-sm font-extrabold text-[#F8E7B9]">
                              {offer.name}
                            </h4>
                            <p className="mt-0.5 text-[11px] leading-snug text-[#B4D0C8]">
                              {offer.description}
                            </p>
                          </div>

                          <button
                            type="button"
                            data-testid={`buy-special-offer-${offer.id}`}
                            disabled={!active || ownedOneTime}
                            onClick={() => handleSpecialOfferBuy(offer)}
                            className={`w-full py-2 rounded-xl text-xs font-extrabold flex items-center justify-center gap-1.5 transition cursor-pointer ${
                              ownedOneTime
                                ? 'bg-[#102624] border border-[#274B44] text-[#6B968B] cursor-not-allowed'
                                : !active
                                ? 'bg-[#1D1B1F] border border-[#3B333D] text-[#7D7580] cursor-not-allowed'
                                : 'bg-gradient-to-b from-[#10B981] to-[#047857] text-[#ECFDF5] hover:brightness-110 active:scale-95'
                            }`}
                          >
                            {ownedOneTime ? (
                              'Sahipsin ✓'
                            ) : !active ? (
                              'Teklif Sona Erdi'
                            ) : (
                              <>
                                <SwampCrystalIcon className="w-3.5 h-3.5" />
                                <span>{formatNumber(offer.crystalPrice)}</span>
                              </>
                            )}
                          </button>
                        </article>
                      );
                    })}
                  </div>
                </section>
              </div>
            )}

            {/* ============================================================
                TAB 4: KRİSTAL MAĞAZASI (4 Real-Money Packs + Free Weekly Quests)
               ============================================================ */}
            {activeTab === 'crystals' && (
              <div data-testid="shop-panel-crystals" className="space-y-3">
                {/* Honest Billing Status Notice */}
                <div className="rounded-2xl border border-[#34D399]/35 bg-[#09211C]/90 px-3 py-2.5 flex flex-wrap items-center justify-between gap-2">
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      <ShieldCheck className="w-4 h-4 text-[#34D399] shrink-0" />
                      <span className="text-xs font-extrabold text-[#A7F3D0]">
                        Google Play Güvenli Kristal Satın Alma
                      </span>
                    </div>
                    <p className="mt-0.5 text-[11px] text-[#9BC4B7]">
                      {!isAndroidPlayRuntime
                        ? 'Gerçek para ile kristal paketleri yalnızca Google Play Android sürümünde satın alınabilir. Oyun içinden ücretsiz kristal kazanmaya devam edebilirsin!'
                        : billingStatus?.verificationConfigured
                        ? 'Google Play Faturalandırma ve sunucu doğrulaması aktif.'
                        : 'Google Play sunucu doğrulama anahtarı henüz yapılandırılmamış; sahte veya doğrulanmamış satın alma uygulanmaz.'}
                    </p>
                  </div>
                  <button
                    type="button"
                    data-testid="restore-play-purchases-btn"
                    disabled={billingRestoring}
                    onClick={handleRestorePurchases}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border border-[#34D399]/45 bg-[#0E3129] hover:bg-[#144338] text-[11px] font-bold text-[#A7F3D0] transition cursor-pointer shrink-0"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${billingRestoring ? 'animate-spin' : ''}`} />
                    Satın Alımları Geri Yükle
                  </button>
                </div>

                {/* 4 Crystal Packs Grid */}
                <div className="grid grid-cols-2 gap-2.5">
                  {crystalStoreProducts.map((pack) => {
                    const isBusy = billingBusyProductId === pack.productId;
                    const tier = getCrystalArtTier(pack.productId);
                    const canPurchaseNow =
                      isAndroidPlayRuntime &&
                      pack.availableForPurchase &&
                      Boolean(billingStatus?.verificationConfigured) &&
                      !isAdminTest;

                    const fxKey = `crystal-${pack.productId}`;
                    const fxActive = isPurchaseFxActive(fxKey);

                    return (
                      <article
                        key={pack.productId}
                        data-testid={`crystal-pack-card-${pack.productId}`}
                        className={`relative rounded-2xl border border-[#34D399]/35 bg-gradient-to-b from-[#0E2B27]/95 to-[#091A1C]/95 p-3 flex flex-col justify-between gap-2 shadow-[0_6px_20px_rgba(0,0,0,0.3)] ${
                          fxActive ? 'shop-purchase-success-card' : ''
                        }`}
                      >
                        {renderPurchaseSuccessBadge(fxKey)}
                        {pack.badge && !fxActive && (
                          <span className="absolute top-2 right-2 px-1.5 py-0.5 rounded-md bg-gradient-to-r from-[#EED081] to-[#C89B3C] text-[#1A1308] text-[9px] font-black uppercase tracking-wide">
                            {pack.badge}
                          </span>
                        )}
                        <div className="flex flex-col items-center text-center pt-1">
                          <div className={fxActive ? 'shop-purchase-icon-shine' : ''}>
                            <CrystalPackArt tier={tier} className="w-14 h-14 sm:w-16 sm:h-16" />
                          </div>
                          <h3 className="mt-1 text-xs sm:text-sm font-extrabold text-[#ECFDF5]">
                            {pack.name}
                          </h3>
                          <div className="mt-0.5 inline-flex items-center gap-1 font-mono-num text-sm sm:text-base font-black text-[#6EE7B7]">
                            <SwampCrystalIcon className="w-4 h-4" />
                            <span>+{formatNumber(pack.crystalAmount)}</span>
                          </div>
                          <p className="mt-1 text-[10px] leading-snug text-[#9BC4B7]">
                            {pack.description}
                          </p>
                        </div>

                        <button
                          type="button"
                          data-testid={`buy-crystal-pack-${pack.productId}`}
                          disabled={isBusy}
                          onClick={() => handleRealMoneyCrystalBuy(pack)}
                          className={`w-full py-2 rounded-xl text-xs font-extrabold transition cursor-pointer ${
                            canPurchaseNow
                              ? 'bg-gradient-to-b from-[#34D399] to-[#059669] text-[#04241B] hover:brightness-110 active:scale-95'
                              : 'bg-[#12272D] border border-[#2D5056] text-[#9CC2B8] hover:border-[#34D399]/50'
                          }`}
                        >
                          {isBusy
                            ? 'Doğrulanıyor...'
                            : pack.formattedPrice ?? pack.defaultPriceLabel ?? 'Google Play'}
                        </button>
                      </article>
                    );
                  })}
                </div>

                {/* 4 REAL-MONEY GOLD PACKS (Strictly Separate Currency — Zero Converter!) */}
                {goldStoreProducts.length > 0 && (
                  <section
                    data-testid="shop-gold-packs-section"
                    className="space-y-2"
                  >
                    <div className="flex items-center justify-between px-1">
                      <h3 className="text-xs sm:text-sm font-extrabold text-[#F8E7B9] flex items-center gap-1.5">
                        <ShopGoldCoinIcon className="w-4 h-4" />
                        Altın Paketleri (Google Play)
                      </h3>
                      <span className="text-[10px] font-bold text-[#9ABAB0]">
                        Ayrı Para Birimi · Seviye Kilidi Yok
                      </span>
                    </div>
                    <div className="grid grid-cols-2 gap-2.5">
                      {goldStoreProducts.map((pack) => {
                        const isBusy = billingBusyProductId === pack.productId;
                        const canPurchaseNow =
                          isAndroidPlayRuntime &&
                          pack.availableForPurchase &&
                          Boolean(billingStatus?.verificationConfigured) &&
                          !isAdminTest;
                        const fxKey = `gold-pack-${pack.productId}`;
                        const fxActive = isPurchaseFxActive(fxKey);

                        return (
                          <article
                            key={pack.productId}
                            data-testid={`gold-pack-card-${pack.productId}`}
                            className={`relative rounded-2xl border border-[#E5BE67]/40 bg-gradient-to-b from-[#252113]/95 to-[#151711]/95 p-3 flex flex-col justify-between gap-2 shadow-[0_6px_20px_rgba(0,0,0,0.3)] ${
                              fxActive ? 'shop-purchase-success-card' : ''
                            }`}
                          >
                            {renderPurchaseSuccessBadge(fxKey)}
                            {pack.badge && !fxActive && (
                              <span className="absolute top-2 right-2 px-1.5 py-0.5 rounded-md bg-gradient-to-r from-[#EED081] to-[#C89B3C] text-[#1A1308] text-[9px] font-black uppercase tracking-wide">
                                {pack.badge}
                              </span>
                            )}
                            <div className="flex flex-col items-center text-center pt-1">
                              <div className={`w-12 h-12 rounded-xl border border-[#E5BE67]/40 bg-[#1B170C] flex items-center justify-center ${fxActive ? 'shop-purchase-icon-shine' : ''}`}>
                                <ShopGoldCoinIcon className="w-8 h-8" />
                              </div>
                              <h4 className="mt-1.5 text-xs sm:text-sm font-extrabold text-[#FEF3C7]">
                                {pack.name}
                              </h4>
                              <div className="mt-0.5 inline-flex items-center gap-1 font-mono-num text-sm sm:text-base font-black text-[#FDE68A]">
                                <ShopGoldCoinIcon className="w-4 h-4" />
                                <span>+{formatNumber(pack.goldAmount)}</span>
                              </div>
                              <p className="mt-1 text-[10px] leading-snug text-[#C7BFA7]">
                                {pack.description}
                              </p>
                            </div>

                            <button
                              type="button"
                              data-testid={`buy-gold-pack-${pack.productId}`}
                              disabled={isBusy}
                              onClick={() => handleRealMoneyGoldBuy(pack)}
                              className={`w-full py-2 rounded-xl text-xs font-extrabold transition cursor-pointer ${
                                canPurchaseNow
                                  ? 'bg-gradient-to-b from-[#EED081] to-[#C29336] text-[#1A1308] hover:brightness-105 active:scale-95'
                                  : 'bg-[#1D221D] border border-[#4D4530] text-[#D8C9A1] hover:border-[#E5BE67]/60'
                              }`}
                            >
                              {isBusy
                                ? 'Doğrulanıyor...'
                                : pack.formattedPrice ?? pack.defaultPriceLabel ?? 'Google Play'}
                            </button>
                          </article>
                        );
                      })}
                    </div>
                  </section>
                )}

                {/* FREE IN-GAME CRYSTAL EARNING — WEEKLY CRYSTAL QUESTS */}
                <section
                  data-testid="weekly-crystal-quests-section"
                  className="rounded-2xl border border-[#D6AE5A]/30 bg-[#0F232A]/95 p-3 space-y-2"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <h3 className="text-xs sm:text-sm font-extrabold text-[#F8E7B9] flex items-center gap-1.5">
                        <SwampCrystalIcon className="w-4 h-4" />
                        Ücretsiz Kristal Kazan (Haftalık Görevler)
                      </h3>
                      <p className="text-[10px] sm:text-[11px] text-[#9ABAB0]">
                        Boss zaferleri, özel başarımlar ve haftalık görevlerle ödeme yapmadan kristal kazan!
                      </p>
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    {WEEKLY_CRYSTAL_QUESTS.map((q) => {
                      const current =
                        q.metric === 'catches'
                          ? crystalWallet.weeklyQuests.catches
                          : q.metric === 'levelsCompleted'
                          ? crystalWallet.weeklyQuests.levelsCompleted
                          : crystalWallet.weeklyQuests.bossesDefeated;
                      const clamped = Math.min(q.target, current);
                      const claimed = crystalWallet.weeklyQuests.claimedQuestIds.includes(q.id);
                      const ready = !claimed && current >= q.target;

                      return (
                        <div
                          key={q.id}
                          className="rounded-xl bg-[#09181F] border border-[#24434B] px-2.5 py-2 flex items-center justify-between gap-2"
                        >
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-2">
                              <span className="text-xs font-bold text-[#E7F4EF] truncate">
                                {q.title}
                              </span>
                              <span className="font-mono-num text-[10px] font-bold text-[#6EE7B7]">
                                {clamped}/{q.target}
                              </span>
                            </div>
                            <p className="text-[10px] text-[#8BB0A7] truncate">{q.description}</p>
                          </div>
                          <button
                            type="button"
                            data-testid={`claim-weekly-quest-${q.id}`}
                            disabled={!ready}
                            onClick={() => {
                              const res = onClaimWeeklyCrystalQuest(q.id);
                              showToast(res.ok ? 'success' : 'info', res.message);
                            }}
                            className={`px-2.5 py-1.5 rounded-lg text-[11px] font-extrabold inline-flex items-center gap-1 shrink-0 transition cursor-pointer ${
                              claimed
                                ? 'bg-[#102624] text-[#5F8A7F] cursor-not-allowed'
                                : ready
                                ? 'bg-gradient-to-b from-[#34D399] to-[#059669] text-[#04241B] hover:brightness-105'
                                : 'bg-[#12262E] border border-[#2B4B53] text-[#8BB0A7] cursor-not-allowed'
                            }`}
                          >
                            {claimed ? (
                              <>
                                <Check className="w-3.5 h-3.5" /> Alındı
                              </>
                            ) : (
                              <>
                                <SwampCrystalIcon className="w-3.5 h-3.5" /> +{q.crystalReward}
                              </>
                            )}
                          </button>
                        </div>
                      );
                    })}
                  </div>
                </section>
              </div>
            )}

            {/* ============================================================
                TAB 5: ÖZEL ÜRÜNLER (Kalıcı +1 Can + Timed Offers + Preserved Helpers)
               ============================================================ */}
            {activeTab === 'special_offers' && (
              <div data-testid="shop-panel-special-offers" className="space-y-3">
                {/* FEATURED PERMANENT +1 CAN PAKETİ (Real-Money Non-Consumable Upgrade) */}
                <section
                  data-testid="permanent-extra-life-card"
                  className={`relative rounded-2xl border-2 border-[#E5BE67]/65 bg-gradient-to-br from-[#2B141D]/95 via-[#181B24]/95 to-[#0D1E25]/95 p-3.5 shadow-[0_10px_28px_rgba(239,68,68,0.16)] ${
                    isPurchaseFxActive('perm-life') ? 'shop-purchase-success-card' : ''
                  }`}
                >
                  {renderPurchaseSuccessBadge('perm-life')}
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="flex items-start gap-3">
                      <div
                        className={`w-16 h-16 rounded-2xl border border-[#FB7185]/45 bg-[#1B0D14] p-1 shrink-0 flex items-center justify-center ${
                          isPurchaseFxActive('perm-life') ? 'shop-purchase-icon-shine' : ''
                        }`}
                      >
                        <PermanentExtraLifeArt className="w-full h-full" />
                      </div>
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="px-2 py-0.5 rounded-md bg-gradient-to-r from-[#EF4444] to-[#B91C1C] text-[#FFF1F2] text-[10px] font-black uppercase tracking-wider">
                            Kalıcı Yükseltme
                          </span>
                          <span className="text-[10px] font-bold text-[#FDE68A]">
                            Google Play
                          </span>
                        </div>
                        <h3 className="mt-1 text-sm sm:text-base font-extrabold text-[#FFF1F2]">
                          KALICI +1 CAN PAKETİ
                        </h3>
                        <p className="mt-0.5 text-[11px] leading-snug text-[#E2C9CE]">
                          Tüm seviyelerde ve zorluklarda maksimum can kapasiteni kalıcı olarak +1 artırır. Mevcut canı otomatik doldurmaz.
                        </p>

                        {/* Live Current -> Post-Purchase Capacity Preview */}
                        <div className="mt-2 flex flex-wrap items-center gap-2 text-[11px] font-extrabold">
                          <span
                            data-testid="perm-life-current-cap"
                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-[#2B151D] border border-[#FB7185]/40 text-[#FECDD3]"
                          >
                            <Heart className="w-3 h-3 fill-[#EF4444] text-[#FCA5A5]" />
                            Mevcut: {lifeCapDisplay.summaryLabel}
                          </span>
                          {!extraLifeStoreProduct.isMaxed && (
                            <span
                              data-testid="perm-life-next-cap"
                              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-[#0D2E25] border border-[#34D399]/45 text-[#A7F3D0]"
                            >
                              Satın Alınca: {extraLifeStoreProduct.nextCapacityLabel}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="flex sm:flex-col items-stretch gap-1.5 shrink-0 sm:min-w-[144px]">
                      <button
                        type="button"
                        data-testid="buy-permanent-extra-life-btn"
                        disabled={
                          extraLifeStoreProduct.isMaxed ||
                          billingBusyProductId === extraLifeStoreProduct.productId
                        }
                        onClick={handleRealMoneyExtraLifeBuy}
                        className={`flex-1 py-2.5 px-3 rounded-xl text-xs font-extrabold transition cursor-pointer ${
                          extraLifeStoreProduct.isMaxed
                            ? 'bg-[#19282E] border border-[#344C52] text-[#7D9992] cursor-not-allowed'
                            : 'bg-gradient-to-b from-[#F43F5E] to-[#BE123C] text-white shadow-[0_4px_14px_rgba(244,63,94,0.34)] hover:brightness-110 active:scale-95'
                        }`}
                      >
                        {extraLifeStoreProduct.isMaxed
                          ? 'Maksimum Kapasite ✓'
                          : billingBusyProductId === extraLifeStoreProduct.productId
                          ? 'Doğrulanıyor...'
                          : extraLifeStoreProduct.formattedPrice
                          ? `Yükselt · ${extraLifeStoreProduct.formattedPrice}`
                          : 'Google Play ile Al'}
                      </button>
                      <button
                        type="button"
                        onClick={handleRestorePurchases}
                        disabled={billingRestoring}
                        className="py-1.5 px-2.5 rounded-xl border border-[#E5BE67]/35 bg-[#12232B] text-[10px] font-bold text-[#EED081] hover:bg-[#19303B] transition cursor-pointer"
                      >
                        Geri Yükle
                      </button>
                    </div>
                  </div>
                </section>

                {/* UNIFIED HELPER GHOSTS SUBSECTION (Legendary Phoenix + 12 Catalog Helpers + Legacy) */}
                <section
                  data-testid="shop-helpers-subsection"
                  className="rounded-2xl border border-[#D6AE5A]/30 bg-[#0E2128]/95 overflow-hidden"
                >
                  <div className="px-3.5 py-2.5 flex items-center justify-between gap-2">
                    <button
                      type="button"
                      data-testid="toggle-shop-helpers-btn"
                      onClick={() => setHelpersExpanded((v) => !v)}
                      className="flex-1 flex items-center justify-between text-left hover:opacity-90 transition cursor-pointer"
                    >
                      <div>
                        <h3 className="text-xs sm:text-sm font-extrabold text-[#F8E7B9]">
                          Yardımcı Hayaletler ({CATALOG_HELPER_IDS.length + 1})
                        </h3>
                        <p className="text-[10px] sm:text-[11px] text-[#9ABAB0]">
                          Aynı anda yalnızca 1 yardımcı aktif olur · İstediğin zaman Aç/Kapat veya değiştir.
                        </p>
                      </div>
                      {helpersExpanded ? (
                        <ChevronUp className="w-4 h-4 text-[#EED081] shrink-0" />
                      ) : (
                        <ChevronDown className="w-4 h-4 text-[#EED081] shrink-0" />
                      )}
                    </button>
                    {onToggleHelperEnabled && (
                      <button
                        type="button"
                        data-testid="shop-helper-enabled-toggle-btn"
                        onClick={onToggleHelperEnabled}
                        className={`shrink-0 inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[10px] font-black transition cursor-pointer ${
                          helperEnabled
                            ? 'border-[#34D399]/60 bg-[#0A2E23] text-[#6EE7B7]'
                            : 'border-[#64748B]/50 bg-[#18222F] text-[#CBD5E1]'
                        }`}
                      >
                        <Power className="w-3 h-3" />
                        <span>{helperEnabled ? 'Açık' : 'Kapalı'}</span>
                      </button>
                    )}
                  </div>

                  {helpersExpanded && (
                    <div className="px-3 pb-3 space-y-3">
                      {/* Featured Legendary Phoenix Helper Card */}
                      {(() => {
                        const phoenixOwned =
                          Boolean(phoenixStoreProduct?.owned) ||
                          ownedHelpersSet.has(PHOENIX_HELPER_ID);
                        const phoenixEquipped = isShopItemEquipped(goldWallet, PHOENIX_HELPER_ID);
                        const phoenixPrice =
                          phoenixStoreProduct?.displayPrice ??
                          GOOGLE_PLAY_PHOENIX_PACK.configuredDefaultPriceLabel;

                        return (
                          <div
                            data-testid="shop-helper-card-helper_phoenix"
                            className="relative rounded-xl border-2 border-[#F5C95B]/75 bg-gradient-to-r from-[#2D140B] via-[#21100A] to-[#170C0A] p-2.5 shadow-[0_6px_20px_rgba(255,140,32,0.2)]"
                          >
                            <div className="flex items-start gap-2.5">
                              <div className="w-13 h-13 rounded-xl border border-[#F5C95B]/70 bg-[#1B0E09] p-0.5 shrink-0 flex items-center justify-center">
                                <PhoenixGhostArt className="w-12 h-12" />
                              </div>
                              <div className="min-w-0 flex-1">
                                <div className="flex items-center justify-between gap-1.5 flex-wrap">
                                  <h4 className="text-xs sm:text-[13px] font-black text-[#FFF3D1] truncate">
                                    Efsanevi Anka Hayaleti
                                  </h4>
                                  <span className="inline-flex items-center gap-0.5 rounded-full border border-[#FDE68A]/70 bg-gradient-to-r from-[#F59E0B] to-[#B45309] px-1.5 py-0.5 text-[8.5px] font-black text-[#261004]">
                                    <Star className="w-2.5 h-2.5 fill-current" />
                                    EFSANEVİ
                                  </span>
                                </div>
                                <p className="mt-0.5 text-[10px] font-bold text-[#FDE68A] leading-snug">
                                  {GOOGLE_PLAY_PHOENIX_PACK.tagline}
                                </p>
                                <p className="mt-0.5 text-[9.5px] text-[#D8C3A5] leading-snug">
                                  +{PHOENIX_BONUS_GOLD_AMOUNT} Altın · +{PHOENIX_BONUS_DIAMONDS_AMOUNT} Kristal · 5 Sihirli Eşya ×{PHOENIX_BONUS_EACH_ABILITY_COUNT} Hediye
                                </p>
                                <p
                                  data-testid="shop-phoenix-daily-quota"
                                  className={`mt-1 inline-flex items-center gap-1 text-[9.5px] font-bold leading-snug ${
                                    phoenixOwned && phoenixQuotaExhausted
                                      ? 'text-[#FCA5A5]'
                                      : 'text-[#A7F3D0]'
                                  }`}
                                >
                                  <Clock className="w-3 h-3 shrink-0" />
                                  {phoenixOwned
                                    ? phoenixQuotaExhausted
                                      ? 'Günlük Süre Doldu (0/2 sa) · TR 00:00 yenilenir'
                                      : `Günlük Kalan Süre: ${formatPhoenixQuotaCompact(phoenixQuotaRemainingSec)} / 2 sa · TR 00:00 yenilenir`
                                    : 'Günlük 2 saat ön planda kullanım · TR 00:00 yenilenir'}
                                </p>
                              </div>
                            </div>

                            <div className="mt-2 flex items-center gap-1.5">
                              {!phoenixOwned ? (
                                <button
                                  type="button"
                                  data-testid="shop-buy-helper-helper_phoenix"
                                  onClick={() => onOpenPhoenixOffer?.()}
                                  className="flex-1 py-1.5 rounded-lg bg-gradient-to-b from-[#FDE68A] via-[#E5A330] to-[#B86814] text-[#241005] text-[11px] font-black inline-flex items-center justify-center gap-1.5 shadow cursor-pointer hover:brightness-105 active:scale-95 transition"
                                >
                                  <span>{phoenixPrice} • Satın Al</span>
                                  <span className="inline-flex items-center gap-0.5 text-[10px] font-extrabold opacity-90">
                                    (Dev Paket)
                                  </span>
                                </button>
                              ) : (
                                <button
                                  type="button"
                                  data-testid="shop-equip-helper-helper_phoenix"
                                  onClick={() => {
                                    if (phoenixEquipped) {
                                      const res = onToggleEquipItem(PHOENIX_HELPER_ID);
                                      if (res.ok) {
                                        showToast('info', 'Efsanevi Anka Hayaleti çıkarıldı.');
                                      }
                                    } else if (onSelectActiveHelper) {
                                      onSelectActiveHelper(PHOENIX_HELPER_ID);
                                      showToast('success', 'Efsanevi Anka Hayaleti aktif yardımcı seçildi.');
                                    } else {
                                      const res = onToggleEquipItem(PHOENIX_HELPER_ID);
                                      if (res.ok) {
                                        showToast('success', 'Efsanevi Anka Hayaleti kuşanıldı.');
                                      }
                                    }
                                  }}
                                  className={`flex-1 py-1.5 rounded-lg text-[11px] font-extrabold transition cursor-pointer ${
                                    phoenixEquipped
                                      ? 'bg-[#0C362C] border border-[#34D399]/70 text-[#A7F3D0]'
                                      : 'bg-gradient-to-b from-[#F5C95B] to-[#C28524] text-[#241005]'
                                  }`}
                                >
                                  {phoenixEquipped ? 'Aktif Yardımcı ✓' : 'Aktif Yardımcı Yap'}
                                </button>
                              )}
                            </div>
                          </div>
                        );
                      })()}

                      {/* 12 CATALOG HELPER GHOSTS (6 Basic Gold + 6 Advanced Diamond with Permanent Silhouette Unlocks) */}
                      {(() => {
                        const unlockedCatalogSet = new Set(goldWallet.unlockedCatalogHelperIds ?? []);
                        const renderCatalogGroup = (
                          groupTitle: string,
                          groupSubtitle: string,
                          tier: 'basic' | 'advanced'
                        ) => {
                          const list = getSortedCatalogHelpers(tier);
                          return (
                            <div className="space-y-2" data-testid={`catalog-helpers-group-${tier}`}>
                              <div className="flex items-center justify-between gap-2 px-0.5">
                                <span className="text-[11px] font-extrabold text-[#F8E7B9]">
                                  {groupTitle}
                                </span>
                                <span className="text-[9.5px] font-bold text-[#9ABAB0]">
                                  {groupSubtitle}
                                </span>
                              </div>
                              <div className="grid grid-cols-2 gap-2">
                                {list.map((def) => {
                                  const owned = ownedHelpersSet.has(def.id);
                                  const equipped = isShopItemEquipped(goldWallet, def.id);
                                  const helperLevel = owned
                                    ? clampCatalogHelperEvolutionLevel(
                                        goldWallet.helperLevels[def.id] ?? 1
                                      )
                                    : 1;
                                  const stageSpec = getCatalogHelperStage(def.id, helperLevel);
                                  const spriteSrc = getHelperSpritePath(def.id, helperLevel);
                                  const permanentlyUnlocked =
                                    owned ||
                                    unlockedCatalogSet.has(def.id) ||
                                    playerMaxLevel >= def.unlockLevel;
                                  const lockEval = evaluateShopPurchaseLock({
                                    paymentCurrency: def.currency,
                                    requiredLevel: def.unlockLevel,
                                    requiredDifficulty: def.requiredDifficulty,
                                    playerMaxLevel,
                                    unlockedDifficulties,
                                    permanentlyUnlocked,
                                  });
                                  const isSilhouetteLocked = !permanentlyUnlocked;
                                  const isGold = def.currency === 'gold';
                                  const canAfford = isGold
                                    ? goldWallet.balance >= def.price
                                    : crystalWallet.balance >= def.price;
                                  const fxKey = `catalog-helper-${def.id}`;
                                  const fxActive = isPurchaseFxActive(fxKey);

                                  return (
                                    <article
                                      key={def.id}
                                      data-testid={`shop-helper-card-${def.id}`}
                                      className={`relative rounded-xl border p-2 flex flex-col justify-between gap-2 ${
                                        owned
                                          ? 'border-[#34D399]/55 bg-gradient-to-b from-[#0E2B26] to-[#091A1C]'
                                          : isSilhouetteLocked
                                          ? 'border-[#2B434B] bg-[#081319]'
                                          : isGold
                                          ? 'border-[#D6AE5A]/45 bg-[#0D1E25]'
                                          : 'border-[#38BDF8]/45 bg-[#0C1D29]'
                                      } ${fxActive ? 'shop-purchase-success-card' : ''}`}
                                    >
                                      {renderPurchaseSuccessBadge(fxKey)}
                                      <button
                                        type="button"
                                        data-testid={`inspect-helper-btn-${def.id}`}
                                        data-locked={isSilhouetteLocked ? 'true' : 'false'}
                                        disabled={isSilhouetteLocked}
                                        onClick={() => {
                                          if (isSilhouetteLocked) return;
                                          setInspectedHelperId(def.id);
                                        }}
                                        aria-label={
                                          isSilhouetteLocked
                                            ? `${def.name} kilitli — Seviye ${def.unlockLevel} tamamlanınca açılır`
                                            : `${def.name} 5 aşamalı görsel ve saldırı detaylarını aç`
                                        }
                                        className={`group w-full flex flex-col items-center text-center rounded-lg p-0.5 transition focus:outline-none focus-visible:ring-2 focus-visible:ring-[#EED081] ${
                                          isSilhouetteLocked
                                            ? 'cursor-not-allowed opacity-90'
                                            : 'hover:bg-[#FFFFFF]/5 active:scale-[0.99] cursor-pointer'
                                        }`}
                                      >
                                        <div
                                          className={`relative w-16 h-16 rounded-xl border overflow-hidden flex items-center justify-center bg-[#09151B] transition ${
                                            isSilhouetteLocked
                                              ? 'border-[#324A52]'
                                              : isGold
                                              ? 'border-[#E5BE67]/50 group-hover:scale-[1.03]'
                                              : 'border-[#38BDF8]/55 group-hover:scale-[1.03]'
                                          }`}
                                        >
                                          <img
                                            src={spriteSrc}
                                            alt={isSilhouetteLocked ? 'Kilitli Yardımcı Hayalet' : `${def.name} Sv.${helperLevel}`}
                                            loading="lazy"
                                            className={`w-15 h-15 rounded-lg object-contain p-0.5 transition ${
                                              isSilhouetteLocked
                                                ? 'grayscale brightness-[0.26] contrast-150 blur-[1.2px] opacity-80 select-none'
                                                : ''
                                            }`}
                                          />
                                          {isSilhouetteLocked ? (
                                            <span
                                              data-testid={`helper-silhouette-lock-${def.id}`}
                                              className="absolute bottom-1 right-1 flex h-5 w-5 items-center justify-center rounded-full bg-[#09151B]/90 border border-[#E5BE67]/50 text-[#FDE68A]"
                                            >
                                              <Lock className="w-3 h-3" />
                                            </span>
                                          ) : owned ? (
                                            <span
                                              data-testid={`shop-helper-level-badge-${def.id}`}
                                              className="absolute bottom-0.5 right-0.5 rounded bg-[#09181D]/95 border border-[#34D399]/65 px-1 py-[1px] text-[8px] font-black text-[#A7F3D0] leading-none"
                                            >
                                              Sv.{helperLevel}/5
                                            </span>
                                          ) : null}
                                        </div>

                                        <h4 className="mt-1.5 text-[11.5px] font-extrabold text-[#F8E7B9] leading-tight">
                                          {def.name}
                                        </h4>
                                        <p className="mt-0.5 text-[9.5px] font-bold text-[#6EE7B7] leading-tight">
                                          {owned ? stageSpec.tagline : def.tagline}
                                        </p>
                                        {isSilhouetteLocked ? (
                                          <span className="mt-1 inline-flex items-center gap-0.5 text-[9px] font-extrabold text-[#94A3B8]">
                                            <Lock className="w-2.5 h-2.5 shrink-0" />
                                            <span>Sv.{def.unlockLevel} ile açılır</span>
                                          </span>
                                        ) : (
                                          <span className="mt-1 inline-flex items-center gap-0.5 text-[9px] font-extrabold text-[#EED081]/90 group-hover:text-[#FEF08A]">
                                            <Info className="w-2.5 h-2.5 shrink-0" />
                                            <span>5 Aşama · İncele</span>
                                          </span>
                                        )}
                                        {owned && (
                                          <div
                                            data-testid={`shop-helper-stages-${def.id}`}
                                            aria-label={`${def.name} Seviye ${helperLevel}/5`}
                                            className="mt-1 flex items-center justify-center gap-1"
                                          >
                                            {([1, 2, 3, 4, 5] as const).map((lvl) => (
                                              <span
                                                key={lvl}
                                                className={`h-1.5 w-3 rounded-full ${
                                                  lvl <= helperLevel
                                                    ? 'bg-[#34D399]'
                                                    : 'bg-[#1D353C]'
                                                }`}
                                              />
                                            ))}
                                          </div>
                                        )}
                                        {!lockEval.allowed && !owned && (
                                          <p
                                            data-testid={`helper-lock-reason-${def.id}`}
                                            className="mt-1 inline-flex items-center gap-0.5 rounded-md bg-[#2A1D12] border border-[#F59E0B]/40 px-1.5 py-0.5 text-[9px] font-bold text-[#FDE68A]"
                                          >
                                            <Lock className="w-2.5 h-2.5 shrink-0" />
                                            <span>
                                              {isSilhouetteLocked
                                                ? `Seviye ${def.unlockLevel} ile açılır`
                                                : `${DIFFICULTY_PROFILES[def.requiredDifficulty].label} + Sv.${def.unlockLevel}`}
                                            </span>
                                          </p>
                                        )}
                                      </button>

                                      {!owned ? (
                                        <button
                                          type="button"
                                          data-testid={`shop-buy-helper-${def.id}`}
                                          onClick={() => {
                                            if (!lockEval.allowed) {
                                              showToast(
                                                'warn',
                                                lockEval.reason ??
                                                  `Seviye ${def.unlockLevel} ile açılır.`
                                              );
                                              return;
                                            }
                                            if (!onPurchaseCatalogHelper) return;
                                            runDirectPurchase(() => {
                                              const res = onPurchaseCatalogHelper(def.id);
                                              showToast(res.ok ? 'success' : 'warn', res.message);
                                              if (res.ok) {
                                                triggerPurchaseSuccess(fxKey, 'Açıldı!');
                                              }
                                            });
                                          }}
                                          className={`w-full py-1.5 rounded-lg text-[11px] font-extrabold inline-flex items-center justify-center gap-1 transition cursor-pointer ${
                                            !lockEval.allowed
                                              ? 'bg-[#122026] border border-[#2C424B] text-[#7D9793]'
                                              : canAfford
                                              ? isGold
                                                ? 'bg-gradient-to-b from-[#EED081] to-[#C29336] text-[#1A1308] hover:brightness-105 active:scale-95'
                                                : 'bg-gradient-to-b from-[#10B981] to-[#047857] text-[#ECFDF5] hover:brightness-110 active:scale-95'
                                              : 'bg-[#18252B] border border-[#3E4F55] text-[#9EB2AE]'
                                          }`}
                                        >
                                          {!lockEval.allowed ? (
                                            <>
                                              <Lock className="w-3 h-3" />
                                              <span>Kilitli</span>
                                            </>
                                          ) : (
                                            <>
                                              {isGold ? (
                                                <ShopGoldCoinIcon className="w-3.5 h-3.5" />
                                              ) : (
                                                <SwampCrystalIcon className="w-3.5 h-3.5" />
                                              )}
                                              <span className="font-mono-num">
                                                {formatNumber(def.price)}
                                              </span>
                                            </>
                                          )}
                                        </button>
                                      ) : (
                                        <button
                                          type="button"
                                          data-testid={`shop-equip-helper-${def.id}`}
                                          onClick={() => {
                                            if (equipped) {
                                              const res = onToggleEquipItem(def.id);
                                              if (res.ok) {
                                                showToast('info', `${def.name} çıkarıldı.`);
                                              }
                                            } else if (onSelectActiveHelper) {
                                              onSelectActiveHelper(def.id);
                                              showToast('success', `${def.name} aktif yardımcı seçildi!`);
                                            } else {
                                              const res = onToggleEquipItem(def.id);
                                              if (res.ok) {
                                                showToast('success', `${def.name} kuşanıldı.`);
                                              }
                                            }
                                          }}
                                          className={`w-full py-1.5 rounded-lg text-[11px] font-extrabold transition cursor-pointer ${
                                            equipped
                                              ? 'bg-[#0C362C] border border-[#34D399]/70 text-[#A7F3D0]'
                                              : 'bg-[#152B33] border border-[#34D399]/40 text-[#D4E7E0] hover:bg-[#1B3842]'
                                          }`}
                                        >
                                          {equipped ? 'Aktif Yardımcı ✓' : 'Aktif Yap'}
                                        </button>
                                      )}
                                    </article>
                                  );
                                })}
                              </div>
                            </div>
                          );
                        };

                        const legendaryPackHelpers = getLegendaryPremiumPackHelpers();
                        return (
                          <div className="space-y-3">
                            {/* 3. EJDERHA HAYALET TEKLİFİ (Efsanevi Ejderha — Real Money Only) */}
                            {legendaryPackHelpers.length > 0 && (
                              <div
                                className="space-y-2.5"
                                data-testid="catalog-helpers-group-legendary-pack"
                              >
                                <div className="flex items-center justify-between gap-2 px-0.5">
                                  <span className="text-[11px] font-extrabold text-[#FDE68A] inline-flex items-center gap-1">
                                    <Flame className="w-3.5 h-3.5 text-[#FB923C]" />
                                    Efsanevi Ejderha Premium Paketi
                                  </span>
                                  <span className="text-[9.5px] font-bold text-[#FDBA74]">
                                    Gerçek Para · Altın/Kristalle Satılmaz
                                  </span>
                                </div>
                                {legendaryPackHelpers.map((def) => {
                                  const dragonOwned = resolvedDragonCatalog.owned;
                                  const dragonLevel = dragonOwned
                                    ? Math.max(1, Math.min(DRAGON_MAX_EVOLUTION_LEVEL, resolvedDragonCatalog.currentLevel || 1))
                                    : 1;
                                  const currentStage = getDragonEvolutionStage(dragonLevel);
                                  const equipped = isShopItemEquipped(goldWallet, DRAGON_HELPER_ID);
                                  const starter = resolvedDragonCatalog.starterPack;
                                  const nextSingle = resolvedDragonCatalog.nextSingleUpgrade;
                                  const fullBundle = resolvedDragonCatalog.fullEvolutionPack;
                                  const isStarterBusy = billingBusyProductId === starter.productId;
                                  const isSingleBusy =
                                    nextSingle !== null &&
                                    billingBusyProductId === nextSingle.productId;
                                  const isFullBusy =
                                    fullBundle !== null &&
                                    billingBusyProductId === fullBundle.productId;
                                  const stageCadenceLabel = `${currentStage.attackIntervalSec
                                    .toFixed(1)
                                    .replace('.', ',')} sn`;

                                  return (
                                    <article
                                      key={def.id}
                                      data-testid={`shop-helper-card-${def.id}`}
                                      className={`relative rounded-2xl border-2 border-[#F59E0B]/65 bg-gradient-to-br from-[#23140D] via-[#131F23] to-[#1D120C] p-3 space-y-3 shadow-[0_8px_28px_rgba(245,158,11,0.16)] ${
                                        isPurchaseFxActive('dragon-pack')
                                          ? 'shop-purchase-success-card'
                                          : ''
                                      }`}
                                    >
                                      {renderPurchaseSuccessBadge('dragon-pack')}

                                      {/* TOP ROW: Current Stage Artwork + Title + Active Attack Summary (Tap to inspect all 5 stages) */}
                                      <button
                                        type="button"
                                        data-testid="inspect-helper-btn-helper_dragon"
                                        onClick={() => setInspectedHelperId(DRAGON_HELPER_ID)}
                                        aria-label="Efsanevi Ejderha 5 aşamalı görsel ve saldırı detaylarını aç"
                                        className="group w-full text-left flex items-start gap-3 rounded-xl p-1 -m-1 transition hover:bg-[#FFFFFF]/5 cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#FCD34D]"
                                      >
                                        <div className="relative w-20 h-20 rounded-2xl border border-[#F59E0B]/70 bg-gradient-to-b from-[#1B120C] to-[#0B171D] overflow-hidden flex items-center justify-center shrink-0 shadow-[0_0_16px_rgba(251,146,60,0.22)] transition group-hover:scale-[1.03]">
                                          <img
                                            src={currentStage.spritePath}
                                            alt={currentStage.name}
                                            data-testid="shop-dragon-current-sprite"
                                            className="w-[74px] h-[74px] object-contain p-0.5 select-none"
                                          />
                                          <span className="absolute top-1 left-1 rounded bg-[#92400E]/95 border border-[#FCD34D]/65 px-1 py-[1px] text-[7.5px] font-black text-[#FEF3C7] leading-none">
                                            EFSANEVİ
                                          </span>
                                          <span
                                            data-testid="shop-dragon-level-badge"
                                            className="absolute bottom-1 right-1 rounded bg-[#09181D]/95 border border-[#F59E0B]/65 px-1.5 py-[1px] text-[8.5px] font-black text-[#FDE68A] leading-none"
                                          >
                                            {dragonOwned
                                              ? `Sv. ${dragonLevel}/${DRAGON_MAX_EVOLUTION_LEVEL}`
                                              : 'Sv. 1'}
                                          </span>
                                        </div>

                                        <div className="min-w-0 flex-1">
                                          <div className="flex items-center gap-1.5 flex-wrap">
                                            <h4 className="text-sm font-extrabold text-[#FEF3C7] leading-tight">
                                              {dragonOwned ? currentStage.name : DRAGON_STARTER_PACK_CONFIG.name}
                                            </h4>
                                            <span className="rounded bg-[#3B1D0B] border border-[#F59E0B]/55 px-1.5 py-[1px] text-[8.5px] font-extrabold text-[#FCD34D]">
                                              {dragonOwned
                                                ? dragonLevel >= DRAGON_MAX_EVOLUTION_LEVEL
                                                  ? 'Maksimum Aşama'
                                                  : `Aşama ${dragonLevel}/5`
                                                : 'Google Play'}
                                            </span>
                                          </div>
                                          <p className="mt-0.5 text-[11px] font-bold text-[#FDBA74] leading-snug">
                                            {currentStage.attackTitle} · Her {stageCadenceLabel} otomatik saldırı
                                          </p>
                                          <p className="mt-0.5 text-[10px] text-[#CBE0D9] leading-snug">
                                            {currentStage.description}
                                          </p>
                                          <span className="mt-1 inline-flex items-center gap-1 text-[9.5px] font-extrabold text-[#FDE68A] group-hover:underline">
                                            <Info className="w-3 h-3 shrink-0" />
                                            <span>5 Aşama &amp; Saldırı Detaylarını Gör</span>
                                          </span>
                                        </div>
                                      </button>

                                      {/* 5-STAGE EVOLUTION TRACK (Visual progression using all 5 authentic Dragon sprites) */}
                                      <div
                                        data-testid="shop-dragon-evolution-track"
                                        className="grid grid-cols-5 gap-1.5"
                                      >
                                        {([1, 2, 3, 4, 5] as const).map((stageLvl) => {
                                          const stage = DRAGON_EVOLUTION_STAGES[stageLvl];
                                          const reached = dragonOwned && dragonLevel >= stage.level;
                                          const isCurrent = dragonOwned && dragonLevel === stage.level;
                                          return (
                                            <button
                                              key={stage.level}
                                              type="button"
                                              onClick={() => setInspectedHelperId(DRAGON_HELPER_ID)}
                                              data-testid={`shop-dragon-stage-tile-${stage.level}`}
                                              data-stage-reached={reached ? 'true' : 'false'}
                                              className={`rounded-xl border p-1 flex flex-col items-center text-center transition hover:brightness-110 cursor-pointer ${
                                                isCurrent
                                                  ? 'border-[#FCD34D] bg-[#2C1A0B]/95 shadow-[0_0_12px_rgba(251,191,36,0.28)]'
                                                  : reached
                                                  ? 'border-[#34D399]/55 bg-[#0C2420]/90'
                                                  : 'border-[#2B434B]/75 bg-[#0A171D]/85 opacity-80'
                                              }`}
                                            >
                                              <img
                                                src={stage.spritePath}
                                                alt={`Sv. ${stage.level} ${stage.name}`}
                                                loading="lazy"
                                                className="w-10 h-10 object-contain select-none"
                                              />
                                              <span
                                                className={`mt-0.5 text-[8.5px] font-extrabold leading-none ${
                                                  isCurrent
                                                    ? 'text-[#FDE68A]'
                                                    : reached
                                                    ? 'text-[#6EE7B7]'
                                                    : 'text-[#9AB7AF]'
                                                }`}
                                              >
                                                Sv. {stage.level}
                                              </span>
                                            </button>
                                          );
                                        })}
                                      </div>

                                      {/* UNOWNED STATE: INITIAL EFSANEVİ EJDERHA STARTER PACK (249,99 TL / Live Play Price) */}
                                      {!dragonOwned && (
                                        <div
                                          data-testid="shop-dragon-starter-section"
                                          className="rounded-xl border border-[#F59E0B]/45 bg-[#12191D]/90 p-2.5 space-y-2"
                                        >
                                          <div className="flex flex-wrap items-center gap-1.5 text-[10px] font-extrabold">
                                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-[#2B1B0B] border border-[#F59E0B]/45 text-[#FDE68A]">
                                              Ejderha Sv. 1 (Kalıcı)
                                            </span>
                                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-[#0B2D26] border border-[#34D399]/45 text-[#A7F3D0]">
                                              <SwampCrystalIcon className="w-3 h-3" />+
                                              {formatNumber(starter.bonusCrystalAmount)} Kristal
                                            </span>
                                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-[#2C200C] border border-[#F59E0B]/45 text-[#FDE68A]">
                                              <ShopGoldCoinIcon className="w-3 h-3" />+
                                              {formatNumber(starter.bonusGoldAmount)} Altın
                                            </span>
                                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-[#182735] border border-[#60A5FA]/45 text-[#BFDBFE]">
                                              5 Sihirli Eşya ×{starter.bonusEachAbilityQty}
                                            </span>
                                          </div>

                                          <div className="flex flex-col sm:flex-row items-stretch gap-2">
                                            <button
                                              type="button"
                                              data-testid="shop-dragon-buy-starter"
                                              disabled={isStarterBusy}
                                              onClick={handleRealMoneyDragonStarterBuy}
                                              className="flex-1 py-2.5 px-3 rounded-xl bg-gradient-to-b from-[#F59E0B] via-[#EA580C] to-[#C2410C] text-[#FFFBEB] text-xs font-black tracking-wide shadow-[0_4px_16px_rgba(234,88,12,0.4)] hover:brightness-110 active:scale-[0.99] transition cursor-pointer disabled:opacity-60"
                                            >
                                              {isStarterBusy
                                                ? 'Google Play Doğrulanıyor...'
                                                : `SATIN AL · ${starter.displayPrice}`}
                                            </button>
                                            <button
                                              type="button"
                                              data-testid="shop-dragon-restore-btn"
                                              disabled={billingRestoring}
                                              onClick={handleRestorePurchases}
                                              className="px-3 py-2 rounded-xl bg-[#13262E] border border-[#36545D] text-[#C8DFD8] text-[10.5px] font-bold hover:bg-[#19333D] transition cursor-pointer disabled:opacity-60 inline-flex items-center justify-center gap-1"
                                            >
                                              <RefreshCw
                                                className={`w-3.5 h-3.5 ${
                                                  billingRestoring ? 'animate-spin' : ''
                                                }`}
                                              />
                                              Geri Yükle
                                            </button>
                                          </div>

                                          {!isAndroidPlayRuntime && (
                                            <p className="text-[9.5px] text-[#FCD34D]/85 leading-snug">
                                              Gerçek satın alma yalnızca Google Play Android sürümünde sunucu doğrulaması ile tamamlanır. Altın veya kristal ile alınamaz.
                                            </p>
                                          )}
                                        </div>
                                      )}

                                      {/* OWNED STATE: EQUIP BUTTON + SEQUENTIAL SINGLE UPGRADE + DYNAMIC FULL EVOLUTION PACK */}
                                      {dragonOwned && (
                                        <div className="space-y-2.5">
                                          <div className="flex items-center gap-2">
                                            <button
                                              type="button"
                                              data-testid={`shop-equip-helper-${def.id}`}
                                              onClick={() => {
                                                if (equipped) {
                                                  const res = onToggleEquipItem(def.id);
                                                  if (res.ok) {
                                                    showToast('info', `${currentStage.name} çıkarıldı.`);
                                                  }
                                                } else if (onSelectActiveHelper) {
                                                  onSelectActiveHelper(def.id);
                                                  showToast(
                                                    'success',
                                                    `${currentStage.name} aktif yardımcı seçildi!`
                                                  );
                                                } else {
                                                  const res = onToggleEquipItem(def.id);
                                                  if (res.ok) {
                                                    showToast('success', `${currentStage.name} kuşanıldı.`);
                                                  }
                                                }
                                              }}
                                              className={`flex-1 py-2 rounded-xl text-xs font-extrabold transition cursor-pointer ${
                                                equipped
                                                  ? 'bg-[#0C362C] border border-[#34D399]/70 text-[#A7F3D0]'
                                                  : 'bg-[#152B33] border border-[#34D399]/45 text-[#E5F4EF] hover:bg-[#1B3842]'
                                              }`}
                                            >
                                              {equipped ? 'Aktif Yardımcı ✓' : 'Aktif Yap'}
                                            </button>

                                            {resolvedDragonCatalog.isMaxLevel && (
                                              <span
                                                data-testid="shop-dragon-max-level-badge"
                                                className="px-3 py-2 rounded-xl bg-[#2C1B08] border border-[#FCD34D]/65 text-[#FDE68A] text-[11px] font-black inline-flex items-center gap-1"
                                              >
                                                <Crown className="w-3.5 h-3.5 text-[#FBBF24]" />
                                                Maksimum Seviye · Sv. 5
                                              </span>
                                            )}
                                          </div>

                                          {/* NEXT SEQUENTIAL SINGLE UPGRADE (Levels 1->2, 2->3, 3->4, 4->5 ONLY) */}
                                          {nextSingle && (
                                            <div
                                              data-testid="shop-dragon-single-upgrade-card"
                                              className="rounded-xl border border-[#F59E0B]/45 bg-[#121D22]/95 p-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
                                            >
                                              <div className="min-w-0">
                                                <div className="flex items-center gap-1.5 flex-wrap">
                                                  <span className="rounded bg-[#3B230B] border border-[#F59E0B]/50 px-1.5 py-[1px] text-[9px] font-black text-[#FDE68A]">
                                                    Sv. {nextSingle.fromLevel} → Sv. {nextSingle.toLevel}
                                                  </span>
                                                  <span className="text-xs font-extrabold text-[#FFF7ED]">
                                                    {nextSingle.targetStageName}
                                                  </span>
                                                </div>
                                                <p className="mt-0.5 text-[10px] text-[#FDBA74] font-semibold">
                                                  Yeni Güç: {nextSingle.targetAttackTitle}
                                                </p>
                                                <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[9.5px] font-extrabold">
                                                  <span className="text-[#FDE68A]">
                                                    +{formatNumber(nextSingle.bonusGoldAmount)} Altın
                                                  </span>
                                                  <span className="text-[#6EE7B7]">
                                                    +{formatNumber(nextSingle.bonusCrystalAmount)} Kristal
                                                  </span>
                                                  <span className="text-[#94B3AC]">
                                                    · Gerçek Para
                                                  </span>
                                                </div>
                                              </div>
                                              <button
                                                type="button"
                                                data-testid="shop-dragon-buy-single-upgrade"
                                                disabled={isSingleBusy}
                                                onClick={() =>
                                                  handleRealMoneyDragonSingleUpgrade(nextSingle)
                                                }
                                                className="shrink-0 sm:min-w-[144px] py-2 px-3 rounded-xl bg-gradient-to-b from-[#F59E0B] to-[#D97706] text-[#1C1105] text-xs font-black shadow-[0_3px_12px_rgba(245,158,11,0.3)] hover:brightness-110 active:scale-[0.98] transition cursor-pointer disabled:opacity-60"
                                              >
                                                {isSingleBusy
                                                  ? 'Doğrulanıyor...'
                                                  : `Geliştir · ${nextSingle.displayPrice}`}
                                              </button>
                                            </div>
                                          )}

                                          {/* DYNAMIC TAM GELİŞİM PAKETİ (Shown ONLY at Levels 1, 2, 3 — strictly hidden at Levels 4 & 5) */}
                                          {fullBundle && (
                                            <div
                                              data-testid="shop-dragon-full-evo-card"
                                              className="rounded-xl border-2 border-[#FB7185]/60 bg-gradient-to-r from-[#28121B]/95 via-[#1C1726]/95 to-[#28160E]/95 p-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 shadow-[0_6px_20px_rgba(244,63,94,0.16)]"
                                            >
                                              <div className="min-w-0">
                                                <div className="flex items-center gap-1.5 flex-wrap">
                                                  <span className="rounded bg-gradient-to-r from-[#E11D48] to-[#EA580C] px-1.5 py-[1px] text-[8.5px] font-black text-white uppercase tracking-wide">
                                                    %{fullBundle.discountPercent} İndirim
                                                  </span>
                                                  <span className="text-xs font-extrabold text-[#FFF1F2]">
                                                    Tam Gelişim Paketi (Sv. {fullBundle.fromLevel} → 5)
                                                  </span>
                                                </div>
                                                <p className="mt-0.5 text-[10px] text-[#FECDD3] leading-snug">
                                                  Kalan aşamalar (Sv.{' '}
                                                  {fullBundle.remainingStages.join(', ')}) tek seferde açılır ve kalan tüm aşama bonusları tek seferde verilir.
                                                </p>
                                                <div className="mt-1 flex flex-wrap items-center gap-2 text-[10px] font-extrabold">
                                                  <span className="text-[#FDE68A]">
                                                    +{formatNumber(fullBundle.totalBonusGold)} Altın
                                                  </span>
                                                  <span className="text-[#6EE7B7]">
                                                    +{formatNumber(fullBundle.totalBonusDiamonds)} Kristal
                                                  </span>
                                                  <span className="line-through text-[#9CA3AF] font-bold">
                                                    {fullBundle.originalSumLabel}
                                                  </span>
                                                </div>
                                              </div>
                                              <button
                                                type="button"
                                                data-testid="shop-dragon-buy-full-evo"
                                                disabled={isFullBusy}
                                                onClick={() =>
                                                  handleRealMoneyDragonFullEvolution(fullBundle)
                                                }
                                                className="shrink-0 sm:min-w-[156px] py-2.5 px-3 rounded-xl bg-gradient-to-b from-[#FB7185] via-[#E11D48] to-[#BE123C] text-white text-xs font-black shadow-[0_4px_14px_rgba(225,29,72,0.38)] hover:brightness-110 active:scale-[0.98] transition cursor-pointer disabled:opacity-60"
                                              >
                                                {isFullBusy
                                                  ? 'Doğrulanıyor...'
                                                  : `Tam Gelişim · ${fullBundle.displayPrice}`}
                                              </button>
                                            </div>
                                          )}

                                          {!resolvedDragonCatalog.isMaxLevel && !isAndroidPlayRuntime && (
                                            <p className="text-[9.5px] text-[#FCD34D]/80 leading-snug">
                                              Ejderha gelişimleri yalnızca Google Play Android gerçek para doğrulaması ile yapılır; altın veya kristalle yükseltilemez.
                                            </p>
                                          )}
                                        </div>
                                      )}
                                    </article>
                                  );
                                })}
                              </div>
                            )}

                            {/* 4. KLASİK YARDIMCI HAYALETLER (Preserved for Existing Owners & Compatibility) */}
                            <div
                              data-testid="shop-legacy-helpers-group"
                              className="pt-2 border-t border-[#24414B] space-y-1.5"
                            >
                              <span className="text-[10px] font-bold uppercase tracking-wider text-[#88ACA2]">
                                Klasik Yardımcı Hayaletler
                              </span>
                              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {helpers.map((item: ShopCatalogItem) => {
                        const owned = ownedHelpersSet.has(item.id);
                        const equipped = isShopItemEquipped(goldWallet, item.id);
                        const level = owned ? goldWallet.helperLevels[item.id] ?? 1 : 1;
                        const levelSpec = getHelperLevelSpec(item.id, level);
                        const upgradeCost = owned ? getHelperUpgradeCost(item.id, level) : null;
                        const effInterval = getHelperShopEffectiveInterval(
                          item.id,
                          level,
                          selectedDifficulty
                        );
                        const rarityMeta = SHOP_RARITY_META[item.rarity];
                        const supportPct = getHelperDifficultySupportPercent(selectedDifficulty);

                        const fxKey = `helper-${item.id}`;
                        const fxActive = isPurchaseFxActive(fxKey);

                        return (
                          <div
                            key={item.id}
                            data-testid={`shop-helper-card-${item.id}`}
                            className={`relative rounded-xl border border-[#2B4E56] bg-[#0A181F] p-2.5 flex flex-col justify-between gap-2 ${
                              fxActive ? 'shop-purchase-success-card' : ''
                            }`}
                          >
                            {renderPurchaseSuccessBadge(fxKey)}
                            <div className="flex items-start gap-2.5">
                              <div
                                className={`w-12 h-12 rounded-xl border border-[#D6AE5A]/35 bg-[#12262E] p-1 shrink-0 ${
                                  fxActive ? 'shop-purchase-icon-shine' : ''
                                }`}
                              >
                                <ShopItemArt itemId={item.id} className="w-full h-full" />
                              </div>
                              <div className="min-w-0 flex-1">
                                <div className="flex items-center justify-between gap-1">
                                  <h4 className="text-xs font-extrabold text-[#F8E7B9] truncate">
                                    {item.name}
                                  </h4>
                                  <span className="text-[9px] font-bold text-[#9AC2B7]">
                                    {owned ? `Sv.${level}/${HELPER_MAX_LEVEL}` : rarityMeta.label}
                                  </span>
                                </div>
                                <p className="mt-0.5 text-[10px] text-[#B0CEC5] leading-snug">
                                  {levelSpec
                                    ? `${formatHelperTapRange(levelSpec)} (${effInterval} dokunuş · %${supportPct})`
                                    : item.description}
                                </p>
                              </div>
                            </div>

                            <div className="flex items-center gap-1.5">
                              {!owned ? (
                                <button
                                  type="button"
                                  data-testid={`shop-buy-helper-${item.id}`}
                                  onClick={() => {
                                    runDirectPurchase(() => {
                                      const res = onPurchaseItem(item.id);
                                      showToast(
                                        res.ok ? 'success' : 'warn',
                                        res.ok
                                          ? `${item.name} satın alındı!`
                                          : res.error || 'Yetersiz altın.'
                                      );
                                      if (res.ok) {
                                        triggerPurchaseSuccess(fxKey, 'Satın Alındı!');
                                      }
                                    });
                                  }}
                                  className="flex-1 py-1.5 rounded-lg bg-gradient-to-b from-[#EED081] to-[#C29336] text-[#1A1308] text-[11px] font-extrabold inline-flex items-center justify-center gap-1 cursor-pointer"
                                >
                                  <ShopGoldCoinIcon className="w-3.5 h-3.5" />
                                  {formatNumber(item.price)}
                                </button>
                              ) : (
                                <>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      const res = onToggleEquipItem(item.id);
                                      if (res.ok) {
                                        showToast(
                                          'info',
                                          res.equipped
                                            ? `${item.name} kuşanıldı.`
                                            : `${item.name} çıkarıldı.`
                                        );
                                      }
                                    }}
                                    className={`flex-1 py-1.5 rounded-lg text-[11px] font-extrabold transition cursor-pointer ${
                                      equipped
                                        ? 'bg-[#0C362C] border border-[#34D399]/60 text-[#A7F3D0]'
                                        : 'bg-[#152B33] border border-[#2F525C] text-[#D4E7E0]'
                                    }`}
                                  >
                                    {equipped ? 'Kuşanıldı ✓' : 'Kuşan'}
                                  </button>
                                  {upgradeCost !== null && (
                                    <button
                                      type="button"
                                      onClick={() => {
                                        runDirectPurchase(() => {
                                          const res = onUpgradeHelper(item.id);
                                          showToast(
                                            res.ok ? 'success' : 'warn',
                                            res.ok
                                              ? `${item.name} Seviye ${res.newLevel} oldu!`
                                              : res.error || 'Yetersiz altın.'
                                          );
                                          if (res.ok) {
                                            triggerPurchaseSuccess(fxKey, `Sv.${res.newLevel}!`);
                                          }
                                        });
                                      }}
                                      className="px-2.5 py-1.5 rounded-lg bg-[#2A2616] border border-[#E5BE67]/50 text-[#FDE68A] text-[11px] font-extrabold inline-flex items-center gap-1 cursor-pointer"
                                    >
                                      <ArrowUpCircle className="w-3.5 h-3.5" />
                                      {formatNumber(upgradeCost)}
                                    </button>
                                  )}
                                </>
                              )}
                            </div>
                          </div>
                        );
                      })}
                              </div>
                            </div>

                            {/* 5. DİĞER 12 YARDIMCI HAYALET (6 Temel + 5 Gelişmiş) */}
                            <div
                              data-testid="shop-other-helpers-group"
                              className="pt-2 border-t border-[#24414B] space-y-3"
                            >
                              {renderCatalogGroup(
                                'Temel Yardımcı Hayaletler (6)',
                                'Altın · 12 sn Otomatik Dokunuş',
                                'basic'
                              )}
                              {renderCatalogGroup(
                                'Gelişmiş Yardımcı Hayaletler (5)',
                                'Kristal · 5,5–6 sn Özel Yetenekler',
                                'advanced'
                              )}
                            </div>
                          </div>
                        );
                      })()}
                    </div>
                  )}
                </section>
              </div>
            )}
          </div>
        </div>

        {/* CHEST REWARD REVEAL OVERLAY */}
        {chestReveal && (
          <div
            data-testid="shop-chest-reveal-overlay"
            className="absolute inset-0 z-20 rounded-[20px] bg-[#040D11]/92 backdrop-blur-sm flex items-center justify-center p-4"
          >
            <div className="w-full max-w-[360px] rounded-2xl border-2 border-[#EED081]/75 bg-gradient-to-b from-[#132B34] to-[#0A181E] p-4 text-center shadow-[0_18px_48px_rgba(0,0,0,0.7)]">
              <Sparkles className="w-8 h-8 text-[#FDE68A] mx-auto" />
              <h3 className="mt-1.5 text-base font-extrabold text-[#F8E7B9]">
                {chestReveal.chestLabel} Açıldı!
              </h3>
              <p className="mt-1 text-xs text-[#A7CBC0]">{chestReveal.summary}</p>
              <div className="mt-3 space-y-1.5">
                {chestReveal.goldWon > 0 && (
                  <div className="flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#242011] border border-[#E5BE67]/45 text-sm font-extrabold text-[#FDE68A]">
                    <ShopGoldCoinIcon className="w-4 h-4" />+{formatNumber(chestReveal.goldWon)} Altın
                  </div>
                )}
                {chestReveal.crystalsWon > 0 && (
                  <div className="flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#0A2C24] border border-[#34D399]/50 text-sm font-extrabold text-[#6EE7B7]">
                    <SwampCrystalIcon className="w-4 h-4" />+{formatNumber(chestReveal.crystalsWon)} Bataklık Kristali
                  </div>
                )}
                {chestReveal.itemsWon.map((it) => (
                  <div
                    key={it.name}
                    className="px-3 py-1.5 rounded-xl bg-[#112731] border border-[#3A6572] text-xs font-extrabold text-[#E2F3EE]"
                  >
                    +{it.count} {it.name}
                  </div>
                ))}
              </div>
              <button
                type="button"
                data-testid="shop-chest-reveal-close"
                onClick={() => setChestReveal(null)}
                className="mt-4 w-full py-2.5 rounded-xl bg-gradient-to-b from-[#EED081] to-[#C29336] text-[#1A1308] text-xs font-extrabold cursor-pointer"
              >
                Harika!
              </button>
            </div>
          </div>
        )}
        {/* 5-STAGE HELPER EVOLUTION & ATTACK DETAIL MODAL (All 12 Helper Ghosts) */}
        {inspectedHelperId && (() => {
          const inspectedDef = getCatalogHelperDefinition(inspectedHelperId);
          if (!inspectedDef) return null;
          const isInspectedDragon = inspectedHelperId === DRAGON_HELPER_ID;
          const inspectedOwned = isInspectedDragon
            ? resolvedDragonCatalog.owned
            : ownedHelpersSet.has(inspectedHelperId);
          const inspectedEquipped = isShopItemEquipped(goldWallet, inspectedHelperId);
          const inspectedLevel = isInspectedDragon
            ? resolvedDragonCatalog.owned
              ? Math.max(1, Math.min(DRAGON_MAX_EVOLUTION_LEVEL, resolvedDragonCatalog.currentLevel || 1))
              : 1
            : inspectedOwned
            ? clampCatalogHelperEvolutionLevel(goldWallet.helperLevels[inspectedHelperId] ?? 1)
            : 1;
          const unlockedSet = new Set(goldWallet.unlockedCatalogHelperIds ?? []);
          const permUnlocked =
            inspectedOwned ||
            unlockedSet.has(inspectedHelperId) ||
            playerMaxLevel >= inspectedDef.unlockLevel;
          if (!isInspectedDragon && !permUnlocked) return null;
          const inspectedLock = isInspectedDragon
            ? null
            : evaluateShopPurchaseLock({
                paymentCurrency: inspectedDef.currency,
                requiredLevel: inspectedDef.unlockLevel,
                requiredDifficulty: inspectedDef.requiredDifficulty,
                playerMaxLevel,
                unlockedDifficulties,
                permanentlyUnlocked: permUnlocked,
              });

          return (
            <HelperEvolutionDetailModal
              open={true}
              helperId={inspectedHelperId}
              owned={inspectedOwned}
              equipped={inspectedEquipped}
              currentLevel={inspectedLevel}
              goldBalance={goldWallet.balance}
              crystalBalance={crystalWallet.balance}
              purchaseLock={inspectedLock}
              dragonCatalog={resolvedDragonCatalog}
              billingBusyProductId={billingBusyProductId}
              onBuyCatalogHelper={(hId) => {
                if (inspectedLock && !inspectedLock.allowed) {
                  showToast('warn', inspectedLock.reason ?? `Seviye ${inspectedDef.unlockLevel} ile açılır.`);
                  return;
                }
                if (!onPurchaseCatalogHelper) return;
                runDirectPurchase(() => {
                  const res = onPurchaseCatalogHelper(hId);
                  showToast(res.ok ? 'success' : 'warn', res.message);
                  if (res.ok) {
                    triggerPurchaseSuccess(`catalog-helper-${hId}`, 'Açıldı!');
                  }
                });
              }}
              onUpgradeCatalogHelper={(hId) => {
                if (!onUpgradeCatalogHelper) return;
                runDirectPurchase(() => {
                  const res = onUpgradeCatalogHelper(hId);
                  showToast(res.ok ? 'success' : 'warn', res.message);
                  if (res.ok) {
                    triggerPurchaseSuccess(`catalog-helper-${hId}`, 'Geliştirildi!');
                  }
                });
              }}
              onToggleEquipHelper={(hId) => {
                if (inspectedEquipped) {
                  const res = onToggleEquipItem(hId);
                  if (res.ok) showToast('info', `${inspectedDef.name} çıkarıldı.`);
                } else if (onSelectActiveHelper) {
                  onSelectActiveHelper(hId);
                  showToast('success', `${inspectedDef.name} aktif yardımcı seçildi!`);
                } else {
                  const res = onToggleEquipItem(hId);
                  if (res.ok) showToast('success', `${inspectedDef.name} kuşanıldı.`);
                }
              }}
              onBuyDragonStarter={handleRealMoneyDragonStarterBuy}
              onBuyDragonSingleUpgrade={handleRealMoneyDragonSingleUpgrade}
              onBuyDragonFullEvolution={handleRealMoneyDragonFullEvolution}
              onClose={() => setInspectedHelperId(null)}
            />
          );
        })()}
      </div>
    </div>
  );
}
