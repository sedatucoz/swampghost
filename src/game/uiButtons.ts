import { resolvePublicAssetUrl } from './cinematicMedia';

export type SwampButtonAssetId =
  | 'button_primary_large'
  | 'button_primary_large_pressed'
  | 'button_primary_medium'
  | 'button_primary_medium_pressed'
  | 'button_primary_small'
  | 'button_primary_small_pressed'
  | 'button_primary_mini'
  | 'button_primary_mini_pressed'
  | 'button_icon_back'
  | 'button_icon_close'
  | 'button_icon_round'
  | 'button_icon_round_pressed'
  | 'button_icon_square'
  | 'button_icon_square_pressed'
  | 'button_tab_active'
  | 'button_tab_inactive'
  | 'button_tab_small_active'
  | 'button_tab_small_inactive'
  | 'button_action_buy'
  | 'button_action_reward'
  | 'button_action_equip'
  | 'button_action_detail'
  | 'button_action_confirm'
  | 'button_action_cancel'
  | 'button_state_locked'
  | 'button_state_disabled';

export interface SwampButtonAssetSpec {
  readonly id: SwampButtonAssetId;
  readonly relativePath: string;
  readonly width: number;
  readonly height: number;
  readonly hasEmbeddedLeftIcon: boolean;
}

export const SWAMP_BUTTON_ATLAS_RELATIVE_PATH = 'assets/ui/buttons/buttons_atlas.png';
export const SWAMP_BUTTON_MANIFEST_RELATIVE_PATH = 'assets/ui/buttons/buttons_atlas.json';

export const SWAMP_BUTTON_ASSETS: Readonly<Record<SwampButtonAssetId, SwampButtonAssetSpec>> =
  Object.freeze({
    button_primary_large: Object.freeze({
      id: 'button_primary_large',
      relativePath: 'assets/ui/buttons/button_primary_large.png',
      width: 290,
      height: 104,
      hasEmbeddedLeftIcon: false,
    }),
    button_primary_large_pressed: Object.freeze({
      id: 'button_primary_large_pressed',
      relativePath: 'assets/ui/buttons/button_primary_large_pressed.png',
      width: 290,
      height: 104,
      hasEmbeddedLeftIcon: false,
    }),
    button_primary_medium: Object.freeze({
      id: 'button_primary_medium',
      relativePath: 'assets/ui/buttons/button_primary_medium.png',
      width: 240,
      height: 84,
      hasEmbeddedLeftIcon: false,
    }),
    button_primary_medium_pressed: Object.freeze({
      id: 'button_primary_medium_pressed',
      relativePath: 'assets/ui/buttons/button_primary_medium_pressed.png',
      width: 240,
      height: 84,
      hasEmbeddedLeftIcon: false,
    }),
    button_primary_small: Object.freeze({
      id: 'button_primary_small',
      relativePath: 'assets/ui/buttons/button_primary_small.png',
      width: 180,
      height: 64,
      hasEmbeddedLeftIcon: false,
    }),
    button_primary_small_pressed: Object.freeze({
      id: 'button_primary_small_pressed',
      relativePath: 'assets/ui/buttons/button_primary_small_pressed.png',
      width: 180,
      height: 64,
      hasEmbeddedLeftIcon: false,
    }),
    button_primary_mini: Object.freeze({
      id: 'button_primary_mini',
      relativePath: 'assets/ui/buttons/button_primary_mini.png',
      width: 136,
      height: 48,
      hasEmbeddedLeftIcon: false,
    }),
    button_primary_mini_pressed: Object.freeze({
      id: 'button_primary_mini_pressed',
      relativePath: 'assets/ui/buttons/button_primary_mini_pressed.png',
      width: 136,
      height: 48,
      hasEmbeddedLeftIcon: false,
    }),
    button_icon_back: Object.freeze({
      id: 'button_icon_back',
      relativePath: 'assets/ui/buttons/button_icon_back.png',
      width: 56,
      height: 56,
      hasEmbeddedLeftIcon: false,
    }),
    button_icon_close: Object.freeze({
      id: 'button_icon_close',
      relativePath: 'assets/ui/buttons/button_icon_close.png',
      width: 48,
      height: 48,
      hasEmbeddedLeftIcon: false,
    }),
    button_icon_round: Object.freeze({
      id: 'button_icon_round',
      relativePath: 'assets/ui/buttons/button_icon_round.png',
      width: 56,
      height: 56,
      hasEmbeddedLeftIcon: false,
    }),
    button_icon_round_pressed: Object.freeze({
      id: 'button_icon_round_pressed',
      relativePath: 'assets/ui/buttons/button_icon_round_pressed.png',
      width: 56,
      height: 56,
      hasEmbeddedLeftIcon: false,
    }),
    button_icon_square: Object.freeze({
      id: 'button_icon_square',
      relativePath: 'assets/ui/buttons/button_icon_square.png',
      width: 56,
      height: 56,
      hasEmbeddedLeftIcon: false,
    }),
    button_icon_square_pressed: Object.freeze({
      id: 'button_icon_square_pressed',
      relativePath: 'assets/ui/buttons/button_icon_square_pressed.png',
      width: 56,
      height: 56,
      hasEmbeddedLeftIcon: false,
    }),
    button_tab_active: Object.freeze({
      id: 'button_tab_active',
      relativePath: 'assets/ui/buttons/button_tab_active.png',
      width: 150,
      height: 56,
      hasEmbeddedLeftIcon: false,
    }),
    button_tab_inactive: Object.freeze({
      id: 'button_tab_inactive',
      relativePath: 'assets/ui/buttons/button_tab_inactive.png',
      width: 150,
      height: 56,
      hasEmbeddedLeftIcon: false,
    }),
    button_tab_small_active: Object.freeze({
      id: 'button_tab_small_active',
      relativePath: 'assets/ui/buttons/button_tab_small_active.png',
      width: 110,
      height: 44,
      hasEmbeddedLeftIcon: false,
    }),
    button_tab_small_inactive: Object.freeze({
      id: 'button_tab_small_inactive',
      relativePath: 'assets/ui/buttons/button_tab_small_inactive.png',
      width: 110,
      height: 44,
      hasEmbeddedLeftIcon: false,
    }),
    button_action_buy: Object.freeze({
      id: 'button_action_buy',
      relativePath: 'assets/ui/buttons/button_action_buy.png',
      width: 240,
      height: 84,
      hasEmbeddedLeftIcon: true,
    }),
    button_action_reward: Object.freeze({
      id: 'button_action_reward',
      relativePath: 'assets/ui/buttons/button_action_reward.png',
      width: 240,
      height: 84,
      hasEmbeddedLeftIcon: true,
    }),
    button_action_equip: Object.freeze({
      id: 'button_action_equip',
      relativePath: 'assets/ui/buttons/button_action_equip.png',
      width: 240,
      height: 84,
      hasEmbeddedLeftIcon: true,
    }),
    button_action_detail: Object.freeze({
      id: 'button_action_detail',
      relativePath: 'assets/ui/buttons/button_action_detail.png',
      width: 240,
      height: 84,
      hasEmbeddedLeftIcon: true,
    }),
    button_action_confirm: Object.freeze({
      id: 'button_action_confirm',
      relativePath: 'assets/ui/buttons/button_action_confirm.png',
      width: 240,
      height: 84,
      hasEmbeddedLeftIcon: true,
    }),
    button_action_cancel: Object.freeze({
      id: 'button_action_cancel',
      relativePath: 'assets/ui/buttons/button_action_cancel.png',
      width: 240,
      height: 84,
      hasEmbeddedLeftIcon: true,
    }),
    button_state_locked: Object.freeze({
      id: 'button_state_locked',
      relativePath: 'assets/ui/buttons/button_state_locked.png',
      width: 240,
      height: 84,
      hasEmbeddedLeftIcon: false,
    }),
    button_state_disabled: Object.freeze({
      id: 'button_state_disabled',
      relativePath: 'assets/ui/buttons/button_state_disabled.png',
      width: 240,
      height: 84,
      hasEmbeddedLeftIcon: false,
    }),
  });

