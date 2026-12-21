import React, { useEffect, useState } from 'react';
import {
  BookOpen,
  Coins,
  Crown,
  Flame,
  Ghost,
  Lock,
  RotateCcw,
  Shield,
  Sparkles,
  Swords,
  Trophy,
  Wand2,
  X,
} from 'lucide-react';
import {
  ABILITY_DEFINITIONS,
  ABILITY_IDS,
  ABILITY_MAX_CHARGES,
  getAbilityCooldownSec,
  getAbilityMaxUsesPerLevel,
} from '../game/abilities';
import {
  SHOP_CHEST_OFFERS,
  WEEKLY_CRYSTAL_QUESTS,
} from '../game/crystalAndShopSystem';
import {
  ACTIVE_DIFFICULTY_ORDER,
  COMBO_MAX_MULTIPLIER,
  COMBO_STEP_SIZE,
  DIFFICULTY_PROFILES,
} from '../game/difficulty';
import {
  DRAGON_EVOLUTION_STAGES,
  DRAGON_HELPER_ID,
  DRAGON_STARTER_PACK_CONFIG,
  PROPOSED_HELPER_UPGRADE_COSTS,
  getCatalogHelperStage,
  getSortedCatalogHelpers,
} from '../game/economyConfig';
import { GOOGLE_PLAY_PHOENIX_PACK } from '../game/googlePlayBilling';
import {
  PHOENIX_BONUS_DIAMONDS_AMOUNT,
  PHOENIX_BONUS_EACH_ABILITY_COUNT,
  PHOENIX_BONUS_GOLD_AMOUNT,
  getHelperSpritePath,
} from '../game/helperCompanion';
import {
  SMART_TUTORIAL_CATALOG,
  type SmartTutorialEntry,
} from '../game/playerSystems';
import {
  ACHIEVEMENT_CATALOG,
  CHEST_DEFINITIONS,
  CHEST_TYPE_ORDER,
  DAILY_QUEST_TEMPLATES,
} from '../game/progressionSystem';
import { PhoenixGhostArt } from './PhoenixGhostArt';
import {
  ShopChestArt,
  ShopGoldCoinIcon,
  ShopItemArt,
  SwampCrystalIcon,
} from './ShopItemArt';
import { SwampGhostSprite } from './SwampGhostSprite';
import { SwampOrnateCard, SwampOrnateModalShell } from './SwampOrnateModalShell';

export interface SmartTutorialGuideModalProps {
  open: boolean;
  seenIds: readonly string[];
  onResetFirstEncounterTips: () => void;
  onClose: () => void;
}

function formatNum(n: number): string {
  return Math.max(0, Math.floor(n)).toLocaleString('tr-TR');
}

function getAbilityTacticalTip(abilityId: (typeof ABILITY_IDS)[number]): string {
  switch (abilityId) {
    case 'ability_magic_lantern':
      return 'Görünürlüğü zorlaşan veya hızla yer değiştiren hayaletleri açığa çıkarıp net hedeflemek için kullan.';
    case 'ability_hourglass':
      return 'Hayaletler aynı anda çok hızlandığında veya kalabalık dalgalarda zamanı yavaşlatarak nefes almanı sağlar.';
    case 'ability_magic_net':
      return 'Ekranda birden fazla normal hayalet biriktiğinde hepsini tek seferde toplayarak kombonu korur.';
    case 'ability_swamp_shield':
      return 'Kaçış kotan azaldığında veya Boss saldırı hazırlığındayken koruyucu bariyer oluşturmak için sakla.';
    case 'ability_gold_magnet':
      return 'Altın akışını hızlandırmak istediğin yoğun hayalet dalgalarında en yüksek verimi verir.';
  }
}

