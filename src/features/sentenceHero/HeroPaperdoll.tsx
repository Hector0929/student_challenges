import React, { useMemo } from 'react';
import { DEFAULT_AVATAR, normalizeAvatar, renderAvatarSvg } from '../avatar/avatarParts';
import { ACCESSORIES, ARMORS, WEAPONS } from './rpgMath';
import type { AccessoryId, ArmorId, WeaponId } from './types';

interface HeroPaperdollProps {
  avatarProfile: { avatar_url?: string | null; avatar_config?: unknown } | null | undefined;
  weaponId: WeaponId;
  armorId: ArmorId;
  accessoryId: AccessoryId;
  className?: string;
}

const ARMOR_AURA: Record<ArmorId, string> = {
  cloth_tunic: '',
  knight_mail: 'drop-shadow-[0_0_8px_rgba(148,163,184,0.8)]',
  star_cloak: 'drop-shadow-[0_0_10px_rgba(99,102,241,0.85)]',
  dragon_plate: 'drop-shadow-[0_0_12px_rgba(249,115,22,0.9)]',
};

/**
 * 穿戴裝備的主角全身紙娃娃：
 * 底層使用孩子房間的去背全身 SVG，依武器、防具、飾品疊加視覺裝備與光環。
 */
export const HeroPaperdoll: React.FC<HeroPaperdollProps> = ({
  avatarProfile,
  weaponId,
  armorId,
  accessoryId,
  className = 'w-24 h-24',
}) => {
  const fullBodySvg = useMemo(() => {
    const config = normalizeAvatar(avatarProfile?.avatar_config) ?? DEFAULT_AVATAR;
    return renderAvatarSvg(config, { background: false, frame: { x: -40, y: -76, size: 80 } });
  }, [avatarProfile?.avatar_config]);

  const weapon = WEAPONS[weaponId] ?? WEAPONS.wooden_sword;
  const armor = ARMORS[armorId] ?? ARMORS.cloth_tunic;
  const accessory = ACCESSORIES[accessoryId] ?? ACCESSORIES.none;

  return (
    <div className={`relative inline-flex items-center justify-center ${className}`}>
      {/* 防具光環與全身角色 */}
      <div
        className={`w-full h-full ${ARMOR_AURA[armorId]}`}
        dangerouslySetInnerHTML={{ __html: fullBodySvg }}
      />

      {/* 頭頂飾品 */}
      {accessory.id !== 'none' && (
        <span
          className="absolute -top-2 left-1/2 -translate-x-1/2 text-lg sm:text-xl drop-shadow pointer-events-none"
          title={accessory.name}
          aria-hidden="true"
        >
          {accessory.icon}
        </span>
      )}

      {/* 胸口防具徽章 */}
      {armor.id !== 'cloth_tunic' && (
        <span
          className="absolute left-0 bottom-5 text-base sm:text-lg drop-shadow pointer-events-none"
          title={armor.name}
          aria-hidden="true"
        >
          {armor.icon}
        </span>
      )}

      {/* 手持武器 */}
      <span
        className="absolute -right-1 bottom-4 text-xl sm:text-2xl drop-shadow pointer-events-none"
        title={weapon.name}
        aria-hidden="true"
      >
        {weapon.icon}
      </span>
    </div>
  );
};
