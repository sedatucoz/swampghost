import React from 'react';
import { ShieldAlert, WifiOff } from 'lucide-react';
import {
  DIFFICULTY_ORDER,
  DIFFICULTY_PROFILES,
  type DifficultyId,
} from '../game/difficulty';
import type { ProfileAvatarOption } from '../game/profileAvatar';
import type { PlayerProfileData } from '../services/leaderboardService';
import { ProfileAvatarRenderer } from './ProfileAvatarRenderer';
import { ShopGoldCoinIcon, SwampCrystalIcon } from './ShopItemArt';

/** Exact 1:1 Home Screen artwork base & full-width responsive slices */
export const TITLE_SCREEN_HERO_ART_SRC = '/assets/home_new_branded_base.jpg';
export const TITLE_SCREEN_BRANDED_BASE_SRC = '/assets/home_new_branded_base.jpg';
export const TITLE_SCREEN_HERO_CLOSEUP_SRC = '/assets/home_hero_closeup_tall.jpg';
export const TITLE_SCREEN_AMBIENT_BG_SRC = '/assets/home_new_ambient_bg.jpg';
export const TITLE_SCREEN_EXACT_LOGO_SRC = '/assets/swamp_ghost_logo_exact.png';
export const TITLE_SCREEN_SEAMLESS_WIDE_SRC = '/assets/home_new_branded_wide.jpg';
export const TITLE_SCREEN_TOP_WOOD_SRC = '/assets/home_top_wood_bg.jpg';
export const TITLE_SCREEN_TOP_LEFT_SRC = '/assets/home_top_left.png';
export const TITLE_SCREEN_TOP_RIBBON_SRC = '/assets/home_top_ribbon.png';
export const TITLE_SCREEN_TOP_RIGHT_SRC = '/assets/home_top_right.png';
export const TITLE_SCREEN_TOP_RIGHT_CONTROLS_SRC = '/assets/home_top_right_controls.png';
export const TITLE_SCREEN_HERO_WIDE_SRC = '/assets/home_new_hero_wide.jpg';
export const TITLE_SCREEN_LOWER_FRAME_SRC = '/assets/home_lower_frame_compact.png';
export const TITLE_SCREEN_DOCK_CENTER_SRC = '/assets/home_dock_center.jpg';
export const TITLE_SCREEN_DOCK_WIDE_SRC = '/assets/home_dock_wide.jpg';
export const TITLE_SCREEN_SECILDI_BADGE_SRC = '/assets/title_secildi_badge.png';

export interface TitleHomeScreenProps {
  profile: PlayerProfileData;
  crystalBalance?: number;
  playerLevel: number;
  profileAvatar: ProfileAvatarOption;
  selectedDifficulty: DifficultyId;
  activeTitleDifficulty: DifficultyId | null;
  difficultySelectionWarning: string | null;
  muted: boolean;
  offline: boolean;
  pendingCount: number;
  canAccessAdmin: boolean;
  progressionBadgeCount: number;
  ownedChestCount: number;
  dealsBadgeCount?: number;
  shopBadgeCount?: number;
  dailyLoginAvailable: boolean;
  onSelectDifficulty: (diff: DifficultyId) => void;
  onStart: () => void;
  onOpenAvatarCollection: () => void;
  onOpenProfile: () => void;
  onOpenLeaderboard: (diff: DifficultyId) => void;
  onOpenGoldOptions: () => void;
  onOpenCrystalOptions?: () => void;
  onToggleMute: () => void;
  onOpenSettings: () => void;
  onOpenShop: () => void;
  onOpenQuests: () => void;
  onOpenChests: () => void;
  onOpenDeals: () => void;
  onOpenDailyLogin: () => void;
  onOpenTutorialGuide: () => void;
  onOpenAdminPanel?: () => void;
}

interface DifficultyHotspotRect {
  readonly leftPct: number;
  readonly topPct: number;
  readonly widthPct: number;
  readonly heightPct: number;
  readonly centerXPct: number;
}

/**
 * Calibrated 1:1 pixel coordinates inside the Compact Full-Width Lower Wooden Frame (1344x790)
 */