export function SmartTutorialGuideModal({
  open,
  seenIds,
  onResetFirstEncounterTips,
  onClose,
}: SmartTutorialGuideModalProps) {
  const [resetNotice, setResetNotice] = useState(false);

  useEffect(() => {
    if (!open) {
      setResetNotice(false);
      return;
    }
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const group1Ghosts: readonly SmartTutorialEntry[] = SMART_TUTORIAL_CATALOG.filter(
    (entry) => !entry.isBoss && entry.unlockLevel <= 5
  );
  const group2Ghosts: readonly SmartTutorialEntry[] = SMART_TUTORIAL_CATALOG.filter(
    (entry) => !entry.isBoss && entry.unlockLevel >= 11
  );
  const bossEntries: readonly SmartTutorialEntry[] = SMART_TUTORIAL_CATALOG.filter(
    (entry) => entry.isBoss
  );
  const sortedHelpers = getSortedCatalogHelpers();

  const renderGhostCard = (entry: SmartTutorialEntry) => {
    const seen = seenIds.includes(entry.id);
    return (
      <article
        key={entry.id}
        data-testid={`tutorial-guide-card-${entry.id}`}
        data-required-hits={entry.requiredHits}
        className={`rounded-2xl border p-2.5 sm:p-3 flex items-center gap-2.5 sm:gap-3 ${
          entry.isBoss
            ? 'border-[#F59E0B]/75 bg-gradient-to-r from-[#2D1A12]/95 via-[#221426]/95 to-[#161428]/95'
            : 'border-[#7C5AA8]/50 bg-gradient-to-r from-[#1E1535]/95 to-[#111D28]/95'
        }`}
      >
        <div className="flex h-15 w-15 sm:h-16 sm:w-16 shrink-0 items-center justify-center rounded-xl border border-[#D8B25B]/55 bg-[#0D1A22] p-1.5 shadow-inner">
          <SwampGhostSprite kind={entry.kind} className="h-full w-full" />
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-1.5">
            <span
              className={`inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 font-mono-num text-[10px] font-black uppercase ${
                entry.isBoss
                  ? 'bg-[#B45309] text-[#FFFBEB]'
                  : 'bg-[#1D4B3E] text-[#D1FAE5]'
              }`}
            >
              {entry.isBoss && <Crown className="h-2.5 w-2.5" aria-hidden="true" />}
              <span>Sv. {entry.unlockLevel}</span>
            </span>
            <span
              data-testid={`tutorial-hits-${entry.id}`}
              className="rounded-md border border-[#92400E] bg-[#FACC15] px-1.5 py-0.5 font-mono-num text-[10px] font-black text-[#1E1305]"
            >
              {entry.requiredHits} Dokunuş
            </span>
            {seen && (
              <span className="text-[10px] font-extrabold text-[#6EE7B7]">
                ✓ Keşfedildi
              </span>
            )}
          </div>
          <h4 className="mt-1 font-display text-sm sm:text-[15px] font-black text-[#FCE7A2] leading-tight">
            {entry.title}
          </h4>
          <p className="mt-0.5 text-[11.5px] sm:text-xs font-bold text-[#F1EBFA] leading-snug">
            {entry.shortTip}
          </p>
          <p className="mt-0.5 text-[11px] font-medium text-[#B8C7D9] leading-snug">
            {entry.kidFriendlyHint}
          </p>
        </div>
      </article>
    );
  };

  return (
    <SwampOrnateModalShell
      ariaLabelledBy="smart-tutorial-guide-title"
      testId="smart-tutorial-guide-modal"
      maxWidthClass="max-w-[min(97vw,580px)]"
      ribbonTopSpacingClass="pt-11"
      ribbonTitle="OYNANIŞ REHBERİ"
      ribbonSubtitle="SWAMP GHOST Bataklık Hikâyesi ve Tam Görsel Kılavuz"
      onBackdropClick={onClose}
      topLeftControls={
        <div
          aria-hidden="true"
          className="flex h-10 w-10 items-center justify-center rounded-full border-2 border-[#f6d379] bg-gradient-to-b from-[#6c2eb8] via-[#4a1d84] to-[#2c1152] text-[#fde68a] shadow-[0_6px_14px_rgba(0,0,0,0.65)]"
        >
          <BookOpen className="h-5 w-5" />
        </div>
      }
      topRightControls={
        <button
          type="button"
          data-testid="tutorial-guide-close-btn"
          onClick={onClose}
          aria-label="Rehberi kapat"
          className="flex h-9 w-9 items-center justify-center rounded-full border-2 border-[#e5b55c] bg-gradient-to-b from-[#6329a3] to-[#3a1667] text-[#fff6d6] shadow-[0_4px_10px_rgba(0,0,0,0.55)] cursor-pointer"
        >
          <X className="h-4.5 w-4.5" aria-hidden="true" />
        </button>
      }
      bottomFooter={
        <div className="flex w-full flex-wrap items-center justify-between gap-2 pt-0.5">
          <button
            type="button"
            data-testid="tutorial-reset-tips-btn"
            onClick={() => {
              onResetFirstEncounterTips();
              setResetNotice(true);
            }}
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-[#c8964c]/75 bg-gradient-to-b from-[#3d2164] to-[#251340] px-3 py-1.5 text-[11.5px] font-extrabold text-[#f5ebff] cursor-pointer"
          >
            <RotateCcw className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>Oyun İçi İpuçlarını Yeniden Göster</span>
          </button>

          {resetNotice ? (
            <span
              data-testid="tutorial-reset-feedback"
              className="inline-flex items-center gap-1 text-xs font-extrabold text-[#6EE7B7]"
            >
              <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
              İpuçları sıfırlandı!
            </span>
          ) : (
            <button
              type="button"
              onClick={onClose}
              className="min-h-[38px] rounded-xl border-2 border-[#fff1bf]/80 bg-gradient-to-b from-[#f0ca6d] to-[#c28f31] px-4 py-1.5 text-xs font-black text-[#1d1105] cursor-pointer"
            >
              Tamam
            </button>
          )}
        </div>
      }
    >
      <div data-testid="guide-single-view" className="space-y-3 pb-1">
        {/* ================================================================= */}
        {/* 1. BATAKLIĞIN HİKÂYESİ VE OYUNUN AMACI                            */}
        {/* ================================================================= */}
        <SwampOrnateCard testId="guide-section-story" className="p-3.5 space-y-2.5">
          <div className="flex items-center gap-2">
            <BookOpen className="h-4.5 w-4.5 text-[#FDE047] shrink-0" aria-hidden="true" />
            <h3 className="font-display text-sm sm:text-base font-black text-[#FCE7A2]">
              1. Bataklığın Hikâyesi ve Oyunun Amacı
            </h3>
          </div>
          <p className="text-xs leading-relaxed text-[#EFE7FA]">
            Bataklığın derinliklerinde yaşayan hayaletler artık yalnızca geceleri ortaya çıkmıyor.
            Sislerin arasından fırlayan, kütüklerin ve sazlıkların ardına gizlenen, hatta doğrudan
            üzerine doğru yaklaşan hayalet ordusu bataklık ormanını ele geçirmeye çalışıyor.
          </p>
          <p className="text-xs leading-relaxed text-[#D8CEE9]">
            Senin görevin; keskin reflekslerin, sadık yardımcı hayaletlerin ve sihirli eşyalarınla
            bu istilayı durdurmak, her seviyede beliren hayaletleri kaçmadan yakalamak ve{' '}
            <strong className="text-[#FCE7A2]">Seviye 1’den Seviye 20’ye</strong> kadar uzanan
            bataklık yolculuğunu büyük Boss savaşlarıyla birlikte tamamlamaktır.
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-0.5">
            <div className="rounded-xl border border-[#34D399]/40 bg-[#0C2524]/85 p-2.5">
              <div className="text-[11.5px] font-black text-[#6EE7B7]">Ardışık Kombo Gücü</div>
              <p className="mt-0.5 text-[11px] leading-snug text-[#CBE8DF]">
                Hiç kaçırmadan yakaladığın her <strong className="text-white">{COMBO_STEP_SIZE}</strong>{' '}
                hayalette kombo katlanarak en fazla{' '}
                <strong className="text-[#FDE047]">×{COMBO_MAX_MULTIPLIER}</strong> seviyesine ulaşır.
                Bir hayalet kaçarsa kombo sıfırlanır.
              </p>
            </div>
            <div className="rounded-xl border border-[#F59E0B]/40 bg-[#2A1D12]/85 p-2.5">
              <div className="text-[11.5px] font-black text-[#FDE68A]">Kaçış Kotası ve Canlar</div>
              <p className="mt-0.5 text-[11px] leading-snug text-[#EFE1C6]">
                Yakalanamayan her hayalet veya engellenemeyen Boss saldırısı kaçış sayacını artırır.
                Seçtiğin zorluğun kotası dolmadan bölüm hedefine ulaşmalısın.
              </p>
            </div>
          </div>
        </SwampOrnateCard>

        {/* ================================================================= */}
        {/* 2. HAYALET TÜRLERİ VE YAKALAMA YÖNTEMLERİ                         */}
        {/* ================================================================= */}
        <SwampOrnateCard testId="guide-section-ghosts" className="p-3.5 space-y-2.5">
          <div className="flex items-center gap-2">
            <Ghost className="h-4.5 w-4.5 text-[#A78BFA] shrink-0" aria-hidden="true" />
            <h3 className="font-display text-sm sm:text-base font-black text-[#FCE7A2]">
              2. Hayalet Türleri ve Yakalama Yöntemleri
            </h3>
          </div>
          <p className="text-xs leading-relaxed text-[#DBD2EC]">
            Bataklıkta ilerledikçe farklı hızlara, boyutlara ve dayanıklılığa sahip hayaletler
            ortaya çıkar. Her hayaleti etkisiz hale getirmek için gereken dokunuş sayısını bilmek
            bölümleri rahatça geçmeni sağlar:
          </p>

          <div className="space-y-2">
            <div className="text-[11px] font-black uppercase tracking-wider text-[#6EE7B7]">
              İlk Bölge Hayaletleri (Seviye 1 – 5)
            </div>
            <div className="space-y-2">{group1Ghosts.map(renderGhostCard)}</div>
          </div>

          <div className="space-y-2 pt-1">
            <div className="text-[11px] font-black uppercase tracking-wider text-[#FDE68A]">
              Derin Bataklık Hayaletleri (Seviye 11 – 15)
            </div>
            <div className="space-y-2">{group2Ghosts.map(renderGhostCard)}</div>
          </div>
        </SwampOrnateCard>

        {/* ================================================================= */}
        {/* 3. BOSS SAVAŞLARI VE ZAYIF NOKTALARI                              */}
        {/* ================================================================= */}
        <SwampOrnateCard testId="guide-section-bosses" className="p-3.5 space-y-2.5">
          <div className="flex items-center gap-2">
            <Swords className="h-4.5 w-4.5 text-[#F59E0B] shrink-0" aria-hidden="true" />
            <h3 className="font-display text-sm sm:text-base font-black text-[#FCE7A2]">
              3. Boss Savaşları ve Zayıf Noktaları
            </h3>
          </div>
          <p className="text-xs leading-relaxed text-[#E9DFEE]">
            Büyük kavşak seviyelerinde bataklığın dev liderleri karşına çıkar. Boss savaşlarında
            sabırlı ama seri olmalısın:
          </p>
          <ul className="space-y-1 text-[11.5px] text-[#DED5EC] leading-snug list-disc pl-4">
            <li>
              <strong className="text-[#FDE68A]">Saldırı Uyarısı:</strong> Boss ileri atılmadan önce
              hazırlık hareketi yapar; engellenemeyen her Boss saldırısı kaçış kotandan{' '}
              <strong className="text-white">+1</strong> götürür.
            </li>
            <li>
              <strong className="text-[#6EE7B7]">Zayıf Nokta &amp; Seri Dokunuş:</strong> Boss
              ekranda açık kaldığı anlarda hızlı dokunuşlarla can barını erit; aktif yardımcı
              hayaletin ve Boss’ta çalışan sihirli eşyaların sana kritik avantaj kazandırır.
            </li>
          </ul>
          <div className="space-y-2 pt-0.5">{bossEntries.map(renderGhostCard)}</div>
        </SwampOrnateCard>

        {/* ================================================================= */}
        {/* 4. YARDIMCI HAYALETLER VE 5 GELİŞİM SEVİYESİ                      */}
        {/* ================================================================= */}
        <SwampOrnateCard testId="guide-section-helpers" className="p-3.5 space-y-2.5">
          <div className="flex items-center gap-2">
            <Sparkles className="h-4.5 w-4.5 text-[#6EE7B7] shrink-0" aria-hidden="true" />
            <h3 className="font-display text-sm sm:text-base font-black text-[#FCE7A2]">
              4. Yardımcı Hayaletler ve 5 Gelişim Seviyesi
            </h3>
          </div>
          <p className="text-xs leading-relaxed text-[#DFD5F2]">
            Yardımcı hayaletler bataklıkta yanında uçarak düşmanlara otomatik destek saldırıları
            yapar. Aynı anda yalnızca <strong className="text-[#FCE7A2]">1 yardımcı hayalet</strong>{' '}
            aktif edebilirsin. Kilitli yardımcılar belirtilen seviyeyi geçtiğinde kalıcı olarak
            açılır; 12 yardımcı hayaletin tamamı <strong className="text-[#6EE7B7]">5 gelişim aşamasına</strong>{' '}
            sahiptir.
          </p>

          {/* Efsanevi Anka Hayaleti */}
          <article
            data-testid="guide-helper-phoenix"
            className="rounded-2xl border-2 border-[#F5C95B]/75 bg-gradient-to-r from-[#2D140B] via-[#21100A] to-[#170C0A] p-3 flex items-start gap-3"
          >
            <div className="h-14 w-14 shrink-0 rounded-xl border border-[#F5C95B]/70 bg-[#1B0E09] p-1 flex items-center justify-center">
              <PhoenixGhostArt className="h-12 w-12" />
            </div>
            <div className="min-w-0 flex-1 space-y-1">
              <div className="flex flex-wrap items-center justify-between gap-1.5">
                <h4 className="font-display text-sm font-black text-[#FFF3D1]">
                  Efsanevi Anka Hayaleti
                </h4>
                <span className="rounded-md bg-[#F59E0B] px-1.5 py-0.5 font-mono-num text-[10px] font-black text-[#261004]">
                  {GOOGLE_PLAY_PHOENIX_PACK.configuredDefaultPriceLabel}
                </span>
              </div>
              <p className="text-[11px] font-bold text-[#FDE68A]">
                {GOOGLE_PLAY_PHOENIX_PACK.tagline} · Günlük 2 saat ön planda kullanım (TR 00:00 yenilenir)
              </p>
              <p className="text-[10.5px] text-[#E3CEB4]">
                Paket içeriği: +{formatNum(PHOENIX_BONUS_GOLD_AMOUNT)} Altın, +
                {formatNum(PHOENIX_BONUS_DIAMONDS_AMOUNT)} Kristal ve 5 sihirli eşyadan ×
                {PHOENIX_BONUS_EACH_ABILITY_COUNT} adet.
              </p>
            </div>
          </article>

          {/* 12 Yardımcı Hayalet (5 Aşamalı Gerçek Görseller) */}
          <div className="space-y-2.5">
            {sortedHelpers.map((def) => {
              const isDragon = def.id === DRAGON_HELPER_ID;
              const stage1 = getCatalogHelperStage(def.id, 1);
              const stage5 = getCatalogHelperStage(def.id, 5);
              const upgradeSchedule = !isDragon
                ? PROPOSED_HELPER_UPGRADE_COSTS[def.id]
                : null;

              return (
                <article
                  key={def.id}
                  data-testid={`guide-helper-card-${def.id}`}
                  className="rounded-2xl border border-[#7C5AA8]/50 bg-gradient-to-b from-[#1C1432]/95 to-[#0F1B24]/95 p-2.5 sm:p-3 space-y-2"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <h4 className="font-display text-sm font-black text-[#FCE7A2]">
                          {def.name}
                        </h4>
                        <span className="inline-flex items-center gap-0.5 rounded bg-[#2A1D42] border border-[#9F7AEA]/45 px-1.5 py-0.5 font-mono-num text-[9.5px] font-extrabold text-[#DDD6FE]">
                          <Lock className="w-2.5 h-2.5" aria-hidden="true" />
                          Sv.{def.unlockLevel}
                        </span>
                      </div>
                      <p className="text-[11px] font-semibold text-[#6EE7B7] leading-snug">
                        {def.tagline}
                      </p>
                    </div>

                    <div className="inline-flex items-center gap-1 rounded-lg border border-[#D8B25B]/45 bg-[#121D26] px-2 py-1 font-mono-num text-[10.5px] font-black text-[#FDE68A] shrink-0">
                      {isDragon ? (
                        <span>{DRAGON_STARTER_PACK_CONFIG.defaultTargetPriceTry}</span>
                      ) : def.currency === 'gold' ? (
                        <>
                          <ShopGoldCoinIcon className="h-3.5 w-3.5" />
                          <span>{formatNum(def.price)}</span>
                        </>
                      ) : (
                        <>
                          <SwampCrystalIcon className="h-3.5 w-3.5" />
                          <span>{formatNum(def.price)}</span>
                        </>
                      )}
                    </div>
                  </div>

                  {/* Real 5-Stage Sprites */}
                  <div className="grid grid-cols-5 gap-1">
                    {([1, 2, 3, 4, 5] as const).map((lvl) => (
                      <div
                        key={lvl}
                        className="flex flex-col items-center rounded-xl border border-[#354E5A] bg-[#0A141C] p-1"
                      >
                        <img
                          src={getHelperSpritePath(def.id, lvl)}
                          alt={`${def.name} Seviye ${lvl}`}
                          loading="lazy"
                          className="h-10 w-10 sm:h-11 sm:w-11 object-contain"
                        />
                        <span className="mt-0.5 font-mono-num text-[9px] font-extrabold text-[#C9DCE6]">
                          Sv.{lvl}
                        </span>
                      </div>
                    ))}
                  </div>

                  <div className="text-[10.5px] text-[#C5D6E0] leading-snug">
                    <strong className="text-[#FCE7A2]">Sv.1 → Sv.5 Gelişim:</strong>{' '}
                    {stage1.tagline} → {stage5.tagline}
                  </div>

                  {isDragon ? (
                    <div className="flex flex-wrap gap-1 text-[9.5px] font-bold text-[#FCA5A5]">
                      {Object.values(DRAGON_EVOLUTION_STAGES).map((st) => (
                        <span
                          key={st.level}
                          className="rounded border border-[#F97316]/40 bg-[#2C140C] px-1.5 py-0.5 font-mono-num"
                        >
                          Sv.{st.level}: {st.name}
                        </span>
                      ))}
                    </div>
                  ) : upgradeSchedule ? (
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-1">
                      {([1, 2, 3, 4] as const).map((fromLv) => {
                        const cost = upgradeSchedule[fromLv];
                        return (
                          <div
                            key={fromLv}
                            className="rounded-lg border border-[#304754] bg-[#0B1720] px-1.5 py-1 text-[9.5px] font-mono-num font-bold text-[#DCE8EE]"
                          >
                            <div className="text-[#94B5C2]">
                              Sv.{cost.fromLevel}→{cost.toLevel}
                            </div>
                            <div className="flex items-center gap-1 text-[#FDE68A]">
                              <span>{formatNum(cost.gold)} Altın</span>
                              {cost.crystal > 0 && (
                                <span className="text-[#6EE7B7]">+{cost.crystal} Kr</span>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  ) : null}
                </article>
              );
            })}
          </div>
        </SwampOrnateCard>

        {/* ================================================================= */}
        {/* 5. OYUN İÇİ SİHİRLİ EŞYALAR                                       */}
        {/* ================================================================= */}
        <SwampOrnateCard testId="guide-section-items" className="p-3.5 space-y-2.5">
          <div className="flex items-center gap-2">
            <Wand2 className="h-4.5 w-4.5 text-[#C084FC] shrink-0" aria-hidden="true" />
            <h3 className="font-display text-sm sm:text-base font-black text-[#FCE7A2]">
              5. Oyun İçi Sihirli Eşyalar
            </h3>
          </div>
          <p className="text-xs leading-relaxed text-[#DFD5F2]">
            Zorlu anlarda oyun ekranındaki kısayol butonlarından kullanabileceğin 5 özel eşya
            vardır. Her eşyadan envanterinde en fazla{' '}
            <strong className="text-[#FCE7A2]">{ABILITY_MAX_CHARGES} adet</strong> saklayabilirsin;
            bekleme süresi ve bölüm başına kullanım hakkı seçilen zorluğa göre dengelenir.
          </p>

          <div className="space-y-2">
            {ABILITY_IDS.map((abilityId) => {
              const def = ABILITY_DEFINITIONS[abilityId];
              const normalCooldown = getAbilityCooldownSec(abilityId, 'normal');
              const normalMaxUses = getAbilityMaxUsesPerLevel(abilityId, 'normal');
              return (
                <article
                  key={abilityId}
                  data-testid={`guide-item-card-${abilityId}`}
                  className="rounded-2xl border border-[#7C5AA8]/50 bg-gradient-to-r from-[#1D1533]/95 to-[#0E1D25]/95 p-2.5 sm:p-3 flex items-start gap-2.5 sm:gap-3"
                >
                  <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-xl border border-[#D8B25B]/55 bg-[#0D1A22] p-1.5">
                    <ShopItemArt itemId={abilityId} className="h-full w-full" />
                  </div>
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex flex-wrap items-center justify-between gap-1.5">
                      <h4 className="font-display text-sm sm:text-[15px] font-black text-[#FCE7A2]">
                        {def.name}
                      </h4>
                      <span className="inline-flex items-center gap-1 rounded-md border border-[#E5BE67]/50 bg-[#231B0E] px-2 py-0.5 font-mono-num text-[10px] font-black text-[#FDE68A]">
                        <ShopGoldCoinIcon className="h-3 w-3" />
                        {formatNum(def.price)} Altın
                      </span>
                    </div>
                    <p className="text-[11.5px] text-[#E4EEF4] leading-snug">{def.description}</p>
                    <p className="text-[10.5px] text-[#B7CBD9] leading-snug">
                      {getAbilityTacticalTip(abilityId)}
                    </p>
                    <div className="flex flex-wrap gap-1 pt-0.5">
                      <span className="rounded-md bg-[#11332C] border border-[#34D399]/40 px-1.5 py-0.5 font-mono-num text-[10px] font-bold text-[#6EE7B7]">
                        Süre: {def.durationSec} sn
                      </span>
                      <span className="rounded-md bg-[#1A293A] border border-[#60A5FA]/40 px-1.5 py-0.5 font-mono-num text-[10px] font-bold text-[#BFDBFE]">
                        Bekleme: {normalCooldown} sn
                      </span>
                      <span className="rounded-md bg-[#2A1D3D] border border-[#C084FC]/40 px-1.5 py-0.5 font-mono-num text-[10px] font-bold text-[#E9D5FF]">
                        Bölüm Hakkı: {normalMaxUses}
                      </span>
                      <span
                        className={`rounded-md px-1.5 py-0.5 text-[10px] font-bold border ${
                          def.worksOnBoss
                            ? 'bg-[#2C1B0E] border-[#F59E0B]/50 text-[#FDE68A]'
                            : 'bg-[#29171B] border-[#FB7185]/40 text-[#FECDD3]'
                        }`}
                      >
                        {def.worksOnBoss ? 'Boss’ta Çalışır' : 'Sadece Normal Hayaletler'}
                      </span>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        </SwampOrnateCard>

        {/* ================================================================= */}
        {/* 6. PUAN, ALTIN VE BATAKLIK KRİSTALİ                               */}
        {/* ================================================================= */}
        <SwampOrnateCard testId="guide-section-economy" className="p-3.5 space-y-2.5">
          <div className="flex items-center gap-2">
            <Coins className="h-4.5 w-4.5 text-[#FDE047] shrink-0" aria-hidden="true" />
            <h3 className="font-display text-sm sm:text-base font-black text-[#FCE7A2]">
              6. Puan, Altın ve Bataklık Kristali
            </h3>
          </div>
          <p className="text-xs leading-relaxed text-[#DFD5F2]">
            Yakaladığın her hayalet ve yükselttiğin kombo sana bölüm puanı kazandırır. Yüksek
            puanların seçtiğin zorluğun liderlik sıralamasına kaydedilirken, bataklık ekonomisi
            iki ana değerli kaynakla ilerler:
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <div className="rounded-xl border border-[#E5BE67]/50 bg-[#221A0E]/90 p-2.5 flex items-start gap-2.5">
              <ShopGoldCoinIcon className="h-7 w-7 shrink-0 mt-0.5" />
              <div>
                <div className="text-xs font-black text-[#FDE68A]">Altın</div>
                <p className="mt-0.5 text-[11px] text-[#E6D9BE] leading-snug">
                  Hayalet yakalayarak, bölümleri tamamlayarak, günlük girişlerden, görevlerden ve
                  sandıklardan kazanılır. Sihirli eşyalar, yardımcı hayaletler ve 5 aşamalı
                  geliştirmeler için harcanır.
                </p>
              </div>
            </div>
            <div className="rounded-xl border border-[#34D399]/50 bg-[#0A2520]/90 p-2.5 flex items-start gap-2.5">
              <SwampCrystalIcon className="h-7 w-7 shrink-0 mt-0.5" />
              <div>
                <div className="text-xs font-black text-[#6EE7B7]">Bataklık Kristali</div>
                <p className="mt-0.5 text-[11px] text-[#C8E8DF] leading-snug">
                  Haftalık ücretsiz kristal görevleri, özel sandıklar ve mağaza paketlerinden
                  kazanılır. Gelişmiş yardımcı hayaletler, üst seviye yükseltmeler ve özel
                  fırsatlar için kullanılır.
                </p>
              </div>
            </div>
          </div>
        </SwampOrnateCard>

        {/* ================================================================= */}
        {/* 7. GÖREVLER, BAŞARIMLAR VE SANDIKLAR                              */}
        {/* ================================================================= */}
        <SwampOrnateCard testId="guide-section-progression" className="p-3.5 space-y-2.5">
          <div className="flex items-center gap-2">
            <Trophy className="h-4.5 w-4.5 text-[#FDE047] shrink-0" aria-hidden="true" />
            <h3 className="font-display text-sm sm:text-base font-black text-[#FCE7A2]">
              7. Görevler, Başarımlar ve Sandıklar
            </h3>
          </div>
          <p className="text-xs leading-relaxed text-[#E2D9F3]">
            Toplam <strong className="text-[#FCE7A2]">{DAILY_QUEST_TEMPLATES.length}</strong> farklı
            görev şablonundan her gün 3 günlük görev seçilir ve yerel gece yarısında yenilenir.
            Seviye 5, 10, 15 ve 20 dönüm noktalarını tamamladığında ekstra sandık ödülleri
            açılır; oynadıkça kalıcı başarımlar ({ACHIEVEMENT_CATALOG.length} adet) Altın ve Sandık
            kazandırır.
          </p>

          {/* Ödül Sandıkları */}
          <div className="grid grid-cols-3 gap-1.5">
            {CHEST_TYPE_ORDER.map((chestType) => {
              const def = CHEST_DEFINITIONS[chestType];
              return (
                <div
                  key={chestType}
                  className="rounded-xl border border-[#D8B25B]/40 bg-[#121C29] p-2 text-center"
                >
                  <div className="text-[11px] font-black text-[#FCE7A2]">{def.name}</div>
                  <div className="mt-0.5 text-[9.5px] font-semibold text-[#A7C5BE]">
                    {def.subtitle}
                  </div>
                </div>
              );
            })}
          </div>

          {/* Mağaza Sandık Görselleri */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
            {SHOP_CHEST_OFFERS.map((offer) => (
              <div
                key={offer.chestType}
                className="flex items-center gap-2 rounded-xl border border-[#2C4E58] bg-[#0A161D] p-2"
              >
                <div className="h-10 w-10 shrink-0 rounded-lg border border-[#D8B25B]/45 bg-[#12242D] p-1">
                  <ShopChestArt
                    chestType={offer.chestType === 'normal' ? 'gold' : offer.chestType}
                    className="h-full w-full"
                  />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="text-[11.5px] font-extrabold text-[#FCE7A2] truncate">
                    {offer.name}
                  </div>
                  <p className="text-[10px] text-[#A8C8BF] leading-snug line-clamp-2">
                    {offer.subtitle}
                  </p>
                </div>
              </div>
            ))}
          </div>

          {/* Haftalık Ücretsiz Kristal Görevleri */}
          <div className="rounded-xl border border-[#34D399]/35 bg-[#0A1E1E]/90 p-2.5 space-y-1.5">
            <div className="flex items-center gap-1.5 text-[11.5px] font-black text-[#6EE7B7]">
              <Flame className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>Haftalık Ücretsiz Kristal Görevleri ({WEEKLY_CRYSTAL_QUESTS.length})</span>
            </div>
            <div className="space-y-1">
              {WEEKLY_CRYSTAL_QUESTS.map((q) => (
                <div
                  key={q.id}
                  className="flex items-center justify-between gap-2 rounded-lg border border-[#234F46] bg-[#081718] px-2 py-1.5"
                >
                  <div className="min-w-0">
                    <div className="text-[11px] font-extrabold text-[#ECFDF5]">{q.title}</div>
                    <p className="text-[10px] text-[#9DC4BA] leading-snug">{q.description}</p>
                  </div>
                  <span className="inline-flex items-center gap-1 rounded-md border border-[#34D399]/45 bg-[#0B2E26] px-1.5 py-0.5 font-mono-num text-[10px] font-black text-[#6EE7B7] shrink-0">
                    <SwampCrystalIcon className="h-3 w-3" />+{q.crystalReward}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </SwampOrnateCard>

        {/* ================================================================= */}
        {/* 8. ZORLUK SEVİYELERİ (KOLAY → USTA)                               */}
        {/* ================================================================= */}
        <SwampOrnateCard testId="guide-section-difficulties" className="p-3.5 space-y-2.5">
          <div className="flex items-center gap-2">
            <Shield className="h-4.5 w-4.5 text-[#A78BFA] shrink-0" aria-hidden="true" />
            <h3 className="font-display text-sm sm:text-base font-black text-[#FCE7A2]">
              8. Zorluk Seviyeleri (Kolay → Usta)
            </h3>
          </div>
          <p className="text-xs leading-relaxed text-[#DFD5F2]">
            Her zorluk seviyesi hayaletlerin çıkış temposunu, tepki süresini, Boss saldırı hızını
            ve kaçış kotasını değiştirir. Kendi oyun ritmine uygun seviyeyi ana ekrandan veya
            ayarlardan seçebilirsin:
          </p>
          <div className="space-y-1.5">
            {ACTIVE_DIFFICULTY_ORDER.map((diffId) => {
              const prof = DIFFICULTY_PROFILES[diffId];
              return (
                <div
                  key={diffId}
                  data-testid={`guide-difficulty-row-${diffId}`}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#324659] bg-[#0E1A24] px-3 py-2"
                >
                  <div className="min-w-0 flex-1">
                    <span className="text-xs font-black text-[#FCE7A2]">{prof.label}</span>
                    <p className="text-[10.5px] text-[#B7C9D6] leading-snug">
                      {prof.description}
                    </p>
                  </div>
                  <span className="rounded-md border border-[#F59E0B]/45 bg-[#2A1C0E] px-2 py-0.5 font-mono-num text-[10px] font-extrabold text-[#FDE68A] shrink-0">
                    Kota: {prof.maxEscapedGhosts} kaçış
                  </span>
                </div>
              );
            })}
          </div>
        </SwampOrnateCard>
      </div>
    </SwampOrnateModalShell>
  );
}
