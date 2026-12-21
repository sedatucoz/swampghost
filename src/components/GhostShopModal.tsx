import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  ChevronLeft,
  Clock,
  Crown,
  Flame,
  Gift,
  Heart,
  Info,
  Lock,
  Power,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Star,
  X,
} from 'lucide-react';
import {
  ABILITY_DEFINITIONS,
  ABILITY_IDS,
  ABILITY_MAX_CHARGES,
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
  type DifficultyId,
} from '../game/difficulty';
import {
  CATALOG_HELPER_IDS,
  type CatalogHelperId,
  clampCatalogHelperEvolutionLevel,
  type DailyDealQuantity,
  DRAGON_HELPER_ID,
  DRAGON_MAX_EVOLUTION_LEVEL,
  evaluateShopPurchaseLock,
  getCatalogHelperDefinition,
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
  getHelperSpritePath,
  type HelperId,
  PHOENIX_HELPER_ID,
} from '../game/helperCompanion';
import { PHOENIX_DAILY_QUOTA_SECONDS } from '../game/phoenixDailyQuota';
import {
  CHEST_DEFINITIONS,
  type ChestDropRateRow,
  type ProgressionState,
  type TreasureChestType,
} from '../game/progressionSystem';
import {
  getShopCatalogByCategory,
  type ShopCatalogItem,
  type ShopItemCategory,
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
import {
  ClassicHelperDetailModal,
  LockedHelperInfoModal,
  PhoenixDetailModal,
} from './ShopSpecialGhostModals';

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

/** Exact 4 premium shop categories — Altın ve Kristal moved to the LAST tab per specification */
export const PREMIUM_SHOP_TABS: readonly {
  readonly id: PremiumShopTabId;
  readonly label: string;
  readonly shortLabel: string;
}[] = [
  { id: 'special_offers', label: 'Özel Hayaletler', shortLabel: 'Hayaletler' },
  { id: 'magic_items', label: 'Eşyalar ve Sandıklar', shortLabel: 'Eşya & Sandık' },
  { id: 'daily_deals', label: 'Fırsatlar', shortLabel: 'Fırsatlar' },
  { id: 'crystals', label: 'Altın ve Kristal', shortLabel: 'Altın & Kristal' },
];

function resolveInitialPremiumTab(
  tab: ShopItemCategory | PremiumShopTabId | undefined
): PremiumShopTabId {
  if (tab === 'chests') return 'magic_items';
  if (
    tab === 'special_offers' ||
    tab === 'magic_items' ||
    tab === 'daily_deals' ||
    tab === 'crystals'
  ) {
    return tab;
  }
  if (tab === 'helper') return 'special_offers';
  return 'special_offers';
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
  initialTab = 'special_offers',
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
  const [specialGhostFilter, setSpecialGhostFilter] = useState<'all' | 'featured' | 'classic'>('all');
  const [inspectedHelperId, setInspectedHelperId] = useState<CatalogHelperId | null>(null);
  const [inspectedLockedHelperId, setInspectedLockedHelperId] = useState<CatalogHelperId | null>(null);
  const [inspectedClassicHelperId, setInspectedClassicHelperId] = useState<string | null>(null);
  const [phoenixDetailOpen, setPhoenixDetailOpen] = useState(false);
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
      setInspectedLockedHelperId(null);
      setInspectedClassicHelperId(null);
      setPhoenixDetailOpen(false);
      purchaseLockRef.current = false;
      return;
    }
    if (!wasOpenRef.current) {
      wasOpenRef.current = true;
      setActiveTab(resolveInitialPremiumTab(initialTab));
    }
  }, [open, initialTab]);

  // Independent Escape key handler that never resets activeTab
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        if (phoenixDetailOpen) {
          setPhoenixDetailOpen(false);
        } else if (inspectedClassicHelperId) {
          setInspectedClassicHelperId(null);
        } else if (inspectedLockedHelperId) {
          setInspectedLockedHelperId(null);
        } else if (inspectedHelperId) {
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
  }, [
    open,
    onClose,
    chestReveal,
    inspectedHelperId,
    inspectedLockedHelperId,
    inspectedClassicHelperId,
    phoenixDetailOpen,
  ]);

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
      className="fixed inset-0 z-50 flex flex-col items-center justify-center overflow-hidden bg-[#06151C] p-2 sm:p-4 pointer-events-auto"
      onClick={(e) => {
        if (e.target === e.currentTarget && !chestReveal) {
          onClose();
        }
      }}
    >
      {/* Full-viewport misty swamp forest background matching FIRSATLAR reference */}
      <img
        src="/assets/swamp_modal_ambient_bg.jpg"
        alt=""
        aria-hidden="true"
        draggable={false}
        className="pointer-events-none absolute inset-0 w-full h-full object-cover object-center opacity-90 scale-105"
      />
      <div className="pointer-events-none absolute inset-0 flex items-center justify-center overflow-hidden">
        <img
          src="/assets/swamp_modal_forest_bg.jpg"
          alt=""
          aria-hidden="true"
          draggable={false}
          className="w-full h-full object-cover object-center sm:w-auto sm:min-w-[min(100vw,640px)] sm:max-w-[820px] opacity-85"
        />
        <div className="absolute inset-0 bg-gradient-to-b from-[#06181F]/62 via-[#07161E]/72 to-[#040E15]/88" />
      </div>

      {/* TOP HEADER ROW ABOVE WOODEN FRAME (Back button, ✨ FIRSATLAR / MAĞAZA title, Gold & Crystal balances) */}
      <div className="relative z-10 w-full max-w-[min(100vw-0.75rem,780px)] max-h-[96dvh] flex flex-col">
        <header className="relative shrink-0 px-1 sm:px-2 pb-2.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5 min-w-0">
              <button
                type="button"
                data-testid="shop-close-btn"
                onClick={onClose}
                aria-label="Mağazayı Kapat"
                className="w-10 h-10 rounded-xl border-2 border-[#B98644] bg-gradient-to-b from-[#55317B] via-[#3A2059] to-[#27143D] hover:brightness-110 active:scale-95 text-[#FDE68A] shadow-[0_4px_12px_rgba(0,0,0,0.55),inset_0_1px_0_rgba(255,236,184,0.35)] flex items-center justify-center transition cursor-pointer shrink-0"
              >
                <ChevronLeft className="w-5 h-5 stroke-[2.8]" />
              </button>
              <div className="min-w-0">
                <div className="flex items-center gap-1.5">
                  <Sparkles className="w-4 h-4 text-[#FDE047] shrink-0 drop-shadow-[0_0_6px_rgba(250,204,21,0.65)]" />
                  <h2 className="font-display text-[17px] sm:text-[21px] font-black tracking-[0.04em] uppercase bg-gradient-to-b from-[#FFF9D2] via-[#FACC15] to-[#DE9121] bg-clip-text text-transparent drop-shadow-[0_2px_3px_rgba(0,0,0,0.9)] whitespace-nowrap leading-none">
                    {singleTabOnly && activeTab === 'daily_deals' ? (
                      <span>FIRSATLAR</span>
                    ) : (
                      <>
                        <span className="sm:hidden">MAĞAZA</span>
                        <span className="hidden sm:inline">HAYALET MAĞAZASI</span>
                      </>
                    )}
                  </h2>
                </div>
                <p className="mt-0.5 text-[10.5px] sm:text-xs font-medium text-[#CBE3DC] truncate drop-shadow-[0_1px_2px_rgba(0,0,0,0.85)]">
                  {singleTabOnly && activeTab === 'daily_deals'
                    ? 'Günlük indirimler, haftalık teklifler ve özel paketler'
                    : pausedFromGameplay
                    ? 'Duraklatıldı · Anında cüzdana işlenir'
                    : 'Eşyalar, sandıklar ve kristaller'}
                </p>
              </div>
            </div>

            {/* LIVE DUAL CURRENCY WOODEN-FRAMED HEADER BADGES */}
            <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
              <div
                data-testid="shop-gold-balance"
                title="Mevcut Altın Bakiyesi"
                className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border-2 border-[#B98541] bg-gradient-to-b from-[#49321C]/95 to-[#2A1B0E]/95 shadow-[0_4px_10px_rgba(0,0,0,0.5),inset_0_1px_0_rgba(255,232,174,0.3)]"
              >
                <ShopGoldCoinIcon className="w-4 h-4 sm:w-[19px] sm:h-[19px] shrink-0" />
                <span className="font-mono-num text-xs sm:text-sm font-black text-[#FFF1B8] tabular-nums">
                  {formatNumber(displayGold)}
                </span>
              </div>

              {singleTabOnly ? (
                <div
                  data-testid="shop-crystal-balance"
                  title="Bataklık Kristali Bakiyesi"
                  className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border-2 border-[#A6783C] bg-gradient-to-b from-[#2E3828]/95 to-[#17211B]/95 shadow-[0_4px_10px_rgba(0,0,0,0.5),inset_0_1px_0_rgba(167,243,208,0.28)]"
                >
                  <SwampCrystalIcon className="w-4 h-4 sm:w-[19px] sm:h-[19px] shrink-0" />
                  <span className="font-mono-num text-xs sm:text-sm font-black text-[#D1FAE5] tabular-nums">
                    {formatNumber(crystalWallet.balance)}
                  </span>
                </div>
              ) : (
                <button
                  type="button"
                  data-testid="shop-crystal-balance"
                  title="Bataklık Kristali Bakiyesi — Kristal Mağazasına git"
                  onClick={() => setActiveTab('crystals')}
                  className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border-2 border-[#A6783C] bg-gradient-to-b from-[#2E3828]/95 to-[#17211B]/95 shadow-[0_4px_10px_rgba(0,0,0,0.5),inset_0_1px_0_rgba(167,243,208,0.28)] hover:border-[#6EE7B7] transition cursor-pointer"
                >
                  <SwampCrystalIcon className="w-4 h-4 sm:w-[19px] sm:h-[19px] shrink-0" />
                  <span className="font-mono-num text-xs sm:text-sm font-black text-[#D1FAE5] tabular-nums">
                    {formatNumber(crystalWallet.balance)}
                  </span>
                </button>
              )}
            </div>
          </div>

          {isAdminTest && (
            <div className="mt-2 px-2.5 py-1 rounded-lg bg-[#3B2610]/90 border border-[#F59E0B]/55 text-[11px] text-[#FDE68A] font-semibold">
              Admin Test Modu aktif — gerçek satın alma ve kalıcı kayıt işlemleri izole edilir.
            </div>
          )}

          {/* 4-CATEGORY COMPACT NAVIGATION BAR (Hidden in Direct Single-Tab Fırsatlar Mode) */}
          {!singleTabOnly && (
            <nav
              aria-label="Mağaza Kategorileri"
              className="mt-2 grid grid-cols-4 gap-1"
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
                    className={`relative px-1 sm:px-1.5 py-1 min-h-[30px] sm:min-h-[34px] rounded-lg text-[9.5px] sm:text-[11px] font-extrabold tracking-tight leading-none text-center flex items-center justify-center transition-all cursor-pointer border-[1.5px] ${
                      isActive
                        ? 'border-[#FDE68A] bg-gradient-to-b from-[#FCD34D] via-[#DC9719] to-[#A4600A] text-[#281302] shadow-[0_2px_8px_rgba(250,204,21,0.32),inset_0_1px_0_rgba(255,252,224,0.75)]'
                        : 'border-[#9B7242]/70 bg-gradient-to-b from-[#34224A]/92 to-[#201432]/95 text-[#E5D7FA] hover:brightness-110'
                    }`}
                  >
                    <span className="hidden sm:inline truncate">{tab.label}</span>
                    <span className="sm:hidden truncate">{tab.shortLabel}</span>
                    {hasFreeGiftDot && (
                      <span
                        aria-label="Ücretsiz günlük hediye hazır"
                        className="absolute top-0.5 right-0.5 w-1.5 h-1.5 rounded-full bg-[#34D399] shadow-[0_0_6px_#34D399]"
                      />
                    )}
                  </button>
                );
              })}
            </nav>
          )}
        </header>

        {/* CARVED WOODEN-VINE MAIN CONTAINER WITH PEEKING SWAMP GHOST & MUSHROOMS */}
        <div className="relative flex-1 min-h-0 flex flex-col mt-3 sm:mt-4">
          {/* Peeking Cute Mint Swamp Ghost + Tiny Glowing Mushrooms sitting on top wooden rim */}
          <svg
            aria-hidden="true"
            viewBox="0 0 112 52"
            className="pointer-events-none absolute -top-[34px] left-3 sm:left-5 z-30 w-[96px] h-[44px]"
            fill="none"
          >
            {/* Tiny purple mushrooms right next to ghost */}
            <rect x="74" y="34" width="4.5" height="9" rx="2" fill="#E9D5FF" stroke="#2E1065" strokeWidth="1.4" />
            <path d="M68 35 C69 27, 83 27, 84 35 Z" fill="#A855F7" stroke="#2E1065" strokeWidth="1.6" />
            <rect x="86" y="37" width="3.5" height="6" rx="1.5" fill="#CCFBF1" stroke="#134E4A" strokeWidth="1.2" />
            <path d="M82 38 C83 32, 92 32, 93 38 Z" fill="#2DD4BF" stroke="#134E4A" strokeWidth="1.4" />
            {/* Cute smiling mint ghost peeking over the wooden rail */}
            <path
              d="M22 44 C20 22, 28 10, 42 10 C56 10, 62 22, 62 44 Z"
              fill="#7CF0C4"
              stroke="#13332F"
              strokeWidth="2.8"
              strokeLinejoin="round"
            />
            <path d="M29 22 C31 16, 36 14, 41 14" stroke="#ECFDF5" strokeWidth="2.4" strokeLinecap="round" opacity="0.7" />
            <ellipse cx="36" cy="27" rx="3" ry="4.4" fill="#13222B" />
            <ellipse cx="49" cy="27" rx="3" ry="4.4" fill="#13222B" />
            <circle cx="37" cy="25.5" r="1.1" fill="#FFFFFF" />
            <circle cx="50" cy="25.5" r="1.1" fill="#FFFFFF" />
            <path d="M39 34 Q42.5 38 46 34" stroke="#13222B" strokeWidth="2.2" strokeLinecap="round" />
            {/* Little hands gripping the frame edge */}
            <ellipse cx="22" cy="43" rx="5.5" ry="4" fill="#7CF0C4" stroke="#13332F" strokeWidth="2.4" />
            <ellipse cx="62" cy="43" rx="5.5" ry="4" fill="#7CF0C4" stroke="#13332F" strokeWidth="2.4" />
          </svg>

          {/* Right-side creeping vine & glowing purple mushroom accent */}
          <svg
            aria-hidden="true"
            viewBox="0 0 84 42"
            className="pointer-events-none absolute -top-[24px] right-3 sm:right-5 z-30 w-[76px] h-[38px]"
            fill="none"
          >
            <path d="M6 34 C24 22, 46 24, 72 30" stroke="#4D8B3A" strokeWidth="3.2" strokeLinecap="round" />
            <ellipse cx="24" cy="24" rx="5" ry="2.6" transform="rotate(-18 24 24)" fill="#70B64B" stroke="#1C3816" strokeWidth="1.2" />
            <rect x="52" y="21" width="5.5" height="11" rx="2.2" fill="#E9D5FF" stroke="#2E1065" strokeWidth="1.5" />
            <path d="M42 23 C45 10, 65 10, 68 23 Z" fill="#C084FC" stroke="#2E1065" strokeWidth="1.8" />
            <circle cx="52" cy="16" r="1.8" fill="#FAF5FF" />
            <circle cx="60" cy="18" r="1.4" fill="#FAF5FF" />
          </svg>

          <div
            data-testid="shop-main-panel"
            className="swamp-shop-curtain-bg relative flex-1 min-h-0 flex flex-col rounded-[24px] border-[4px] border-[#C89444] text-[#F2F6F3] shadow-[0_24px_60px_rgba(0,0,0,0.85),0_0_0_2.5px_#241108,inset_0_0_0_2px_rgba(253,224,71,0.34)] overflow-hidden"
          >
            {/* Decorative Scalloped Purple Curtain Awning with Gold Trim */}
            <div
              aria-hidden="true"
              className="swamp-shop-awning-scallop relative shrink-0 h-4 w-full"
            >
              <div className="absolute inset-x-0 -bottom-2 flex justify-around px-1">
                {Array.from({ length: 12 }).map((_, idx) => (
                  <span
                    key={idx}
                    className={`h-2.5 w-6 rounded-b-full border-b-2 border-[#E5B55C] ${
                      idx % 2 === 0 ? 'bg-[#6B21A8]' : 'bg-[#4C1D95]'
                    }`}
                  />
                ))}
              </div>
            </div>
            {/* Subtle top emerald-violet glow ambient */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -top-16 left-1/2 -translate-x-1/2 w-[380px] h-[140px] rounded-full bg-[#A855F7]/18 blur-3xl"
            />
            {/* Corner gold rivets */}
            <span aria-hidden="true" className="pointer-events-none absolute top-5 left-2 w-2 h-2 rounded-full bg-[#FDE047] border border-[#3B210B] z-20 shadow-[0_0_4px_rgba(250,204,21,0.75)]" />
            <span aria-hidden="true" className="pointer-events-none absolute top-5 right-2 w-2 h-2 rounded-full bg-[#FDE047] border border-[#3B210B] z-20 shadow-[0_0_4px_rgba(250,204,21,0.75)]" />
            <span aria-hidden="true" className="pointer-events-none absolute bottom-2 left-2 w-2 h-2 rounded-full bg-[#FDE047] border border-[#3B210B] z-20" />
            <span aria-hidden="true" className="pointer-events-none absolute bottom-2 right-2 w-2 h-2 rounded-full bg-[#FDE047] border border-[#3B210B] z-20" />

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
                MERGED TAB: EŞYALAR VE SANDIKLAR (Unified 3×3 Reference Grid System)
               ============================================================ */}
            {activeTab === 'magic_items' && (
              <div data-testid="shop-panel-magic-items" className="space-y-4">
                {/* SECTION 1: EŞYALAR (3×3 Grid matching Opportunities visual system) */}
                <section className="space-y-2.5">
                  <div className="flex items-center justify-between gap-2 px-1">
                    <div>
                      <h3 className="font-display text-[13px] sm:text-[15px] font-black text-[#FFF2C2] leading-tight">
                        Sihirli Eşyalar
                      </h3>
                      <p className="text-[10px] font-semibold text-[#9EC7BE]">
                        Oyun içi anlık yetenek stokları
                      </p>
                    </div>
                    <span className="inline-flex items-center gap-1 rounded-xl border border-[#B98644]/65 bg-[#141D2E]/95 px-2.5 py-1 text-[10px] font-extrabold text-[#FDE68A] shrink-0">
                      <span>Tekli · Maks. {ABILITY_MAX_CHARGES}</span>
                    </span>
                  </div>

                  <div
                    data-testid="items-3x3-grid"
                    className="grid grid-cols-3 gap-1.5 sm:gap-2.5"
                  >
                    {ABILITY_IDS.map((abilityId) => {
                      const def = ABILITY_DEFINITIONS[abilityId];
                      const currentStock = goldWallet.abilityCharges[abilityId] ?? 0;
                      const packOptions = getMagicItemPackOptions(abilityId);
                      const chosenPack = packOptions[0];
                      const isFull = currentStock >= ABILITY_MAX_CHARGES;
                      const fitsCapacity =
                        currentStock + chosenPack.packSize <= ABILITY_MAX_CHARGES;
                      const canAfford = goldWallet.balance >= chosenPack.goldPrice;
                      const lockRule =
                        GOLD_SHOP_DUAL_LOCKS[`${abilityId}_${chosenPack.packSize}x`] ??
                        GOLD_SHOP_DUAL_LOCKS[`${abilityId}_1x`];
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
                      const accessibleItemName =
                        abilityId === 'ability_gold_magnet'
                          ? 'Altın Mıknatısı'
                          : def.name;
                      const hasPackDiscount =
                        chosenPack.savingsPercent > 0 &&
                        chosenPack.originalGoldPrice > chosenPack.goldPrice;

                      return (
                        <article
                          key={abilityId}
                          data-testid={`magic-item-card-${abilityId}`}
                          title={`${accessibleItemName} · ${def.description}`}
                          className={`swamp-deal-card-gold relative rounded-2xl p-1.5 sm:p-2.5 flex flex-col items-center justify-between gap-1.5 sm:gap-2 ${
                            fxActive ? 'shop-purchase-success-card' : ''
                          }`}
                        >
                          {renderPurchaseSuccessBadge(fxKey)}

                          {/* Top Meta Strip: Stock & Unit Badge */}
                          <div className="w-full flex items-center justify-between gap-1 min-h-[16px]">
                            <span
                              data-testid={`magic-stock-${abilityId}`}
                              aria-label={`${accessibleItemName} stok: ${currentStock}`}
                              className="font-mono-num text-[9px] sm:text-[10px] font-black px-1.5 py-[1px] rounded-md bg-[#122624]/95 border border-[#34D399]/55 text-[#A7F3D0] tabular-nums"
                            >
                              x{currentStock}
                            </span>
                            {hasPackDiscount ? (
                              <span className="rounded-md border border-[#FDBA74]/80 bg-gradient-to-b from-[#F97316] to-[#B9380C] px-1 py-[1px] font-mono-num text-[8.5px] sm:text-[9.5px] font-black text-[#FFF7ED] tabular-nums">
                                -%{chosenPack.savingsPercent}
                              </span>
                            ) : (
                              <span className="text-[8px] sm:text-[9px] font-black uppercase tracking-tight text-[#FDE68A]/85">
                                {chosenPack.packSize}x
                              </span>
                            )}
                          </div>

                          {/* Framed Square Icon Pedestal */}
                          <div
                            className={`w-12 h-12 sm:w-16 sm:h-16 rounded-xl border-2 border-[#C89A54]/85 bg-gradient-to-b from-[#2A2338] to-[#161220] p-1 sm:p-1.5 flex items-center justify-center shadow-[inset_0_2px_6px_rgba(0,0,0,0.65),0_4px_8px_rgba(0,0,0,0.35)] ${
                              fxActive ? 'shop-purchase-icon-shine' : ''
                            }`}
                          >
                            <ShopItemArt itemId={abilityId} className="w-full h-full" />
                          </div>

                          {/* Concise Item Title */}
                          <h4 className="w-full text-center text-[10px] sm:text-[11.5px] font-extrabold text-[#FFF9E6] leading-tight line-clamp-2 min-h-[24px] sm:min-h-[28px] flex items-center justify-center px-0.5">
                            {accessibleItemName}
                          </h4>

                          {/* Glossy Gold Action Button */}
                          <button
                            type="button"
                            data-testid={`buy-pack-${abilityId}-${chosenPack.packSize}x`}
                            aria-label={`${accessibleItemName} (${chosenPack.packSize}x) satın al - ${formatNumber(chosenPack.goldPrice)} altın`}
                            disabled={disabled}
                            onClick={() => {
                              if (isDualLocked && lockEval?.reason) {
                                showToast('warn', lockEval.reason);
                                return;
                              }
                              handleBuyMagicPack(abilityId, chosenPack.packSize);
                            }}
                            className={`w-full rounded-xl px-1.5 py-1.5 min-h-[32px] sm:min-h-[36px] text-[10.5px] sm:text-xs font-black transition cursor-pointer flex items-center justify-center gap-1 ${
                              disabled || isDualLocked
                                ? 'bg-[#171E24] border border-[#32434C] text-[#7D9492] cursor-not-allowed'
                                : canAfford
                                ? 'swamp-theme-btn-gold'
                                : 'border border-[#C8964C]/70 bg-gradient-to-b from-[#5F4526] to-[#3A2815] text-[#FFE8B3] opacity-90'
                            }`}
                          >
                            {isDualLocked && lockRule ? (
                              <>
                                <Lock className="w-3 h-3 text-[#FBBF24] shrink-0" />
                                <span className="font-mono-num text-[10px]">Sv.{lockRule.requiredLevel}</span>
                              </>
                            ) : isFull ? (
                              <span className="text-[10.5px]">Dolu</span>
                            ) : !fitsCapacity ? (
                              <span className="text-[10px]">Sınır ({ABILITY_MAX_CHARGES})</span>
                            ) : (
                              <>
                                {hasPackDiscount && (
                                  <span className="hidden sm:inline font-mono-num text-[10px] font-bold line-through opacity-75 tabular-nums">
                                    {formatNumber(chosenPack.originalGoldPrice)}
                                  </span>
                                )}
                                <ShopGoldCoinIcon className="w-3.5 h-3.5 shrink-0" />
                                <span className="font-mono-num tabular-nums">
                                  {formatNumber(chosenPack.goldPrice)}
                                </span>
                              </>
                            )}
                          </button>
                        </article>
                      );
                    })}
                  </div>
                </section>

                {/* SECTION 2: SANDIKLAR (3×3 Grid consistent with Items & Opportunities) */}
                <section
                  data-testid="shop-panel-chests"
                  className="space-y-2.5 pt-3 border-t border-[#D6AE5A]/28"
                >
                  <div className="flex items-center justify-between gap-2 px-1">
                    <div>
                      <h3 className="font-display text-[13px] sm:text-[15px] font-black text-[#FFF2C2] leading-tight">
                        Hazine Sandıkları
                      </h3>
                      <p className="text-[10px] font-semibold text-[#9EC7BE]">
                        Altın ve kristal sandıkları · Oranlar için (i) dokun
                      </p>
                    </div>
                    {totalOwnedShopChests > 3 && (
                      <button
                        type="button"
                        data-testid="shop-open-all-chests-btn"
                        disabled={chestActionLocked}
                        onClick={handleOpenAllOwnedChests}
                        className="px-2.5 py-1.5 rounded-xl swamp-theme-btn-gold text-[10.5px] font-black cursor-pointer shrink-0"
                      >
                        Tümünü Aç ({totalOwnedShopChests})
                      </button>
                    )}
                  </div>

                  {/* Full-width Readable Drop Rates Drawer (Opens cleanly when user taps any chest's Info icon) */}
                  {openRatesChest && (() => {
                    const activeRates = getChestRates(openRatesChest);
                    const activeChestName =
                      openRatesChest === 'normal'
                        ? CHEST_DEFINITIONS.normal.name
                        : SHOP_CHEST_OFFERS.find((o) => o.chestType === openRatesChest)?.name ??
                          'Sandık';
                    return (
                      <div
                        data-testid={`shop-chest-rates-${openRatesChest}`}
                        className="rounded-xl border border-[#5EEAD4]/55 bg-[#0A2029]/96 p-2.5 space-y-1.5 shadow-[0_6px_18px_rgba(0,0,0,0.45)]"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[11px] font-extrabold text-[#CCFBF1] flex items-center gap-1.5">
                            <Info className="w-3.5 h-3.5 text-[#5EEAD4]" />
                            {activeChestName} — Açılış Oranları
                          </span>
                          <button
                            type="button"
                            aria-label="Oranları kapat"
                            onClick={() => setOpenRatesChest(null)}
                            className="w-6 h-6 rounded-lg bg-[#12303B] border border-[#5EEAD4]/40 text-[#CCFBF1] flex items-center justify-center cursor-pointer"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-1">
                          {activeRates.map((row) => (
                            <div
                              key={row.label}
                              className="flex items-center justify-between gap-2 rounded-lg bg-[#07161D] border border-[#244956] px-2 py-1 text-[10.5px] text-[#D7ECE5]"
                            >
                              <span className="truncate font-semibold">{row.label}</span>
                              <span className="font-mono-num font-black text-[#6EE7B7] shrink-0">
                                %{row.chancePercent}
                              </span>
                            </div>
                          ))}
                        </div>
                      </div>
                    );
                  })()}

                  {/* 3×3 Chest Cards Grid */}
                  <div
                    data-testid="chests-3x3-grid"
                    className="grid grid-cols-3 gap-1.5 sm:gap-2.5"
                  >
                    {ownedNormalChests > 0 && (() => {
                      const normalDef = CHEST_DEFINITIONS.normal;
                      const normalRatesVisible = openRatesChest === 'normal';
                      return (
                        <article
                          key="normal"
                          data-testid="shop-chest-card-normal"
                          title={normalDef.name}
                          className="swamp-deal-card-gold relative rounded-2xl p-1.5 sm:p-2.5 flex flex-col items-center justify-between gap-1.5 sm:gap-2"
                        >
                          <div className="w-full flex items-center justify-between gap-1 min-h-[18px]">
                            <span
                              data-testid="shop-chest-owned-normal"
                              className="font-mono-num text-[9px] sm:text-[10px] font-black px-1.5 py-[1px] rounded-md bg-[#0B2A24]/95 border border-[#34D399]/55 text-[#A7F3D0] tabular-nums"
                            >
                              x{ownedNormalChests}
                            </span>
                            <button
                              type="button"
                              data-testid="shop-chest-rates-toggle-normal"
                              aria-label={`${normalDef.name} açılış oranları`}
                              onClick={() =>
                                setOpenRatesChest(normalRatesVisible ? null : 'normal')
                              }
                              className={`w-5 h-5 rounded-full border flex items-center justify-center transition cursor-pointer ${
                                normalRatesVisible
                                  ? 'bg-[#2DD4BF] border-[#CCFBF1] text-[#052329]'
                                  : 'bg-[#12202A]/90 border-[#EED081]/55 text-[#FDE68A] hover:brightness-115'
                              }`}
                            >
                              <Info className="w-3 h-3" />
                            </button>
                          </div>

                          <div className="w-12 h-12 sm:w-16 sm:h-16 rounded-xl border-2 border-[#C89A54]/85 bg-gradient-to-b from-[#2A2338] to-[#161220] p-1 flex items-center justify-center shadow-[inset_0_2px_6px_rgba(0,0,0,0.65)]">
                            <ShopChestArt chestType="gold" className="w-full h-full opacity-95" />
                          </div>

                          <h4 className="w-full text-center text-[10px] sm:text-[11.5px] font-extrabold text-[#FFF9E6] leading-tight line-clamp-2 min-h-[24px] sm:min-h-[28px] flex items-center justify-center px-0.5">
                            {normalDef.name}
                          </h4>

                          <div className="w-full space-y-1">
                            <button
                              type="button"
                              data-testid="shop-open-chest-normal"
                              disabled={chestActionLocked}
                              onClick={() => handleOpenSingleChest('normal')}
                              className="w-full py-1.5 px-1.5 min-h-[32px] sm:min-h-[36px] rounded-xl swamp-theme-btn-gold text-[10.5px] sm:text-xs font-black cursor-pointer"
                            >
                              Aç ({ownedNormalChests})
                            </button>
                            {ownedNormalChests > 3 && (
                              <button
                                type="button"
                                data-testid="shop-open-all-chest-normal"
                                disabled={chestActionLocked}
                                onClick={() => handleOpenAllChestsOfType('normal')}
                                className="w-full py-1 px-1.5 rounded-lg swamp-theme-btn-teal text-[9.5px] sm:text-[10.5px] font-black cursor-pointer"
                              >
                                Tümünü Aç
                              </button>
                            )}
                          </div>
                        </article>
                      );
                    })()}

                    {SHOP_CHEST_OFFERS.map((offer) => {
                      const owned = ownedChestCountForType(offer.chestType);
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
                          title={`${offer.name} · ${offer.subtitle}`}
                          className={`relative rounded-2xl p-1.5 sm:p-2.5 flex flex-col items-center justify-between gap-1.5 sm:gap-2 ${
                            isCrystal ? 'swamp-deal-card-crystal' : 'swamp-deal-card-gold'
                          } ${fxActive ? 'shop-purchase-success-card' : ''}`}
                        >
                          {renderPurchaseSuccessBadge(fxKey)}

                          <div className="w-full flex items-center justify-between gap-1 min-h-[18px]">
                            {owned > 0 ? (
                              <span
                                data-testid={`shop-chest-owned-${offer.chestType}`}
                                className="font-mono-num text-[9px] sm:text-[10px] font-black px-1.5 py-[1px] rounded-md bg-[#0B2A24]/95 border border-[#34D399]/55 text-[#A7F3D0] tabular-nums"
                              >
                                x{owned}
                              </span>
                            ) : offer.badge ? (
                              <span className="rounded-md bg-[#0D2E38]/95 border border-[#5EEAD4]/45 px-1 py-[1px] text-[8px] sm:text-[9px] font-black text-[#99F6E4] uppercase">
                                {offer.badge}
                              </span>
                            ) : (
                              <span className="text-[8px] sm:text-[9px] font-black text-[#FDE68A]/80 uppercase">
                                {isCrystal ? 'KRİSTAL' : 'ALTIN'}
                              </span>
                            )}
                            <button
                              type="button"
                              data-testid={`shop-chest-rates-toggle-${offer.chestType}`}
                              aria-label={`${offer.name} açılış oranları`}
                              onClick={() =>
                                setOpenRatesChest(ratesVisible ? null : offer.chestType)
                              }
                              className={`w-5 h-5 rounded-full border flex items-center justify-center transition cursor-pointer ${
                                ratesVisible
                                  ? 'bg-[#2DD4BF] border-[#CCFBF1] text-[#052329]'
                                  : 'bg-[#12202A]/90 border-[#EED081]/55 text-[#FDE68A] hover:brightness-115'
                              }`}
                            >
                              <Info className="w-3 h-3" />
                            </button>
                          </div>

                          <div
                            className={`w-12 h-12 sm:w-16 sm:h-16 rounded-xl border-2 p-1 flex items-center justify-center shadow-[inset_0_2px_6px_rgba(0,0,0,0.65),0_4px_8px_rgba(0,0,0,0.35)] ${
                              isCrystal
                                ? 'border-[#5EEAD4]/65 bg-gradient-to-b from-[#173642] to-[#0E222B]'
                                : 'border-[#C89A54]/85 bg-gradient-to-b from-[#2A2338] to-[#161220]'
                            } ${fxActive ? 'shop-purchase-icon-shine' : ''}`}
                          >
                            <ShopChestArt
                              chestType={
                                offer.chestType === 'normal' ? 'gold' : offer.chestType
                              }
                              className="w-full h-full"
                            />
                          </div>

                          <h4 className="w-full text-center text-[10px] sm:text-[11.5px] font-extrabold text-[#FFF9E6] leading-tight line-clamp-2 min-h-[24px] sm:min-h-[28px] flex items-center justify-center px-0.5">
                            {offer.name}
                          </h4>

                          <div className="w-full space-y-1">
                            <button
                              type="button"
                              data-testid={`shop-buy-chest-${offer.chestType}`}
                              aria-label={`${offer.name} satın al - ${formatNumber(offer.price)} ${isCrystal ? 'kristal' : 'altın'}`}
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
                              className={`w-full py-1.5 px-1.5 min-h-[32px] sm:min-h-[36px] rounded-xl text-[10.5px] sm:text-xs font-black flex items-center justify-center gap-1 transition cursor-pointer ${
                                chestLocked
                                  ? 'bg-[#122026] border border-[#2C424B] text-[#7D9793]'
                                  : canAfford
                                  ? isCrystal
                                    ? 'swamp-theme-btn-teal'
                                    : 'swamp-theme-btn-gold'
                                  : isCrystal
                                  ? 'border border-[#4FC4BD]/65 bg-gradient-to-b from-[#1B4A52] to-[#113038] text-[#CCFBF1] opacity-90'
                                  : 'border border-[#C8964C]/70 bg-gradient-to-b from-[#5F4526] to-[#3A2815] text-[#FFE8B3] opacity-90'
                              }`}
                            >
                              {chestLocked ? (
                                <>
                                  <Lock className="w-3 h-3 shrink-0" />
                                  <span className="font-mono-num text-[10px]">
                                    {chestLockRule ? `Sv.${chestLockRule.requiredLevel}` : 'Kilitli'}
                                  </span>
                                </>
                              ) : (
                                <>
                                  {isCrystal ? (
                                    <SwampCrystalIcon className="w-3.5 h-3.5 shrink-0" />
                                  ) : (
                                    <ShopGoldCoinIcon className="w-3.5 h-3.5 shrink-0" />
                                  )}
                                  <span className="font-mono-num tabular-nums">{formatNumber(offer.price)}</span>
                                </>
                              )}
                            </button>

                            {owned > 0 && (
                              <div className="flex items-center gap-1">
                                <button
                                  type="button"
                                  data-testid={`shop-open-chest-${offer.chestType}`}
                                  disabled={chestActionLocked}
                                  onClick={() => handleOpenSingleChest(offer.chestType)}
                                  className="flex-1 py-1 px-1.5 rounded-lg bg-gradient-to-b from-[#FFE268] to-[#C87A10] border border-[#592D07] text-[#241003] text-[9.5px] sm:text-[10.5px] font-black hover:brightness-105 active:scale-95 transition cursor-pointer"
                                >
                                  Aç ({owned})
                                </button>
                                {owned > 3 && (
                                  <button
                                    type="button"
                                    data-testid={`shop-open-all-chest-${offer.chestType}`}
                                    disabled={chestActionLocked}
                                    onClick={() => handleOpenAllChestsOfType(offer.chestType)}
                                    className="px-1.5 py-1 rounded-lg bg-gradient-to-b from-[#34D399] to-[#059669] text-[#04241B] text-[9.5px] sm:text-[10.5px] font-black hover:brightness-105 active:scale-95 transition cursor-pointer"
                                  >
                                    Tümü
                                  </button>
                                )}
                              </div>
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
                TAB 3: FIRSATLAR (Reference-Matched 3×3 Grid Layout)
               ============================================================ */}
            {activeTab === 'daily_deals' && (() => {
              const timedSpecialOffers = specialOffers.filter((o) => o.endsAtMs !== null);
              const collectorOffers = specialOffers.filter((o) => o.endsAtMs === null);

              return (
                <div data-testid="shop-panel-daily-deals" className="space-y-3">
                  {/* Reference Banner: Günün Bataklık Fırsatları + Glowing Turquoise Countdown */}
                  <div className="relative rounded-2xl border-2 border-[#B98644]/85 bg-gradient-to-b from-[#233249]/96 via-[#19283B]/98 to-[#122030]/98 px-3 py-2.5 flex items-center justify-between gap-2.5 shadow-[0_6px_16px_rgba(0,0,0,0.48),inset_0_1px_0_rgba(255,232,174,0.28)]">
                    <div className="min-w-0">
                      <h3 className="font-display text-[13.5px] sm:text-[15.5px] font-black text-[#FFF2C2] leading-tight">
                        Günün Bataklık Fırsatları
                      </h3>
                      <p className="mt-0.5 text-[10px] sm:text-[11px] font-medium text-[#C5DDD7] leading-snug">
                        Günlük giriş ödüllerinden bağımsızdır • Her gün 00:00 UTC yenilenir.
                      </p>
                    </div>
                    <div
                      data-testid="daily-deals-countdown"
                      className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-gradient-to-b from-[#0E3F43] to-[#09292E] border-2 border-[#4EE8D8] font-mono-num text-[11px] sm:text-[12.5px] font-black text-[#D4FFF9] shadow-[0_0_12px_rgba(45,212,191,0.32)] shrink-0 tabular-nums"
                    >
                      <Clock className="w-3.5 h-3.5 text-[#5EEAD4]" />
                      <span>{formatCountdown(Math.max(0, dailyDeals.nextResetMs - trustedNowMs))}</span>
                    </div>
                  </div>

                  {/* Reference Sub-header Row */}
                  <div className="flex items-center justify-between gap-2 px-1">
                    <span className="text-[11.5px] sm:text-[13px] font-black text-[#FDE68A] tracking-tight">
                      Karışık Altın &amp; Kristal Fırsatları
                    </span>
                    <span className="text-[10.5px] sm:text-[11.5px] font-extrabold text-[#5EEAD4]">
                      Tekli Günlük İndirim
                    </span>
                  </div>

                  {/* UNIFIED 3×3 OPPORTUNITIES GRID (9 Symmetrical Cards: 3 Mixed + 3 Daily Slots + 3 Weekly Offers) */}
                  <section
                    data-testid="opportunities-3x3-grid"
                    className="grid grid-cols-3 gap-1.5 sm:gap-2.5"
                  >
                    {/* ROW 1: 3 MIXED DAILY DEALS (Crystal + Gold Reference Cards) */}
                    {onPurchaseDailyMixedDeal &&
                      dailyDeals.mixedOffers.map((offer) => {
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
                            data-deal-currency={offer.currency}
                            title={`${offer.title} · ${offer.description}`}
                            className={`relative rounded-2xl p-1.5 sm:p-2.5 flex flex-col items-center justify-between gap-1.5 sm:gap-2 ${
                              isGold ? 'swamp-deal-card-gold' : 'swamp-deal-card-crystal'
                            } ${fxActive ? 'shop-purchase-success-card' : ''}`}
                          >
                            {renderPurchaseSuccessBadge(fxKey)}

                            {/* Top Label + Orange Discount Pill */}
                            <div className="w-full flex items-center justify-between gap-0.5 min-h-[16px]">
                              <span
                                className={`inline-flex items-center gap-0.5 text-[6.5px] sm:text-[9px] font-black uppercase tracking-[-0.02em] sm:tracking-tight whitespace-nowrap ${
                                  isGold ? 'text-[#FDE68A]' : 'text-[#7AF2E8]'
                                }`}
                              >
                                {isGold ? (
                                  <ShopGoldCoinIcon className="w-2.5 h-2.5 sm:w-3 sm:h-3 shrink-0" />
                                ) : (
                                  <SwampCrystalIcon className="w-2.5 h-2.5 sm:w-3 sm:h-3 shrink-0" />
                                )}
                                <span>
                                  {isGold ? 'ALTIN FIRSATI' : 'KRİSTAL FIRSATI'}
                                </span>
                              </span>
                              <span className="rounded-md border border-[#FDBA74]/85 bg-gradient-to-b from-[#F97316] to-[#B9380C] px-1 py-[1px] font-mono-num text-[8px] sm:text-[9.5px] font-black text-[#FFF7ED] shadow-[0_2px_5px_rgba(0,0,0,0.45)] shrink-0 tabular-nums">
                                -%{pricing.effectiveCombinedDiscountPercent}
                              </span>
                            </div>

                            {/* Framed Square Art */}
                            <div
                              className={`w-12 h-12 sm:w-16 sm:h-16 rounded-xl border-2 p-1 sm:p-1.5 flex items-center justify-center shadow-[inset_0_2px_6px_rgba(0,0,0,0.65),0_4px_8px_rgba(0,0,0,0.35)] ${
                                isGold
                                  ? 'border-[#C89A54]/85 bg-gradient-to-b from-[#2A2338] to-[#171321]'
                                  : 'border-[#5EEAD4]/65 bg-gradient-to-b from-[#173642] to-[#0E222B]'
                              }`}
                            >
                              {offer.rewardKind === 'rare_item_chest' ? (
                                <ShopChestArt chestType="rare_item" className="w-full h-full" />
                              ) : offer.abilityId ? (
                                <ShopItemArt itemId={offer.abilityId} className="w-full h-full" />
                              ) : null}
                            </div>

                            {/* Title */}
                            <h4 className="w-full text-center text-[10px] sm:text-[11.5px] font-extrabold text-[#FFF9E6] leading-tight line-clamp-2 min-h-[24px] sm:min-h-[28px] flex items-center justify-center px-0.5">
                              {offer.title}
                            </h4>

                            {/* Glossy Reference CTA Button with Strikethrough Original Price */}
                            <button
                              type="button"
                              data-testid={`buy-daily-mixed-${offer.id}`}
                              aria-label={`${offer.title} - ${formatNumber(pricing.finalTotalPrice)} ${isGold ? 'altın' : 'kristal'}`}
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
                              className={`w-full min-h-[32px] sm:min-h-[36px] py-1.5 px-1 rounded-xl text-[10.5px] sm:text-xs font-black flex items-center justify-center gap-0.5 sm:gap-1 transition cursor-pointer ${
                                soldOut
                                  ? 'bg-[#172026] border border-[#31444E] text-[#7D9492] cursor-not-allowed'
                                  : isGold
                                  ? canAfford
                                    ? 'swamp-theme-btn-gold'
                                    : 'border border-[#C8964C]/70 bg-gradient-to-b from-[#5F4526] to-[#3A2815] text-[#FFE8B3] opacity-90'
                                  : canAfford
                                  ? 'swamp-theme-btn-teal'
                                  : 'border border-[#4FC4BD]/65 bg-gradient-to-b from-[#1B4A52] to-[#113038] text-[#CCFBF1] opacity-90'
                              }`}
                            >
                              {soldOut ? (
                                <span>Alındı ✓</span>
                              ) : (
                                <>
                                  {pricing.originalTotalPrice > pricing.finalTotalPrice && (
                                    <span className="font-mono-num text-[9px] sm:text-[10.5px] font-bold line-through opacity-75 tabular-nums">
                                      {formatNumber(pricing.originalTotalPrice)}
                                    </span>
                                  )}
                                  {isGold ? (
                                    <ShopGoldCoinIcon className="w-3 h-3 sm:w-3.5 sm:h-3.5 shrink-0" />
                                  ) : (
                                    <SwampCrystalIcon className="w-3 h-3 sm:w-3.5 sm:h-3.5 shrink-0" />
                                  )}
                                  <span className="font-mono-num text-[11px] sm:text-[13px] font-black tabular-nums">
                                    {formatNumber(pricing.finalTotalPrice)}
                                  </span>
                                </>
                              )}
                            </button>
                          </article>
                        );
                      })}

                    {/* ROW 2: 3 DAILY SLOTS (Ücretsiz Hediye + Günün İndirimi + Kristal Fırsatı) */}
                    {/* SLOT 1: ÜCRETSİZ HEDİYE */}
                    <article
                      data-testid="daily-deal-free-gift"
                      title={dailyDeals.freeGift.title}
                      className={`swamp-deal-card-crystal relative rounded-2xl p-1.5 sm:p-2.5 flex flex-col items-center justify-between gap-1.5 sm:gap-2 !border-[#34D399]/80 ${
                        isPurchaseFxActive('daily-free') ? 'shop-purchase-success-card' : ''
                      }`}
                    >
                      {renderPurchaseSuccessBadge('daily-free')}
                      <div className="w-full flex items-center justify-between gap-1 min-h-[16px]">
                        <span className="text-[7.5px] sm:text-[9px] font-black uppercase text-[#6EE7B7] truncate">
                          GÜNLÜK HEDİYE
                        </span>
                        <span className="rounded-md bg-[#0A382C] border border-[#34D399]/60 px-1 py-[1px] text-[8px] font-black text-[#A7F3D0]">
                          0
                        </span>
                      </div>
                      <div className="w-12 h-12 sm:w-16 sm:h-16 rounded-xl bg-gradient-to-b from-[#103830] to-[#08211C] border-2 border-[#34D399]/65 flex items-center justify-center shadow-[inset_0_2px_6px_rgba(0,0,0,0.55)]">
                        <Gift className="w-7 h-7 sm:w-9 sm:h-9 text-[#6EE7B7]" />
                      </div>
                      <h4 className="w-full text-center text-[10px] sm:text-[11.5px] font-extrabold text-[#ECFDF5] leading-tight line-clamp-2 min-h-[24px] sm:min-h-[28px] flex items-center justify-center px-0.5">
                        {dailyDeals.freeGift.title}
                      </h4>
                      <button
                        type="button"
                        data-testid="claim-daily-free-gift-btn"
                        aria-label={`${dailyDeals.freeGift.title} - Ücretsiz al`}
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
                        className={`w-full min-h-[32px] sm:min-h-[36px] py-1.5 px-1.5 rounded-xl text-[10.5px] sm:text-xs font-black transition cursor-pointer ${
                          dailyDeals.freeGift.claimed
                            ? 'bg-[#102624] border border-[#274B44] text-[#6B968B] cursor-not-allowed'
                            : 'swamp-theme-btn-teal'
                        }`}
                      >
                        {dailyDeals.freeGift.claimed ? 'Alındı ✓' : 'Ücretsiz'}
                      </button>
                    </article>

                    {/* SLOT 2: GÜNÜN İNDİRİMİ */}
                    <article
                      data-testid="daily-deal-discount"
                      title={dailyDeals.discount.title}
                      className={`swamp-deal-card-gold relative rounded-2xl p-1.5 sm:p-2.5 flex flex-col items-center justify-between gap-1.5 sm:gap-2 ${
                        isPurchaseFxActive('daily-discount') ? 'shop-purchase-success-card' : ''
                      }`}
                    >
                      {renderPurchaseSuccessBadge('daily-discount')}
                      <div className="w-full flex items-center justify-between gap-0.5 min-h-[16px]">
                        <span className="inline-flex items-center gap-0.5 text-[6.5px] sm:text-[9px] font-black uppercase tracking-[-0.02em] sm:tracking-tight text-[#FDE68A] whitespace-nowrap">
                          <ShopGoldCoinIcon className="w-2.5 h-2.5 sm:w-3 sm:h-3 shrink-0" />
                          <span>ALTIN FIRSATI</span>
                        </span>
                        <span className="rounded-md border border-[#FDBA74]/85 bg-gradient-to-b from-[#F97316] to-[#B9380C] px-1 py-[1px] font-mono-num text-[8px] sm:text-[9.5px] font-black text-[#FFF7ED] shrink-0">
                          -%{dailyDeals.discount.discountPercent}
                        </span>
                      </div>
                      <div
                        className={`w-12 h-12 sm:w-16 sm:h-16 rounded-xl bg-gradient-to-b from-[#2A2338] to-[#171321] border-2 border-[#C89A54]/85 p-1 sm:p-1.5 flex items-center justify-center shadow-[inset_0_2px_6px_rgba(0,0,0,0.65)] ${
                          isPurchaseFxActive('daily-discount') ? 'shop-purchase-icon-shine' : ''
                        }`}
                      >
                        <ShopItemArt
                          itemId={dailyDeals.discount.abilityId}
                          className="w-full h-full"
                        />
                      </div>
                      <h4 className="w-full text-center text-[10px] sm:text-[11.5px] font-extrabold text-[#FFF9E6] leading-tight line-clamp-2 min-h-[24px] sm:min-h-[28px] flex items-center justify-center px-0.5">
                        {dailyDeals.discount.title}
                      </h4>
                      <button
                        type="button"
                        data-testid="buy-daily-discount-btn"
                        aria-label={`${dailyDeals.discount.title} - ${formatNumber(dailyDeals.discount.discountedGoldPrice)} altın`}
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
                        className={`w-full min-h-[32px] sm:min-h-[36px] py-1.5 px-1 rounded-xl text-[10.5px] sm:text-xs font-black flex items-center justify-center gap-0.5 sm:gap-1 transition cursor-pointer ${
                          dailyDeals.discount.claimed
                            ? 'bg-[#1D1E19] border border-[#3E3C2F] text-[#7A7763] cursor-not-allowed'
                            : 'swamp-theme-btn-gold'
                        }`}
                      >
                        {dailyDeals.discount.claimed ? (
                          'Alındı ✓'
                        ) : (
                          <>
                            <span className="font-mono-num text-[9px] sm:text-[10px] font-bold line-through opacity-75 tabular-nums">
                              {formatNumber(dailyDeals.discount.originalGoldPrice)}
                            </span>
                            <ShopGoldCoinIcon className="w-3 h-3 sm:w-3.5 sm:h-3.5 shrink-0" />
                            <span className="font-mono-num tabular-nums">
                              {formatNumber(dailyDeals.discount.discountedGoldPrice)}
                            </span>
                          </>
                        )}
                      </button>
                    </article>

                    {/* SLOT 3: GÜNÜN KRİSTAL FIRSATI */}
                    <article
                      data-testid="daily-deal-crystal"
                      title={dailyDeals.crystalDeal.title}
                      className={`swamp-deal-card-crystal relative rounded-2xl p-1.5 sm:p-2.5 flex flex-col items-center justify-between gap-1.5 sm:gap-2 ${
                        isPurchaseFxActive('daily-crystal') ? 'shop-purchase-success-card' : ''
                      }`}
                    >
                      {renderPurchaseSuccessBadge('daily-crystal')}
                      <div className="w-full flex items-center justify-between gap-1 min-h-[16px]">
                        <span className="inline-flex items-center gap-0.5 text-[7.5px] sm:text-[9px] font-black uppercase text-[#7AF2E8] truncate">
                          <SwampCrystalIcon className="w-2.5 h-2.5 sm:w-3 sm:h-3 shrink-0" />
                          <span className="truncate">KRİSTAL FIRSATI</span>
                        </span>
                      </div>
                      <div className="w-12 h-12 sm:w-16 sm:h-16 rounded-xl bg-gradient-to-b from-[#173642] to-[#0E222B] border-2 border-[#5EEAD4]/65 p-1 sm:p-1.5 flex items-center justify-center shadow-[inset_0_2px_6px_rgba(0,0,0,0.65)]">
                        <ShopChestArt chestType="special" className="w-full h-full" />
                      </div>
                      <h4 className="w-full text-center text-[10px] sm:text-[11.5px] font-extrabold text-[#FFF9E6] leading-tight line-clamp-2 min-h-[24px] sm:min-h-[28px] flex items-center justify-center px-0.5">
                        {dailyDeals.crystalDeal.title}
                      </h4>
                      <button
                        type="button"
                        data-testid="buy-daily-crystal-deal-btn"
                        aria-label={`${dailyDeals.crystalDeal.title} - ${formatNumber(dailyDeals.crystalDeal.crystalPrice)} kristal`}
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
                        className={`w-full min-h-[32px] sm:min-h-[36px] py-1.5 px-1 rounded-xl text-[10.5px] sm:text-xs font-black flex items-center justify-center gap-1 transition cursor-pointer ${
                          dailyDeals.crystalDeal.claimed
                            ? 'bg-[#12202C] border border-[#2C4252] text-[#6E899E] cursor-not-allowed'
                            : 'swamp-theme-btn-teal'
                        }`}
                      >
                        {dailyDeals.crystalDeal.claimed ? (
                          'Alındı ✓'
                        ) : (
                          <>
                            <SwampCrystalIcon className="w-3 h-3 sm:w-3.5 sm:h-3.5 shrink-0" />
                            <span className="font-mono-num tabular-nums">
                              {formatNumber(dailyDeals.crystalDeal.crystalPrice)}
                            </span>
                          </>
                        )}
                      </button>
                    </article>

                    {/* ROW 3: 3 TIMED WEEKLY SPECIAL OFFERS (Completes Exact 3×3 Grid) */}
                    {timedSpecialOffers.map((offer) => {
                      const activeCheck = isSpecialOfferActiveAt(offer, trustedNowMs);
                      const active = activeCheck.active;
                      const remainingMs =
                        offer.endsAtMs !== null ? Math.max(0, offer.endsAtMs - trustedNowMs) : null;
                      const ownedOneTime =
                        Boolean(offer.oneTimeOnly) &&
                        crystalWallet.ownedSpecialProductIds.includes(offer.id);
                      const fxKey = `special-${offer.id}`;
                      const fxActive = isPurchaseFxActive(fxKey);

                      return (
                        <article
                          key={offer.id}
                          data-testid={`special-offer-card-${offer.id}`}
                          title={`${offer.name} · ${offer.description}`}
                          className={`swamp-deal-card-crystal relative rounded-2xl p-1.5 sm:p-2.5 flex flex-col items-center justify-between gap-1.5 sm:gap-2 ${
                            fxActive ? 'shop-purchase-success-card' : ''
                          }`}
                        >
                          {renderPurchaseSuccessBadge(fxKey)}
                          <div className="w-full flex items-center justify-between gap-1 min-h-[16px]">
                            <span className="text-[7.5px] sm:text-[9px] font-black uppercase text-[#7AF2E8] truncate">
                              HAFTALIK
                            </span>
                            {remainingMs !== null && active && (
                              <span className="font-mono-num text-[8px] sm:text-[8.5px] font-bold px-1 py-[1px] rounded bg-[#082229]/95 border border-[#5EEAD4]/45 text-[#5EEAD4] tabular-nums shrink-0">
                                {formatCountdown(remainingMs)}
                              </span>
                            )}
                          </div>
                          <div className="w-12 h-12 sm:w-16 sm:h-16 rounded-xl bg-gradient-to-b from-[#173642] to-[#0E222B] border-2 border-[#E5BE67]/55 p-1 sm:p-1.5 flex items-center justify-center shadow-[inset_0_2px_6px_rgba(0,0,0,0.65)]">
                            {offer.category === 'special_chest' ? (
                              <ShopChestArt chestType="special" className="w-full h-full" />
                            ) : offer.category === 'rare_pack' ? (
                              <ShopChestArt chestType="rare_item" className="w-full h-full" />
                            ) : offer.category === 'weekly_offer' ? (
                              <ShopChestArt chestType="weekly_special" className="w-full h-full" />
                            ) : (
                              <Crown className="w-7 h-7 text-[#FDE047]" />
                            )}
                          </div>
                          <h4 className="w-full text-center text-[10px] sm:text-[11.5px] font-extrabold text-[#FFF9E6] leading-tight line-clamp-2 min-h-[24px] sm:min-h-[28px] flex items-center justify-center px-0.5">
                            {offer.name}
                          </h4>
                          <button
                            type="button"
                            data-testid={`buy-special-offer-${offer.id}`}
                            aria-label={`${offer.name} - ${formatNumber(offer.crystalPrice)} kristal`}
                            disabled={!active || ownedOneTime}
                            onClick={() => handleSpecialOfferBuy(offer)}
                            className={`w-full min-h-[32px] sm:min-h-[36px] py-1.5 px-1.5 rounded-xl text-[10.5px] sm:text-xs font-black flex items-center justify-center gap-1 transition cursor-pointer ${
                              ownedOneTime
                                ? 'bg-[#102624] border border-[#274B44] text-[#6B968B] cursor-not-allowed'
                                : !active
                                ? 'bg-[#1D1B1F] border border-[#3B333D] text-[#7D7580] cursor-not-allowed'
                                : 'swamp-theme-btn-teal'
                            }`}
                          >
                            {ownedOneTime ? (
                              'Alındı ✓'
                            ) : !active ? (
                              'Bitti'
                            ) : (
                              <>
                                <SwampCrystalIcon className="w-3 h-3 sm:w-3.5 sm:h-3.5 shrink-0" />
                                <span className="font-mono-num tabular-nums">
                                  {formatNumber(offer.crystalPrice)}
                                </span>
                              </>
                            )}
                          </button>
                        </article>
                      );
                    })}
                  </section>

                  {/* COLLECTOR SEAL FOOTER BANNER (Preserves permanent collector item without breaking 3×3 symmetry) */}
                  {collectorOffers.length > 0 && (
                    <section data-testid="daily-deals-special-offers-section" className="space-y-2">
                      {collectorOffers.map((offer) => {
                        const ownedOneTime =
                          Boolean(offer.oneTimeOnly) &&
                          crystalWallet.ownedSpecialProductIds.includes(offer.id);
                        const fxKey = `special-${offer.id}`;
                        const fxActive = isPurchaseFxActive(fxKey);

                        return (
                          <article
                            key={offer.id}
                            data-testid={`special-offer-card-${offer.id}`}
                            className={`swamp-deal-card-gold relative rounded-2xl px-3 py-2.5 flex items-center justify-between gap-2.5 ${
                              fxActive ? 'shop-purchase-success-card' : ''
                            }`}
                          >
                            {renderPurchaseSuccessBadge(fxKey)}
                            <div className="flex items-center gap-2.5 min-w-0">
                              <div className="w-11 h-11 rounded-xl border-2 border-[#E5BE67]/75 bg-gradient-to-b from-[#2A2338] to-[#161220] flex items-center justify-center shrink-0">
                                <Crown className="w-6 h-6 text-[#FDE047]" />
                              </div>
                              <div className="min-w-0">
                                <span className="inline-block rounded bg-[#3B260A] border border-[#E5BE67]/50 px-1.5 py-[1px] text-[8px] font-black text-[#FDE68A] uppercase tracking-wide">
                                  Koleksiyon
                                </span>
                                <h4 className="mt-0.5 text-xs sm:text-[13px] font-extrabold text-[#FFF9E6] leading-tight">
                                  {offer.name}
                                </h4>
                                <p className="mt-0.5 text-[10px] sm:text-[11px] text-[#DECBA5] line-clamp-1">
                                  {offer.description}
                                </p>
                              </div>
                            </div>
                            <button
                              type="button"
                              data-testid={`buy-special-offer-${offer.id}`}
                              aria-label={`${offer.name} - ${formatNumber(offer.crystalPrice)} kristal`}
                              disabled={ownedOneTime}
                              onClick={() => handleSpecialOfferBuy(offer)}
                              className={`shrink-0 min-w-[84px] min-h-[34px] py-1.5 px-2.5 rounded-xl text-xs font-black flex items-center justify-center gap-1 transition cursor-pointer ${
                                ownedOneTime
                                  ? 'bg-[#102624] border border-[#274B44] text-[#6B968B] cursor-not-allowed'
                                  : 'swamp-theme-btn-teal'
                              }`}
                            >
                              {ownedOneTime ? (
                                'Alındı ✓'
                              ) : (
                                <>
                                  <SwampCrystalIcon className="w-3.5 h-3.5 shrink-0" />
                                  <span className="font-mono-num tabular-nums">
                                    {formatNumber(offer.crystalPrice)}
                                  </span>
                                </>
                              )}
                            </button>
                          </article>
                        );
                      })}
                    </section>
                  )}
                </div>
              );
            })()}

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
                TAB 1: ÖZEL HAYALETLER (Clean 4×4 Grid Layout + Compact +1 Can Strip)
               ============================================================ */}
            {activeTab === 'special_offers' && (() => {
              const phoenixOwned =
                Boolean(phoenixStoreProduct?.owned) ||
                ownedHelpersSet.has(PHOENIX_HELPER_ID);
              const phoenixEquipped = isShopItemEquipped(goldWallet, PHOENIX_HELPER_ID);
              const phoenixPrice =
                phoenixStoreProduct?.displayPrice ??
                GOOGLE_PLAY_PHOENIX_PACK.configuredDefaultPriceLabel;

              const legendaryPackHelpers = getLegendaryPremiumPackHelpers();
              const basicCatalogHelpers = getSortedCatalogHelpers('basic');
              const advancedCatalogHelpers = getSortedCatalogHelpers('advanced');
              const unlockedCatalogSet = new Set(goldWallet.unlockedCatalogHelperIds ?? []);

              const showFeatured =
                specialGhostFilter === 'all' || specialGhostFilter === 'featured';
              const showClassic =
                specialGhostFilter === 'all' || specialGhostFilter === 'classic';

              const totalFeaturedCount =
                1 +
                legendaryPackHelpers.length +
                basicCatalogHelpers.length +
                advancedCatalogHelpers.length;
              const totalAllGhosts = totalFeaturedCount + helpers.length;

              // Resolve currently active helper name for the compact status chip
              let activeHelperLabel: string | null = null;
              if (phoenixEquipped) {
                activeHelperLabel = 'Anka Hayaleti';
              } else if (isShopItemEquipped(goldWallet, DRAGON_HELPER_ID)) {
                activeHelperLabel = 'Efsanevi Ejderha';
              } else {
                const eqCatalog = [...basicCatalogHelpers, ...advancedCatalogHelpers].find((d) =>
                  isShopItemEquipped(goldWallet, d.id)
                );
                if (eqCatalog) {
                  activeHelperLabel = eqCatalog.name;
                } else {
                  const eqClassic = helpers.find((h) => isShopItemEquipped(goldWallet, h.id));
                  if (eqClassic) activeHelperLabel = eqClassic.name;
                }
              }

              return (
                <div data-testid="shop-panel-special-offers" className="space-y-3">
                  {/* COMPACT PERMANENT +1 CAN UPGRADE BAR */}
                  <section
                    data-testid="permanent-extra-life-card"
                    className={`relative rounded-2xl border-2 border-[#E5BE67]/70 bg-gradient-to-r from-[#2D141F]/95 via-[#1C1829]/95 to-[#10202A]/95 px-2.5 py-2 shadow-[0_6px_18px_rgba(0,0,0,0.45)] ${
                      isPurchaseFxActive('perm-life') ? 'shop-purchase-success-card' : ''
                    }`}
                  >
                    {renderPurchaseSuccessBadge('perm-life')}
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <div
                          className={`w-10 h-10 sm:w-11 sm:h-11 rounded-xl border border-[#FB7185]/55 bg-[#1B0D14] p-0.5 shrink-0 flex items-center justify-center ${
                            isPurchaseFxActive('perm-life') ? 'shop-purchase-icon-shine' : ''
                          }`}
                        >
                          <PermanentExtraLifeArt className="w-full h-full" />
                        </div>
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <h3 className="text-[11.5px] sm:text-[13px] font-black text-[#FFF1F2] leading-tight">
                              Kalıcı +1 Can
                            </h3>
                            <span
                              data-testid="perm-life-current-cap"
                              className="inline-flex items-center gap-0.5 px-1.5 py-[1px] rounded-md bg-[#2B151D] border border-[#FB7185]/45 text-[9.5px] font-extrabold text-[#FECDD3]"
                            >
                              <Heart className="w-2.5 h-2.5 fill-[#EF4444] text-[#FCA5A5]" />
                              {lifeCapDisplay.summaryLabel}
                            </span>
                            {!extraLifeStoreProduct.isMaxed && (
                              <span
                                data-testid="perm-life-next-cap"
                                className="hidden sm:inline-flex items-center px-1.5 py-[1px] rounded-md bg-[#0D2E25] border border-[#34D399]/45 text-[9.5px] font-extrabold text-[#A7F3D0]"
                              >
                                → {extraLifeStoreProduct.nextCapacityLabel}
                              </span>
                            )}
                          </div>
                          <p className="mt-0.5 text-[9.5px] sm:text-[10.5px] text-[#DFC4CA] truncate">
                            Tüm zorluklarda maksimum can kapasitesini +1 artırır
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          data-testid="buy-permanent-extra-life-btn"
                          disabled={
                            extraLifeStoreProduct.isMaxed ||
                            billingBusyProductId === extraLifeStoreProduct.productId
                          }
                          onClick={handleRealMoneyExtraLifeBuy}
                          className={`py-1.5 px-2.5 rounded-xl text-[10.5px] sm:text-xs font-black transition cursor-pointer whitespace-nowrap ${
                            extraLifeStoreProduct.isMaxed
                              ? 'bg-[#19282E] border border-[#344C52] text-[#7D9992] cursor-not-allowed'
                              : 'bg-gradient-to-b from-[#F43F5E] to-[#BE123C] text-white shadow-[0_3px_10px_rgba(244,63,94,0.34)] hover:brightness-110 active:scale-95'
                          }`}
                        >
                          {extraLifeStoreProduct.isMaxed
                            ? 'Maks ✓'
                            : billingBusyProductId === extraLifeStoreProduct.productId
                            ? '...'
                            : extraLifeStoreProduct.formattedPrice
                            ? extraLifeStoreProduct.formattedPrice
                            : 'Yükselt'}
                        </button>
                        <button
                          type="button"
                          onClick={handleRestorePurchases}
                          disabled={billingRestoring}
                          aria-label="Satın alımları geri yükle"
                          title="Satın alımları geri yükle"
                          className="w-8 h-8 rounded-xl border border-[#E5BE67]/40 bg-[#12232B] text-[#EED081] hover:bg-[#19303B] flex items-center justify-center transition cursor-pointer"
                        >
                          <RefreshCw className={`w-3.5 h-3.5 ${billingRestoring ? 'animate-spin' : ''}`} />
                        </button>
                      </div>
                    </div>
                  </section>

                  {/* SPECIAL GHOSTS HEADER BAR + CLEAN FILTER PILLS */}
                  <section
                    data-testid="shop-helpers-subsection"
                    className="space-y-2.5"
                  >
                    <div className="rounded-xl border border-[#B98644]/70 bg-gradient-to-b from-[#233249]/95 to-[#142334]/98 px-2.5 py-2 space-y-2 shadow-[0_4px_12px_rgba(0,0,0,0.4)]">
                      <div className="flex items-center justify-between gap-2">
                        <div className="min-w-0">
                          <h3 className="font-display text-[13px] sm:text-[15px] font-black text-[#FFF2C2] leading-tight">
                            Özel Hayaletler ({CATALOG_HELPER_IDS.length + 1 + helpers.length})
                          </h3>
                          <p className="text-[9.5px] sm:text-[10.5px] text-[#9EC7BE] truncate">
                            {activeHelperLabel
                              ? `Aktif Yardımcı: ${activeHelperLabel}`
                              : 'Detay, gelişim ve seçim için hayalete dokun'}
                          </p>
                        </div>
                        {onToggleHelperEnabled && (
                          <button
                            type="button"
                            data-testid="shop-helper-enabled-toggle-btn"
                            onClick={onToggleHelperEnabled}
                            className={`shrink-0 inline-flex items-center gap-1 rounded-xl border px-2.5 py-1.5 text-[10.5px] font-black transition cursor-pointer ${
                              helperEnabled
                                ? 'border-[#34D399]/70 bg-[#0A2E23] text-[#6EE7B7]'
                                : 'border-[#64748B]/55 bg-[#18222F] text-[#CBD5E1]'
                            }`}
                          >
                            <Power className="w-3 h-3" />
                            <span>{helperEnabled ? 'Açık' : 'Kapalı'}</span>
                          </button>
                        )}
                      </div>

                      {/* Filter Tabs */}
                      <div
                        role="group"
                        aria-label="Özel Hayalet Filtresi"
                        className="grid grid-cols-3 gap-1"
                      >
                        {(
                          [
                            { id: 'all', label: `Tümü (${totalAllGhosts})` },
                            { id: 'featured', label: `5 Aşama (${totalFeaturedCount})` },
                            { id: 'classic', label: `Klasik (${helpers.length})` },
                          ] as const
                        ).map((f) => {
                          const activeFilter = specialGhostFilter === f.id;
                          return (
                            <button
                              key={f.id}
                              type="button"
                              data-testid={`special-ghosts-filter-${f.id}`}
                              onClick={() => setSpecialGhostFilter(f.id)}
                              className={`py-1 px-1.5 rounded-lg text-[9.5px] sm:text-[11px] font-extrabold transition cursor-pointer truncate border ${
                                activeFilter
                                  ? 'border-[#FDE68A] bg-gradient-to-b from-[#FCD34D] to-[#C2780C] text-[#281302]'
                                  : 'border-[#334F5B] bg-[#0D1E29] text-[#CBE2DC] hover:brightness-110'
                              }`}
                            >
                              {f.label}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {/* CLEAN 4×4 SPECIAL GHOSTS GRID */}
                    <div
                      data-testid="special-ghosts-4x4-grid"
                      className="grid grid-cols-4 gap-1.5 sm:gap-2.5"
                    >
                      {/* 1. EFSANEVİ ANKA HAYALETİ */}
                      {showFeatured && (
                        <button
                          type="button"
                          data-testid="shop-helper-card-helper_phoenix"
                          onClick={() => setPhoenixDetailOpen(true)}
                          aria-label={`Efsanevi Anka Hayaleti - ${phoenixOwned ? (phoenixEquipped ? 'Aktif Yardımcı' : 'Sahip olundu') : phoenixPrice}`}
                          className={`group relative rounded-2xl border-2 p-1.5 sm:p-2 flex flex-col items-center justify-between gap-1 text-center transition hover:brightness-110 active:scale-[0.98] cursor-pointer ${
                            phoenixEquipped
                              ? 'border-[#34D399] bg-gradient-to-b from-[#173B2F] to-[#0B1D1B] shadow-[0_0_14px_rgba(52,211,153,0.28)]'
                              : 'border-[#F5C95B]/80 bg-gradient-to-b from-[#33180D] via-[#21110C] to-[#130C0B] shadow-[0_4px_14px_rgba(245,158,11,0.18)]'
                          }`}
                        >
                          <div className="w-full flex items-center justify-between gap-0.5 min-h-[14px]">
                            <span className="inline-flex items-center gap-0.5 rounded bg-gradient-to-r from-[#F59E0B] to-[#B45309] px-1 py-[1px] text-[7px] sm:text-[8.5px] font-black text-[#261004] leading-none">
                              <Star className="w-2 h-2 fill-current" />
                              EFS
                            </span>
                            {phoenixEquipped && (
                              <span className="w-3.5 h-3.5 rounded-full bg-[#34D399] text-[#05241A] flex items-center justify-center">
                                <Check className="w-2.5 h-2.5 stroke-[3]" />
                              </span>
                            )}
                          </div>

                          <div className="w-11 h-11 sm:w-16 sm:h-16 rounded-xl border border-[#F5C95B]/70 bg-[#1B0E09] p-0.5 flex items-center justify-center overflow-hidden">
                            <PhoenixGhostArt className="w-full h-full group-hover:scale-105 transition" />
                          </div>

                          <span className="w-full text-[8.5px] sm:text-[11px] font-extrabold text-[#FFF3D1] leading-[1.15] line-clamp-2 min-h-[20px] sm:min-h-[26px] flex items-center justify-center">
                            Anka Hayaleti
                          </span>

                          <span
                            className={`w-full py-0.5 sm:py-1 px-1 rounded-lg text-[8px] sm:text-[10px] font-black truncate ${
                              phoenixEquipped
                                ? 'bg-[#0C362C] border border-[#34D399]/70 text-[#A7F3D0]'
                                : phoenixOwned
                                ? 'bg-[#2E2212] border border-[#F5C95B]/60 text-[#FDE68A]'
                                : 'bg-gradient-to-b from-[#FFE268] to-[#C87A10] text-[#261004]'
                            }`}
                          >
                            {phoenixEquipped ? 'Aktif ✓' : phoenixOwned ? 'Seç' : phoenixPrice}
                          </span>
                        </button>
                      )}

                      {/* 2. EFSANEVİ EJDERHA (5-Stage Legendary Pack) */}
                      {showFeatured &&
                        legendaryPackHelpers.map((def) => {
                          const dragonOwned = resolvedDragonCatalog.owned;
                          const dragonLevel = dragonOwned
                            ? Math.max(
                                1,
                                Math.min(
                                  DRAGON_MAX_EVOLUTION_LEVEL,
                                  resolvedDragonCatalog.currentLevel || 1
                                )
                              )
                            : 1;
                          const currentStage = getDragonEvolutionStage(dragonLevel);
                          const equipped = isShopItemEquipped(goldWallet, DRAGON_HELPER_ID);
                          const starter = resolvedDragonCatalog.starterPack;

                          return (
                            <button
                              key={def.id}
                              type="button"
                              data-testid={`shop-helper-card-${def.id}`}
                              onClick={() => setInspectedHelperId(DRAGON_HELPER_ID)}
                              aria-label={`${def.name} 5 aşamalı detaylarını aç`}
                              className={`group relative rounded-2xl border-2 p-1.5 sm:p-2 flex flex-col items-center justify-between gap-1 text-center transition hover:brightness-110 active:scale-[0.98] cursor-pointer ${
                                equipped
                                  ? 'border-[#34D399] bg-gradient-to-b from-[#173B2F] to-[#0B1D1B] shadow-[0_0_14px_rgba(52,211,153,0.28)]'
                                  : 'border-[#F59E0B]/80 bg-gradient-to-b from-[#2B160D] via-[#1B1822] to-[#11171D] shadow-[0_4px_14px_rgba(245,158,11,0.18)]'
                              }`}
                            >
                              <div className="w-full flex items-center justify-between gap-0.5 min-h-[14px]">
                                <span className="inline-flex items-center gap-0.5 rounded bg-[#92400E] border border-[#FCD34D]/65 px-1 py-[1px] text-[7px] sm:text-[8.5px] font-black text-[#FEF3C7] leading-none">
                                  <Flame className="w-2 h-2 text-[#FDBA74]" />
                                  {dragonOwned ? `Sv.${dragonLevel}` : 'EFS'}
                                </span>
                                {equipped && (
                                  <span className="w-3.5 h-3.5 rounded-full bg-[#34D399] text-[#05241A] flex items-center justify-center">
                                    <Check className="w-2.5 h-2.5 stroke-[3]" />
                                  </span>
                                )}
                              </div>

                              <div className="w-11 h-11 sm:w-16 sm:h-16 rounded-xl border border-[#F59E0B]/70 bg-gradient-to-b from-[#1E130D] to-[#0B171D] p-0.5 flex items-center justify-center overflow-hidden">
                                <img
                                  src={currentStage.spritePath}
                                  alt={currentStage.name}
                                  data-testid="shop-dragon-current-sprite"
                                  className="w-full h-full object-contain group-hover:scale-105 transition select-none"
                                />
                              </div>

                              <span className="w-full text-[8.5px] sm:text-[11px] font-extrabold text-[#FEF3C7] leading-[1.15] line-clamp-2 min-h-[20px] sm:min-h-[26px] flex items-center justify-center">
                                {dragonOwned ? currentStage.name : 'Efsanevi Ejderha'}
                              </span>

                              <span
                                className={`w-full py-0.5 sm:py-1 px-1 rounded-lg text-[8px] sm:text-[10px] font-black truncate ${
                                  equipped
                                    ? 'bg-[#0C362C] border border-[#34D399]/70 text-[#A7F3D0]'
                                    : dragonOwned
                                    ? 'bg-[#2E2212] border border-[#F5C95B]/60 text-[#FDE68A]'
                                    : 'bg-gradient-to-b from-[#F59E0B] to-[#C2410C] text-[#FFFBEB]'
                                }`}
                              >
                                {equipped
                                  ? 'Aktif ✓'
                                  : dragonOwned
                                  ? `Sv.${dragonLevel}/5`
                                  : starter.displayPrice}
                              </span>
                            </button>
                          );
                        })}

                      {/* 3. 11 CATALOG HELPERS (6 Basic Gold + 5 Advanced Crystal) */}
                      {showFeatured &&
                        [...basicCatalogHelpers, ...advancedCatalogHelpers].map((def) => {
                          const owned = ownedHelpersSet.has(def.id);
                          const equipped = isShopItemEquipped(goldWallet, def.id);
                          const helperLevel = owned
                            ? clampCatalogHelperEvolutionLevel(
                                goldWallet.helperLevels[def.id] ?? 1
                              )
                            : 1;
                          const spriteSrc = getHelperSpritePath(def.id, helperLevel);
                          const permanentlyUnlocked =
                            owned ||
                            unlockedCatalogSet.has(def.id) ||
                            playerMaxLevel >= def.unlockLevel;
                          const isSilhouetteLocked = !permanentlyUnlocked;
                          const isGold = def.currency === 'gold';
                          const fxKey = `catalog-helper-${def.id}`;
                          const fxActive = isPurchaseFxActive(fxKey);

                          return (
                            <button
                              key={def.id}
                              type="button"
                              data-testid={`shop-helper-card-${def.id}`}
                              data-locked={isSilhouetteLocked ? 'true' : 'false'}
                              onClick={() => {
                                if (isSilhouetteLocked) {
                                  setInspectedLockedHelperId(def.id);
                                  return;
                                }
                                setInspectedHelperId(def.id);
                              }}
                              aria-label={
                                isSilhouetteLocked
                                  ? `${def.name} kilitli — Seviye ${def.unlockLevel} ile açılır`
                                  : `${def.name} 5 aşamalı detaylarını aç`
                              }
                              className={`group relative rounded-2xl border-2 p-1.5 sm:p-2 flex flex-col items-center justify-between gap-1 text-center transition hover:brightness-110 active:scale-[0.98] cursor-pointer ${
                                equipped
                                  ? 'border-[#34D399] bg-gradient-to-b from-[#14392E] to-[#091B1B] shadow-[0_0_12px_rgba(52,211,153,0.25)]'
                                  : isSilhouetteLocked
                                  ? 'border-[#2D434D] bg-gradient-to-b from-[#111D26] to-[#081118]'
                                  : isGold
                                  ? 'border-[#C89A54]/75 bg-gradient-to-b from-[#342619] to-[#1B1410]'
                                  : 'border-[#4FC4BD]/75 bg-gradient-to-b from-[#12333E] to-[#0B1E28]'
                              } ${fxActive ? 'shop-purchase-success-card' : ''}`}
                            >
                              {renderPurchaseSuccessBadge(fxKey)}

                              <div className="w-full flex items-center justify-between gap-0.5 min-h-[14px]">
                                {isSilhouetteLocked ? (
                                  <span
                                    data-testid={`helper-silhouette-lock-${def.id}`}
                                    className="inline-flex items-center gap-0.5 rounded bg-[#18242E] border border-[#475569]/60 px-1 py-[1px] text-[7px] sm:text-[8.5px] font-black text-[#CBD5E1] leading-none"
                                  >
                                    <Lock className="w-2 h-2" />
                                    Sv.{def.unlockLevel}
                                  </span>
                                ) : owned ? (
                                  <span
                                    data-testid={`shop-helper-level-badge-${def.id}`}
                                    className="rounded bg-[#0A2C24] border border-[#34D399]/65 px-1 py-[1px] text-[7px] sm:text-[8.5px] font-black text-[#A7F3D0] leading-none"
                                  >
                                    Sv.{helperLevel}/5
                                  </span>
                                ) : (
                                  <span
                                    className={`rounded px-1 py-[1px] text-[7px] sm:text-[8.5px] font-black leading-none ${
                                      isGold
                                        ? 'bg-[#3A2812] text-[#FDE68A]'
                                        : 'bg-[#0C2F39] text-[#7AF2E8]'
                                    }`}
                                  >
                                    5 AŞAMA
                                  </span>
                                )}
                                {equipped && (
                                  <span className="w-3.5 h-3.5 rounded-full bg-[#34D399] text-[#05241A] flex items-center justify-center">
                                    <Check className="w-2.5 h-2.5 stroke-[3]" />
                                  </span>
                                )}
                              </div>

                              <div
                                className={`w-11 h-11 sm:w-16 sm:h-16 rounded-xl border p-0.5 flex items-center justify-center overflow-hidden bg-[#09151B] ${
                                  isSilhouetteLocked
                                    ? 'border-[#324A52]'
                                    : isGold
                                    ? 'border-[#E5BE67]/55'
                                    : 'border-[#5EEAD4]/55'
                                }`}
                              >
                                <img
                                  src={spriteSrc}
                                  alt={
                                    isSilhouetteLocked
                                      ? 'Kilitli Yardımcı Hayalet'
                                      : `${def.name} Sv.${helperLevel}`
                                  }
                                  loading="lazy"
                                  className={`w-full h-full object-contain transition select-none ${
                                    isSilhouetteLocked
                                      ? 'grayscale brightness-[0.26] contrast-150 blur-[1px] opacity-80'
                                      : 'group-hover:scale-105'
                                  }`}
                                />
                              </div>

                              <span className="w-full text-[8.5px] sm:text-[11px] font-extrabold text-[#FFF9E6] leading-[1.15] line-clamp-2 min-h-[20px] sm:min-h-[26px] flex items-center justify-center">
                                {def.name}
                              </span>

                              <span
                                className={`w-full py-0.5 sm:py-1 px-1 rounded-lg text-[8px] sm:text-[10px] font-black inline-flex items-center justify-center gap-0.5 truncate ${
                                  equipped
                                    ? 'bg-[#0C362C] border border-[#34D399]/70 text-[#A7F3D0]'
                                    : owned
                                    ? 'bg-[#173038] border border-[#34D399]/45 text-[#D4E7E0]'
                                    : isSilhouetteLocked
                                    ? 'bg-[#121F27] border border-[#2C424B] text-[#8AA4A0]'
                                    : isGold
                                    ? 'bg-gradient-to-b from-[#FFE268] to-[#C87A10] text-[#261004]'
                                    : 'bg-gradient-to-b from-[#2FA39A] to-[#124E52] text-[#F2FFFD]'
                                }`}
                              >
                                {equipped ? (
                                  'Aktif ✓'
                                ) : owned ? (
                                  'Seç'
                                ) : isSilhouetteLocked ? (
                                  <>
                                    <Lock className="w-2.5 h-2.5 shrink-0" />
                                    <span>Kilitli</span>
                                  </>
                                ) : (
                                  <>
                                    {isGold ? (
                                      <ShopGoldCoinIcon className="w-2.5 h-2.5 sm:w-3 sm:h-3 shrink-0" />
                                    ) : (
                                      <SwampCrystalIcon className="w-2.5 h-2.5 sm:w-3 sm:h-3 shrink-0" />
                                    )}
                                    <span className="font-mono-num tabular-nums">
                                      {formatNumber(def.price)}
                                    </span>
                                  </>
                                )}
                              </span>
                            </button>
                          );
                        })}

                      {/* 4. 6 KLASİK YARDIMCI HAYALET (Integrated seamlessly into the 4×4 Grid) */}
                      {showClassic &&
                        helpers.map((item: ShopCatalogItem) => {
                          const owned = ownedHelpersSet.has(item.id);
                          const equipped = isShopItemEquipped(goldWallet, item.id);
                          const level = owned ? goldWallet.helperLevels[item.id] ?? 1 : 1;
                          const fxKey = `helper-${item.id}`;
                          const fxActive = isPurchaseFxActive(fxKey);

                          return (
                            <button
                              key={item.id}
                              type="button"
                              data-testid={`shop-helper-card-${item.id}`}
                              onClick={() => setInspectedClassicHelperId(item.id)}
                              aria-label={`${item.name} detaylarını aç - ${owned ? `Seviye ${level}` : `${formatNumber(item.price)} altın`}`}
                              className={`group relative rounded-2xl border-2 p-1.5 sm:p-2 flex flex-col items-center justify-between gap-1 text-center transition hover:brightness-110 active:scale-[0.98] cursor-pointer ${
                                equipped
                                  ? 'border-[#34D399] bg-gradient-to-b from-[#14392E] to-[#091B1B] shadow-[0_0_12px_rgba(52,211,153,0.25)]'
                                  : 'border-[#9B7242]/75 bg-gradient-to-b from-[#2A1D3D] to-[#161025]'
                              } ${fxActive ? 'shop-purchase-success-card' : ''}`}
                            >
                              {renderPurchaseSuccessBadge(fxKey)}

                              <div className="w-full flex items-center justify-between gap-0.5 min-h-[14px]">
                                <span className="rounded bg-[#221636] border border-[#A78BFA]/45 px-1 py-[1px] text-[7px] sm:text-[8.5px] font-black text-[#DDD6FE] leading-none">
                                  {owned ? `Sv.${level}/5` : 'KLASİK'}
                                </span>
                                {equipped && (
                                  <span className="w-3.5 h-3.5 rounded-full bg-[#34D399] text-[#05241A] flex items-center justify-center">
                                    <Check className="w-2.5 h-2.5 stroke-[3]" />
                                  </span>
                                )}
                              </div>

                              <div className="w-11 h-11 sm:w-16 sm:h-16 rounded-xl border border-[#D6AE5A]/55 bg-[#12202A] p-1 flex items-center justify-center overflow-hidden">
                                <ShopItemArt
                                  itemId={item.id}
                                  className="w-full h-full group-hover:scale-105 transition"
                                />
                              </div>

                              <span className="w-full text-[8.5px] sm:text-[11px] font-extrabold text-[#F8E7B9] leading-[1.15] line-clamp-2 min-h-[20px] sm:min-h-[26px] flex items-center justify-center">
                                {item.name}
                              </span>

                              <span
                                className={`w-full py-0.5 sm:py-1 px-1 rounded-lg text-[8px] sm:text-[10px] font-black inline-flex items-center justify-center gap-0.5 truncate ${
                                  equipped
                                    ? 'bg-[#0C362C] border border-[#34D399]/70 text-[#A7F3D0]'
                                    : owned
                                    ? 'bg-[#173038] border border-[#34D399]/45 text-[#D4E7E0]'
                                    : 'bg-gradient-to-b from-[#FFE268] to-[#C87A10] text-[#261004]'
                                }`}
                              >
                                {equipped ? (
                                  'Aktif ✓'
                                ) : owned ? (
                                  'Kuşan'
                                ) : (
                                  <>
                                    <ShopGoldCoinIcon className="w-2.5 h-2.5 sm:w-3 sm:h-3 shrink-0" />
                                    <span className="font-mono-num tabular-nums">
                                      {formatNumber(item.price)}
                                    </span>
                                  </>
                                )}
                              </span>
                            </button>
                          );
                        })}
                    </div>
                  </section>
                </div>
              );
            })()}
          </div>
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
              billingRestoring={billingRestoring}
              onRestorePurchases={handleRestorePurchases}
              onClose={() => setInspectedHelperId(null)}
            />
          );
        })()}

        {/* PHOENIX DETAIL & ACTION MODAL */}
        <PhoenixDetailModal
          open={phoenixDetailOpen}
          owned={
            Boolean(phoenixStoreProduct?.owned) ||
            ownedHelpersSet.has(PHOENIX_HELPER_ID)
          }
          equipped={isShopItemEquipped(goldWallet, PHOENIX_HELPER_ID)}
          priceLabel={
            phoenixStoreProduct?.displayPrice ??
            GOOGLE_PLAY_PHOENIX_PACK.configuredDefaultPriceLabel
          }
          quotaRemainingSec={phoenixQuotaRemainingSec}
          quotaExhausted={phoenixQuotaExhausted}
          onBuy={() => onOpenPhoenixOffer?.()}
          onToggleEquip={() => {
            const phoenixEquipped = isShopItemEquipped(goldWallet, PHOENIX_HELPER_ID);
            if (phoenixEquipped) {
              const res = onToggleEquipItem(PHOENIX_HELPER_ID);
              if (res.ok) showToast('info', 'Efsanevi Anka Hayaleti çıkarıldı.');
            } else if (onSelectActiveHelper) {
              onSelectActiveHelper(PHOENIX_HELPER_ID);
              showToast('success', 'Efsanevi Anka Hayaleti aktif yardımcı seçildi.');
            } else {
              const res = onToggleEquipItem(PHOENIX_HELPER_ID);
              if (res.ok) showToast('success', 'Efsanevi Anka Hayaleti kuşanıldı.');
            }
          }}
          onClose={() => setPhoenixDetailOpen(false)}
        />

        {/* CLASSIC HELPER DETAIL & ACTION MODAL */}
        {inspectedClassicHelperId && (() => {
          const classicItem = helpers.find((h) => h.id === inspectedClassicHelperId) ?? null;
          if (!classicItem) return null;
          const classicOwned = ownedHelpersSet.has(classicItem.id);
          const classicEquipped = isShopItemEquipped(goldWallet, classicItem.id);
          const classicLevel = classicOwned ? goldWallet.helperLevels[classicItem.id] ?? 1 : 1;
          return (
            <ClassicHelperDetailModal
              open={true}
              item={classicItem}
              owned={classicOwned}
              equipped={classicEquipped}
              level={classicLevel}
              goldBalance={goldWallet.balance}
              selectedDifficulty={selectedDifficulty}
              onBuy={(itemId) => {
                runDirectPurchase(() => {
                  const res = onPurchaseItem(itemId);
                  showToast(
                    res.ok ? 'success' : 'warn',
                    res.ok
                      ? `${classicItem.name} satın alındı!`
                      : res.error || 'Yetersiz altın.'
                  );
                  if (res.ok) {
                    triggerPurchaseSuccess(`helper-${itemId}`, 'Satın Alındı!');
                  }
                });
              }}
              onToggleEquip={(itemId) => {
                const res = onToggleEquipItem(itemId);
                if (res.ok) {
                  showToast(
                    'info',
                    res.equipped
                      ? `${classicItem.name} kuşanıldı.`
                      : `${classicItem.name} çıkarıldı.`
                  );
                }
              }}
              onUpgrade={(itemId) => {
                runDirectPurchase(() => {
                  const res = onUpgradeHelper(itemId);
                  showToast(
                    res.ok ? 'success' : 'warn',
                    res.ok
                      ? `${classicItem.name} Seviye ${res.newLevel} oldu!`
                      : res.error || 'Yetersiz altın.'
                  );
                  if (res.ok) {
                    triggerPurchaseSuccess(`helper-${itemId}`, `Sv.${res.newLevel}!`);
                  }
                });
              }}
              onClose={() => setInspectedClassicHelperId(null)}
            />
          );
        })()}

        {/* LOCKED CATALOG HELPER UNLOCK CONDITION MODAL */}
        {inspectedLockedHelperId && (() => {
          const lockedDef = getCatalogHelperDefinition(inspectedLockedHelperId);
          if (!lockedDef) return null;
          const lockedEval = evaluateShopPurchaseLock({
            paymentCurrency: lockedDef.currency,
            requiredLevel: lockedDef.unlockLevel,
            requiredDifficulty: lockedDef.requiredDifficulty,
            playerMaxLevel,
            unlockedDifficulties,
            permanentlyUnlocked: false,
          });
          return (
            <LockedHelperInfoModal
              open={true}
              definition={lockedDef}
              lockResult={lockedEval}
              onClose={() => setInspectedLockedHelperId(null)}
            />
          );
        })()}
      </div>
    </div>
  );
}