const DIFFICULTY_HOTSPOTS: Readonly<Record<DifficultyId, DifficultyHotspotRect>> = {
  very_easy: {
    leftPct: 7.74,
    topPct: 17.66,
    widthPct: 15.33,
    heightPct: 32.34,
    centerXPct: 15.4,
  },
  easy: {
    leftPct: 24.93,
    topPct: 17.66,
    widthPct: 15.33,
    heightPct: 32.34,
    centerXPct: 32.59,
  },
  normal: {
    leftPct: 42.19,
    topPct: 17.66,
    widthPct: 15.33,
    heightPct: 32.34,
    centerXPct: 49.85,
  },
  hard: {
    leftPct: 59.45,
    topPct: 17.66,
    widthPct: 15.33,
    heightPct: 32.34,
    centerXPct: 67.11,
  },
  master: {
    leftPct: 76.19,
    topPct: 13.12,
    widthPct: 16.07,
    heightPct: 36.88,
    centerXPct: 84.23,
  },
};

function formatCoins(value: number): string {
  return Math.max(0, Math.floor(value)).toLocaleString('tr-TR');
}

export function TitleHomeScreen({
  profile,
  crystalBalance = 0,
  playerLevel,
  profileAvatar,
  selectedDifficulty,
  activeTitleDifficulty,
  difficultySelectionWarning,
  muted,
  offline,
  pendingCount,
  canAccessAdmin,
  progressionBadgeCount,
  ownedChestCount,
  dealsBadgeCount = 0,
  shopBadgeCount = 0,
  dailyLoginAvailable,
  onSelectDifficulty,
  onStart,
  onOpenAvatarCollection,
  onOpenProfile,
  onOpenLeaderboard,
  onOpenGoldOptions,
  onOpenCrystalOptions,
  onToggleMute,
  onOpenSettings,
  onOpenShop,
  onOpenQuests,
  onOpenChests,
  onOpenDeals,
  onOpenDailyLogin,
  onOpenTutorialGuide,
  onOpenAdminPanel,
}: TitleHomeScreenProps) {
  const effectiveDiff = activeTitleDifficulty ?? selectedDifficulty;
  const selectedDiffProfile = DIFFICULTY_PROFILES[effectiveDiff];
  const safePlayerLevel = Math.max(1, Math.floor(playerLevel));
  const selectedHotspot = activeTitleDifficulty
    ? DIFFICULTY_HOTSPOTS[activeTitleDifficulty]
    : null;

  return (
    <div
      data-testid="title-screen-overlay"
      className="pointer-events-auto fixed inset-0 z-20 flex h-dvh w-screen flex-col justify-between overflow-hidden bg-[#061820] text-[#F7F1E1] select-none"
    >
      {/* Pre-blurred lightweight lush dark swamp forest atmosphere behind all layers (0px black sidebars, 0 runtime blur cost) */}
      <img
        src={TITLE_SCREEN_AMBIENT_BG_SRC}
        alt=""
        aria-hidden="true"
        draggable={false}
        decoding="async"
        className="pointer-events-none absolute inset-0 h-full w-full object-cover object-center opacity-80 select-none"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            'radial-gradient(ellipse 90% 80% at 50% 42%, rgba(8, 30, 38, 0.12) 0%, rgba(5, 16, 22, 0.48) 72%, rgba(4, 12, 18, 0.72) 100%)',
        }}
      />

      {/* Safe-area top wood cap for notched displays (0px on standard screens) */}
      <div
        aria-hidden="true"
        className="relative z-30 w-full shrink-0 bg-[#2C1838]"
        style={{ height: 'env(safe-area-inset-top, 0px)' }}
      />

      {/* ================================================================= */}
      {/* FULL-WIDTH UNIFIED HOME SHELL (100% Viewport Width, 0 Side Gaps)  */}
      {/* ================================================================= */}
      <div
        data-testid="title-exact-stage"
        className="swamp-home-stage relative z-10 flex min-h-0 w-full flex-1 flex-col justify-between overflow-hidden"
      >
        {/* Continuous Full-Width Branded Swamp Forest Canvas (100% width on phones, aligned seamlessly to lower frame on desktop) */}
        <div
          aria-hidden="true"
          className="swamp-home-art-canvas pointer-events-none absolute inset-y-0 left-1/2 z-0 -translate-x-1/2 overflow-hidden"
        >
          <img
            src={TITLE_SCREEN_HERO_CLOSEUP_SRC}
            alt="SWAMP GHOST Ana Ekran"
            data-testid="title-exact-backdrop-img"
            draggable={false}
            decoding="async"
            className="pointer-events-none h-full w-full object-cover object-[50%_14%] select-none"
          />
        </div>
        {/* =============================================================== */}
        {/* 1. FULL-WIDTH TOP PLAYER CREST & CONTROLS (0px to 100vw)        */}
        {/* =============================================================== */}
        <header
          data-testid="title-top-bar"
          className="swamp-home-topbar relative z-30 w-full shrink-0"
        >
          {/* Edge-to-edge carved purple wood plank spanning 100% of device width */}
          <img
            src={TITLE_SCREEN_TOP_WOOD_SRC}
            alt=""
            aria-hidden="true"
            draggable={false}
            decoding="async"
            style={{ height: '61.5%' }}
            className="pointer-events-none absolute top-0 left-0 w-full object-fill select-none"
          />

          {/* Left Profile Crest (Avatar + Level + Username + Sıralama) pinned cleanly flush-left */}
          <div
            style={{
              height: '93.9%',
              aspectRatio: '616 / 278',
              containerType: 'inline-size',
            }}
            className="absolute top-0 left-0 z-20"
          >
            <img
              src={TITLE_SCREEN_TOP_LEFT_SRC}
              alt=""
              aria-hidden="true"
              draggable={false}
              decoding="async"
              className="pointer-events-none absolute inset-0 h-full w-full object-fill select-none"
            />

            {/* Selectable Player Profile Ghost Avatar inside the exact top-left crystal orb */}
            <button
              type="button"
              data-testid="open-avatar-collection-btn"
              data-avatar-id={profileAvatar.id}
              data-press-variant="hotspot"
              data-press-action="navigate"
              onClick={onOpenAvatarCollection}
              title={`Profil Hayaleti: ${profileAvatar.name} (Değiştirmek için dokun)`}
              aria-label={`Profil simgesi ${profileAvatar.name}. Koleksiyondan hayalet seçmek için dokun.`}
              style={{
                left: '10.39%',
                top: '22.3%',
                width: '23.38%',
                height: '51.8%',
              }}
              className="absolute z-20 flex items-center justify-center overflow-hidden rounded-full bg-[radial-gradient(circle_at_50%_40%,#1E4B52_0%,#112D37_65%,#0B1924_100%)] cursor-pointer focus:outline-none"
            >
              <ProfileAvatarRenderer
                avatar={profileAvatar}
                className="h-[88%] w-[88%]"
              />
            </button>

            {/* Live Player Level inside the exact bottom-right gold circle on avatar */}
            <span
              data-testid="title-player-level"
              title={`Oyuncu Seviyesi ${safePlayerLevel}`}
              style={{
                left: '31.17%',
                top: '63.67%',
                width: '7.47%',
                height: '16.55%',
                fontSize: '5.3cqw',
              }}
              className="pointer-events-none font-mono-num absolute z-30 flex items-center justify-center font-black leading-none text-[#FFF1B8] drop-shadow-[0_1px_2px_rgba(0,0,0,0.95)]"
            >
              {safePlayerLevel}
            </span>

            {/* Live Player Username inside the exact carved purple nameplate */}
            <button
              type="button"
              data-testid="open-profile-btn"
              data-press-variant="hotspot"
              data-press-action="navigate"
              onClick={onOpenProfile}
              title="Oyuncu profilini aç"
              aria-label={`Oyuncu profili: ${profile.username}`}
              style={{
                left: '39.71%',
                top: '20.9%',
                width: '44.51%',
                height: '20.86%',
              }}
              className="absolute z-20 flex items-center px-[2.2cqw] text-left rounded-md transition hover:bg-white/10 cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#FDE047]"
            >
              <span
                data-testid="title-username"
                style={{ fontSize: '6.4cqw' }}
                className="w-full truncate font-extrabold tracking-tight text-[#FFF7E2] leading-none drop-shadow-[0_1px_2px_rgba(0,0,0,0.9)]"
              >
                {profile.username}
              </span>
            </button>

            {/* Exact Hitbox over painted "🏆 Sıralama" button */}
            <button
              type="button"
              data-testid="open-leaderboard-btn"
              data-press-variant="hotspot"
              data-press-action="navigate"
              onClick={() => onOpenLeaderboard(effectiveDiff)}
              title="Liderlik sıralamasını aç"
              aria-label="Sıralama"
              style={{
                left: '40.26%',
                top: '43.2%',
                width: '42.84%',
                height: '26.62%',
              }}
              className="absolute z-20 rounded-md transition hover:bg-white/10 cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#FDE047]"
            />
          </div>

          {/* Center Hanging "SWAMP GHOST v" Ribbon -> Daily Login Gift */}
          <div
            style={{
              height: '41.2%',
              aspectRatio: '496 / 122',
              bottom: '0%',
              containerType: 'inline-size',
            }}
            className="absolute left-1/2 z-10 -translate-x-1/2"
          >
            <img
              src={TITLE_SCREEN_TOP_RIBBON_SRC}
              alt=""
              aria-hidden="true"
              draggable={false}
              decoding="async"
              className="pointer-events-none absolute inset-0 h-full w-full object-fill select-none"
            />
            <button
              type="button"
              data-testid="open-daily-login-title-btn"
              data-press-variant="hotspot"
              data-press-action="navigate"
              onClick={onOpenDailyLogin}
              title="Günlük Giriş Ödülü"
              aria-label="Günlük Giriş Ödülü"
              style={{
                left: '8%',
                top: '16%',
                width: '84%',
                height: '76%',
              }}
              className="absolute z-20 rounded-md transition hover:bg-white/10 cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#FDE047]"
            >
              {dailyLoginAvailable && (
                <span
                  data-testid="daily-login-badge-dot"
                  style={{ width: '5.5cqw', height: '5.5cqw' }}
                  className="pointer-events-none absolute -top-[1cqw] right-[5cqw] rounded-full bg-[#EF4444] ring-[1.5px] ring-[#FEF08A] shadow-[0_0_8px_#EF4444]"
                  aria-hidden="true"
                />
              )}
            </button>
          </div>

          {/* Right Controls (Gold + Crystal Balances + Sound + Settings) pinned cleanly flush-right */}
          <div className="absolute top-0 right-0 z-20 flex h-full items-start justify-end">
            {/* Ornate Gold & Crystal Balance Strip seated on the carved purple wood bar */}
            <div
              data-testid="title-currency-group"
              style={{ height: '61.5%' }}
              className="flex items-center gap-1 sm:gap-1.5 pr-0.5 sm:pr-1.5"
            >
              {/* Gold Balance -> Opens unified Google Play Packages at Gold section */}
              <button
                type="button"
                data-testid="title-add-coins-btn"
                data-press-action="navigate"
                onClick={onOpenGoldOptions}
                aria-label={`Altın bakiyesi ${formatCoins(profile.totalCoins)}. Altın paketlerini aç.`}
                title="Altın Paketlerini Aç"
                className="flex items-center gap-0.5 sm:gap-1 rounded-full border-[1.5px] border-[#E5B55C] bg-gradient-to-b from-[#442168] via-[#2A1344] to-[#1A0B2B] px-1 sm:px-1.5 py-[2.5px] sm:py-[3.5px] shadow-[0_2px_6px_rgba(0,0,0,0.65),inset_0_1px_0_rgba(255,232,163,0.36)] transition hover:brightness-110 cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#FDE047]"
              >
                <ShopGoldCoinIcon className="h-3.5 w-3.5 sm:h-4 sm:w-4 shrink-0 drop-shadow-[0_1px_2px_rgba(0,0,0,0.9)]" />
                <span
                  data-testid="title-coins"
                  className="font-mono-num text-[10.5px] sm:text-[12px] font-black leading-none text-[#FFF4CC] tabular-nums drop-shadow-[0_1px_2px_rgba(0,0,0,0.95)]"
                >
                  {formatCoins(profile.totalCoins)}
                </span>
                <span
                  aria-hidden="true"
                  className="flex h-3.5 w-3.5 sm:h-4 sm:w-4 shrink-0 items-center justify-center rounded-full border border-[#F5CA68] bg-gradient-to-b from-[#8A3FD4] to-[#521C94] text-[10px] sm:text-[11px] font-black leading-none text-[#FFF2BA] shadow-[0_1px_2px_rgba(0,0,0,0.75)]"
                >
                  +
                </span>
              </button>

              {/* Crystal Balance -> Opens the SAME Google Play Packages auto-scrolled to Crystal section */}
              <button
                type="button"
                data-testid="title-add-crystals-btn"
                data-press-action="navigate"
                onClick={() => (onOpenCrystalOptions ?? onOpenGoldOptions)()}
                aria-label={`Kristal bakiyesi ${formatCoins(crystalBalance)}. Kristal paketlerini aç.`}
                title="Kristal Paketlerini Aç"
                className="flex items-center gap-0.5 sm:gap-1 rounded-full border-[1.5px] border-[#6EE7B7]/85 bg-gradient-to-b from-[#2B1F54] via-[#1B1740] to-[#11132E] px-1 sm:px-1.5 py-[2.5px] sm:py-[3.5px] shadow-[0_2px_6px_rgba(0,0,0,0.65),inset_0_1px_0_rgba(167,243,208,0.34)] transition hover:brightness-110 cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#6EE7B7]"
              >
                <SwampCrystalIcon className="h-3.5 w-3.5 sm:h-4 sm:w-4 shrink-0 drop-shadow-[0_1px_2px_rgba(0,0,0,0.9)]" />
                <span
                  data-testid="title-crystals"
                  className="font-mono-num text-[10.5px] sm:text-[12px] font-black leading-none text-[#D1FAE5] tabular-nums drop-shadow-[0_1px_2px_rgba(0,0,0,0.95)]"
                >
                  {formatCoins(crystalBalance)}
                </span>
                <span
                  aria-hidden="true"
                  className="flex h-3.5 w-3.5 sm:h-4 sm:w-4 shrink-0 items-center justify-center rounded-full border border-[#6EE7B7] bg-gradient-to-b from-[#16A394] to-[#0D5F66] text-[10px] sm:text-[11px] font-black leading-none text-[#ECFEFF] shadow-[0_1px_2px_rgba(0,0,0,0.75)]"
                >
                  +
                </span>
              </button>
            </div>

            {/* Painted Sound & Settings Medallions flush-right */}
            <div
              style={{
                height: '79.7%',
                aspectRatio: '332 / 236',
                containerType: 'inline-size',
              }}
              className="relative shrink-0"
            >
              <img
                src={TITLE_SCREEN_TOP_RIGHT_CONTROLS_SRC}
                alt=""
                aria-hidden="true"
                draggable={false}
                decoding="async"
                className="pointer-events-none absolute inset-0 h-full w-full object-fill select-none"
              />

              {/* Exact Hitbox over painted Sound Medallion (instant toggle — zero 1s delay) */}
              <button
                type="button"
                data-testid="title-mute-btn"
                data-press-variant="hotspot"
                data-press-action="instant"
                onClick={onToggleMute}
                aria-label={muted ? 'Sesi aç' : 'Sesi kapat'}
                title={muted ? 'Sesi aç' : 'Sesi kapat'}
                style={{
                  left: '2.5%',
                  top: '9.3%',
                  width: '41.5%',
                  height: '58.5%',
                }}
                className="absolute z-20 flex items-center justify-center rounded-full transition hover:bg-white/10 cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#FDE047]"
              >
                {muted && (
                  <svg
                    viewBox="0 0 40 40"
                    className="h-[74%] w-[74%] drop-shadow-[0_1px_3px_rgba(0,0,0,0.9)]"
                    fill="none"
                    aria-hidden="true"
                  >
                    <line
                      x1="7"
                      y1="7"
                      x2="33"
                      y2="33"
                      stroke="#EF4444"
                      strokeWidth="4.2"
                      strokeLinecap="round"
                    />
                    <line
                      x1="7"
                      y1="7"
                      x2="33"
                      y2="33"
                      stroke="#FEE2E2"
                      strokeWidth="1.4"
                      strokeLinecap="round"
                    />
                  </svg>
                )}
              </button>

              {/* Exact Hitbox over painted Settings Medallion */}
              <button
                type="button"
                data-testid="open-settings-title-btn"
                data-press-variant="hotspot"
                data-press-action="navigate"
                onClick={onOpenSettings}
                aria-label="Ayarlar"
                title="Ayarlar"
                style={{
                  left: '49%',
                  top: '7.6%',
                  width: '42%',
                  height: '61%',
                }}
                className="absolute z-20 rounded-full transition hover:bg-white/10 cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#FDE047]"
              />
            </div>
          </div>
        </header>

        {/* =============================================================== */}
        {/* 2. OPEN HERO VIEWPORT WINDOW (Logo + All Ghosts + Cloaked Hero) */}
        {/* =============================================================== */}
        <div
          data-testid="title-hero-band"
          className="relative z-10 min-h-0 w-full flex-1 overflow-hidden"
        >
          {/* Subtle Offline or Admin indicators ONLY when active (zero clutter during normal play) */}
          {(offline || pendingCount > 0) && (
            <div
              style={{ left: '3%', top: '12%' }}
              className="absolute z-30 inline-flex items-center gap-1 rounded-full border border-[#D4A44A]/65 bg-[#1B1028]/90 px-2.5 py-1 text-[11px] font-bold text-[#F5D07B] shadow"
            >
              <WifiOff className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{offline ? 'Çevrimdışı' : `${pendingCount} bekliyor`}</span>
            </div>
          )}

          {canAccessAdmin && onOpenAdminPanel && (
            <button
              type="button"
              data-testid="open-admin-panel-btn"
              data-press-action="navigate"
              onClick={onOpenAdminPanel}
              title="Yönetici Test Paneli"
              style={{ right: '3%', top: '12%' }}
              className="absolute z-30 inline-flex items-center gap-1 rounded-full border border-[#F59E0B]/80 bg-[#2E1645]/90 px-2.5 py-1 text-[11px] font-extrabold text-[#FDE68A] shadow hover:brightness-115 cursor-pointer"
            >
              <ShieldAlert className="h-3.5 w-3.5 text-[#FBBF24]" aria-hidden="true" />
              <span>Admin</span>
            </button>
          )}
        </div>

        {/* =============================================================== */}
        {/* 3. LOWER DIFFICULTY, PARCHMENT & START FRAME (Full-Width Phone) */}
        {/* =============================================================== */}
        <section
          data-testid="title-lower-panel"
          className="swamp-home-lower relative z-20 mx-auto shrink-0"
        >
          <img
            src={TITLE_SCREEN_LOWER_FRAME_SRC}
            alt=""
            aria-hidden="true"
            draggable={false}
            decoding="async"
            className="pointer-events-none absolute inset-0 h-full w-full object-fill select-none"
          />

          {/* 5 DIFFICULTY MEDALLIONS (Instant selection — crisp press feel, zero 1s delay) */}
          <div
            role="radiogroup"
            aria-label="Zorluk seviyesi seçimi"
            className="contents"
          >
            {DIFFICULTY_ORDER.map((diffId) => {
              const prof = DIFFICULTY_PROFILES[diffId];
              const rect = DIFFICULTY_HOTSPOTS[diffId];
              const isSelected = activeTitleDifficulty === diffId;

              return (
                <button
                  key={diffId}
                  type="button"
                  role="radio"
                  aria-checked={isSelected}
                  aria-label={`${prof.label} zorluk seviyesi — ${prof.description}`}
                  data-testid={`difficulty-btn-${diffId}`}
                  data-press-variant="hotspot"
                  data-press-action="instant"
                  onClick={() => onSelectDifficulty(diffId)}
                  style={{
                    left: `${rect.leftPct}%`,
                    top: `${rect.topPct}%`,
                    width: `${rect.widthPct}%`,
                    height: `${rect.heightPct}%`,
                  }}
                  className={`absolute z-20 rounded-[26%] transition-all cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#FDE047] ${
                    isSelected
                      ? diffId === 'master'
                        ? 'ring-2 ring-[#FEF08A]/75 shadow-[0_0_22px_rgba(250,204,21,0.5)]'
                        : 'ring-[2.5px] ring-[#FDE047] bg-[#FACC15]/10 shadow-[0_0_24px_rgba(250,204,21,0.65),inset_0_0_16px_rgba(254,240,138,0.28)]'
                      : 'hover:bg-white/10'
                  }`}
                />
              );
            })}
          </div>

          {/* Authentic Hanging Golden "SEÇİLDİ" Ribbon positioned directly beneath active difficulty */}
          {activeTitleDifficulty && selectedHotspot && (
            <img
              src={TITLE_SCREEN_SECILDI_BADGE_SRC}
              alt="SEÇİLDİ"
              data-testid={`difficulty-selected-badge-${activeTitleDifficulty}`}
              draggable={false}
              style={{
                left: `${selectedHotspot.centerXPct}%`,
                top: '47.5%',
                width: '11.6%',
                height: '10.2%',
              }}
              className="pointer-events-none absolute z-30 -translate-x-1/2 object-contain drop-shadow-[0_4px_8px_rgba(0,0,0,0.75)] select-none"
            />
          )}

          {/* ROLLED ANTIQUE PARCHMENT DESCRIPTION (Live Difficulty Text) */}
          <div
            data-testid="selected-difficulty-description"
            style={{
              left: '14.58%',
              top: '54.4%',
              width: '71.13%',
              height: '11.8%',
            }}
            className="pointer-events-none absolute z-20 flex items-center justify-center px-[2.4cqw] text-center"
          >
            {difficultySelectionWarning ? (
              <p
                data-testid="difficulty-required-warning"
                role="alert"
                style={{ fontSize: '2.75cqw' }}
                className="font-black leading-[1.15] text-[#991B1B]"
              >
                {difficultySelectionWarning}
              </p>
            ) : (
              <p
                style={{ fontSize: '2.75cqw' }}
                className="font-extrabold leading-[1.16] text-[#2C190B] line-clamp-2"
              >
                {selectedDiffProfile.description}
              </p>
            )}
          </div>

          {/* START CTA BUTTON (0.4s navigation transition when difficulty selected) */}
          <button
            type="button"
            data-start="true"
            data-testid="start-game-btn"
            data-press-variant="hotspot"
            data-press-action={activeTitleDifficulty ? 'navigate' : 'instant'}
            onClick={onStart}
            aria-label={
              activeTitleDifficulty
                ? `Başlat (${selectedDiffProfile.label})`
                : 'Zorluk seçin ve başlatın'
            }
            style={{
              left: '17.11%',
              top: '70.2%',
              width: '65.85%',
              height: '28.4%',
            }}
            className="group absolute z-20 rounded-full cursor-pointer focus:outline-none"
          >
            <span
              style={{
                left: '35.2%',
                top: '31.5%',
                width: '54.2%',
                height: '38%',
                fontSize: activeTitleDifficulty ? '3.95cqw' : '3.75cqw',
              }}
              className="pointer-events-none font-display absolute flex items-center justify-center whitespace-nowrap font-black uppercase tracking-[0.03em] text-[#FCE9AC] drop-shadow-[0_2px_4px_rgba(16,5,32,0.96)]"
            >
              {activeTitleDifficulty
                ? `BAŞLAT (${selectedDiffProfile.label.toUpperCase()})`
                : 'ZORLUK SEÇİN'}
            </span>
          </button>
        </section>

        {/* =============================================================== */}
        {/* 4. FULL-WIDTH BOTTOM 5-BUTTON DOCK (0px to 100vw)               */}
        {/* =============================================================== */}
        <footer
          data-testid="title-bottom-dock"
          className="swamp-home-dock relative z-30 flex w-full shrink-0 items-center justify-center overflow-hidden bg-[#180D1D]"
        >
          {/* Seamless continuous mossy wood dock rail spanning 100% width behind the 5 buttons */}
          <img
            src={TITLE_SCREEN_DOCK_WIDE_SRC}
            alt=""
            aria-hidden="true"
            draggable={false}
            decoding="async"
            className="pointer-events-none absolute inset-0 h-full w-full object-cover object-center opacity-75 blur-[4px] select-none"
          />

          {/* Proportional 1344x232 dock interactive rail filling 100% width on phones */}
          <nav
            aria-label="Ana menü kısayolları"
            className="swamp-home-dock-inner relative z-10 h-full shrink-0"
          >
            <img
              src={TITLE_SCREEN_DOCK_CENTER_SRC}
              alt=""
              aria-hidden="true"
              draggable={false}
              decoding="async"
              className="pointer-events-none absolute inset-0 h-full w-full object-fill select-none"
            />

            {/* 1. Hayalet Dükkânı */}
            <button
              type="button"
              data-testid="open-shop-title-btn"
              data-press-variant="hotspot"
              data-press-action="navigate"
              onClick={onOpenShop}
              title="Hayalet Dükkânı"
              aria-label="Hayalet Dükkânı"
              style={{
                left: '1.12%',
                top: '8.23%',
                width: '32.51%',
                height: '89.7%',
              }}
              className="absolute z-20 rounded-2xl cursor-pointer focus:outline-none"
            >
              {shopBadgeCount > 0 && (
                <span
                  data-testid="title-shop-badge"
                  style={{
                    right: '4%',
                    top: '5%',
                    minWidth: '5.1cqw',
                    height: '5.1cqw',
                    fontSize: '2.9cqw',
                  }}
                  className="font-mono-num pointer-events-none absolute flex items-center justify-center rounded-full border-[1.6px] border-[#D1FAE5] bg-gradient-to-b from-[#10B981] to-[#047857] px-[1cqw] font-black leading-none text-white shadow-[0_2px_6px_rgba(0,0,0,0.78)]"
                >
                  {shopBadgeCount > 99 ? '99+' : shopBadgeCount}
                </span>
              )}
            </button>

            {/* 2. Görevler (ONLY completed & unclaimed daily quests) */}
            <button
              type="button"
              data-testid="open-progression-title-btn"
              data-press-variant="hotspot"
              data-press-action="navigate"
              onClick={onOpenQuests}
              title="Görevler"
              aria-label="Görevler"
              style={{
                left: '34.08%',
                top: '8.23%',
                width: '15.77%',
                height: '89.7%',
              }}
              className="absolute z-20 rounded-xl cursor-pointer focus:outline-none"
            >
              {progressionBadgeCount > 0 && (
                <span
                  data-testid="title-progression-badge"
                  style={{
                    right: '8%',
                    top: '5%',
                    minWidth: '5.1cqw',
                    height: '5.1cqw',
                    fontSize: '2.9cqw',
                  }}
                  className="font-mono-num pointer-events-none absolute flex items-center justify-center rounded-full border-[1.6px] border-[#FEE2E2] bg-gradient-to-b from-[#EF4444] to-[#B91C1C] px-[1cqw] font-black leading-none text-white shadow-[0_2px_6px_rgba(0,0,0,0.78)]"
                >
                  {progressionBadgeCount > 99 ? '99+' : progressionBadgeCount}
                </span>
              )}
            </button>

            {/* 3. Sandıklar (ONLY unopened chests) */}
            <button
              type="button"
              data-testid="open-chests-title-btn"
              data-press-variant="hotspot"
              data-press-action="navigate"
              onClick={onOpenChests}
              title="Sandıklar"
              aria-label="Sandıklar"
              style={{
                left: '50.3%',
                top: '8.23%',
                width: '15.18%',
                height: '89.7%',
              }}
              className="absolute z-20 rounded-xl cursor-pointer focus:outline-none"
            >
              {ownedChestCount > 0 && (
                <span
                  data-testid="title-chests-badge"
                  style={{
                    right: '8%',
                    top: '5%',
                    minWidth: '5.1cqw',
                    height: '5.1cqw',
                    fontSize: '2.9cqw',
                  }}
                  className="font-mono-num pointer-events-none absolute flex items-center justify-center rounded-full border-[1.6px] border-[#FEF08A] bg-gradient-to-b from-[#F59E0B] to-[#B45309] px-[1cqw] font-black leading-none text-[#1A0D02] shadow-[0_2px_6px_rgba(0,0,0,0.78)]"
                >
                  {ownedChestCount > 99 ? '99+' : ownedChestCount}
                </span>
              )}
            </button>

            {/* 4. Fırsatlar (ONLY valid unclaimed deal notifications) */}
            <button
              type="button"
              data-testid="open-deals-title-btn"
              data-press-variant="hotspot"
              data-press-action="navigate"
              onClick={onOpenDeals}
              title="Günlük Fırsatlar ve İndirimler"
              aria-label="Fırsatlar"
              style={{
                left: '65.92%',
                top: '8.23%',
                width: '15.48%',
                height: '89.7%',
              }}
              className="absolute z-20 rounded-xl cursor-pointer focus:outline-none"
            >
              {dealsBadgeCount > 0 && (
                <span
                  data-testid="title-deals-badge"
                  style={{
                    right: '8%',
                    top: '5%',
                    minWidth: '5.1cqw',
                    height: '5.1cqw',
                    fontSize: '2.9cqw',
                  }}
                  className="font-mono-num pointer-events-none absolute flex items-center justify-center rounded-full border-[1.6px] border-[#FEF08A] bg-gradient-to-b from-[#EF4444] to-[#B91C1C] px-[1cqw] font-black leading-none text-white shadow-[0_2px_6px_rgba(0,0,0,0.78)]"
                >
                  {dealsBadgeCount > 99 ? '99+' : dealsBadgeCount}
                </span>
              )}
            </button>

            {/* 5. Yardım / Oynanış Rehberi (never displays a notification badge) */}
            <button
              type="button"
              data-testid="open-tutorial-guide-title-btn"
              data-press-variant="hotspot"
              data-press-action="navigate"
              onClick={onOpenTutorialGuide}
              title="Oynanış Rehberi"
              aria-label="Oynanış Rehberi"
              style={{
                left: '81.85%',
                top: '8.23%',
                width: '17.26%',
                height: '89.7%',
              }}
              className="absolute z-20 rounded-full cursor-pointer focus:outline-none"
            />
          </nav>
        </footer>
      </div>

      {/* Safe-area bottom dock cap for gesture-bar displays (0px on standard screens) */}
      <div
        aria-hidden="true"
        className="relative z-30 w-full shrink-0 bg-[#180D1D]"
        style={{ height: 'env(safe-area-inset-bottom, 0px)' }}
      />
    </div>
  );
}