export type SwampCapsuleVariant =
  | 'large'
  | 'medium'
  | 'small'
  | 'mini'
  | 'buy'
  | 'reward'
  | 'equip'
  | 'detail'
  | 'confirm'
  | 'cancel';

export type SwampIconVariant = 'back' | 'close' | 'round' | 'square';

export function resolveSwampCapsuleAssetId(
  variant: SwampCapsuleVariant,
  opts: { pressed?: boolean; locked?: boolean; disabled?: boolean } = {}
): SwampButtonAssetId {
  if (opts.locked) return 'button_state_locked';
  if (opts.disabled) return 'button_state_disabled';

  switch (variant) {
    case 'large':
      return opts.pressed ? 'button_primary_large_pressed' : 'button_primary_large';
    case 'medium':
      return opts.pressed ? 'button_primary_medium_pressed' : 'button_primary_medium';
    case 'small':
      return opts.pressed ? 'button_primary_small_pressed' : 'button_primary_small';
    case 'mini':
      return opts.pressed ? 'button_primary_mini_pressed' : 'button_primary_mini';
    case 'buy':
      return 'button_action_buy';
    case 'reward':
      return 'button_action_reward';
    case 'equip':
      return 'button_action_equip';
    case 'detail':
      return 'button_action_detail';
    case 'confirm':
      return 'button_action_confirm';
    case 'cancel':
      return 'button_action_cancel';
  }
}

export function resolveSwampIconAssetId(
  variant: SwampIconVariant,
  pressed = false
): SwampButtonAssetId {
  switch (variant) {
    case 'back':
      return 'button_icon_back';
    case 'close':
      return 'button_icon_close';
    case 'round':
      return pressed ? 'button_icon_round_pressed' : 'button_icon_round';
    case 'square':
      return pressed ? 'button_icon_square_pressed' : 'button_icon_square';
  }
}

export function resolveSwampTabAssetId(
  active: boolean,
  size: 'normal' | 'small' = 'normal'
): SwampButtonAssetId {
  if (size === 'small') {
    return active ? 'button_tab_small_active' : 'button_tab_small_inactive';
  }
  return active ? 'button_tab_active' : 'button_tab_inactive';
}

export function getSwampButtonAssetUrl(id: SwampButtonAssetId, baseUrl?: string): string {
  return resolvePublicAssetUrl(SWAMP_BUTTON_ASSETS[id].relativePath, baseUrl);
}
