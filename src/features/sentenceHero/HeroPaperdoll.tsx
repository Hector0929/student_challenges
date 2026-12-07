import React, { useMemo } from 'react';
import { DEFAULT_AVATAR, normalizeAvatar, renderAvatarSvg } from '../avatar/avatarParts';
import type { AccessoryId, ArmorId, WeaponId } from './types';

interface HeroPaperdollProps {
  avatarProfile: { avatar_url?: string | null; avatar_config?: unknown } | null | undefined;
  weaponId: WeaponId;
  armorId: ArmorId;
  accessoryId: AccessoryId;
  className?: string;
}

/**
 * 穿戴裝備的主角全身紙娃娃：
 * 依照 avatarParts.ts 的全身座標（頭 cx:100,cy:54；胸甲 x:74..126,y:82..138；右手 x:138,y:135），
 * 直接把防具（胸甲/護肩/斗篷）、頭飾（頭帶/寶石/王冠）與武器畫在主角身上！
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
    // 不傳 frame 讓底層 SVG 以 width:100%;height:100% 填滿容器，與外層裝備 SVG 的 viewBox="0 0 200 200" 精準對齊
    return renderAvatarSvg(config, { background: false });
  }, [avatarProfile?.avatar_config]);

  return (
    <div className={`relative inline-flex items-center justify-center ${className}`}>
      {/* 底層：孩子房間的去背全身造型 */}
      <div className="w-full h-full" dangerouslySetInnerHTML={{ __html: fullBodySvg }} />

      {/* 疊層：對齊 viewBox 0..200 繪製防具、飾品與手持武器 */}
      <svg
        viewBox="0 0 200 200"
        className="absolute inset-0 w-full h-full pointer-events-none overflow-visible"
        aria-hidden="true"
      >
        {/* 1. 防具層（穿在身體軀幹與雙肩上） */}
        {armorId === 'knight_mail' && (
          <g>
            {/* 騎士銀色護肩 */}
            <ellipse cx="69" cy="94" rx="12" ry="9" fill="#CBD5E1" stroke="#475569" strokeWidth="2.5" />
            <ellipse cx="131" cy="94" rx="12" ry="9" fill="#CBD5E1" stroke="#475569" strokeWidth="2.5" />
            {/* 鋼鐵胸甲 */}
            <polygon points="75,85 125,85 123,134 100,141 77,134" fill="#CBD5E1" stroke="#475569" strokeWidth="2.5" />
            <polygon points="84,92 116,92 113,124 100,130 87,124" fill="#94A3B8" />
            {/* 腰帶 */}
            <rect x="76" y="128" width="48" height="7" rx="2" fill="#334155" />
            <rect x="95" y="127" width="10" height="9" rx="1.5" fill="#FACC15" />
          </g>
        )}

        {armorId === 'star_cloak' && (
          <g>
            {/* 星光法師披風（覆蓋雙肩與前襟） */}
            <polygon points="73,83 100,92 84,155 54,147 61,102" fill="#4338CA" stroke="#1E1B4B" strokeWidth="2" />
            <polygon points="127,83 100,92 116,155 146,147 139,102" fill="#3730A3" stroke="#1E1B4B" strokeWidth="2" />
            <circle cx="71" cy="126" r="2.5" fill="#FDE047" />
            <circle cx="129" cy="122" r="2.5" fill="#FDE047" />
            {/* 領口金星扣 */}
            <polygon points="100,84 103,90 109,90 104,94 106,100 100,96 94,100 96,94 91,90 97,90" fill="#FACC15" />
          </g>
        )}

        {armorId === 'dragon_plate' && (
          <g>
            {/* 龍鱗金紅護肩 */}
            <polygon points="56,95 75,82 78,101 60,104" fill="#DC2626" stroke="#F59E0B" strokeWidth="2.5" />
            <polygon points="144,95 125,82 122,101 140,104" fill="#DC2626" stroke="#F59E0B" strokeWidth="2.5" />
            {/* 赤紅龍鱗胸甲 */}
            <polygon points="75,85 125,85 123,135 100,142 77,135" fill="#B91C1C" stroke="#7F1D1D" strokeWidth="2.5" />
            <polygon points="86,93 114,93 111,123 100,131 89,123" fill="#F59E0B" />
            <polygon points="100,97 107,110 100,121 93,110" fill="#FEF08A" />
          </g>
        )}

        {/* 2. 飾品層（戴在額頭／胸口／頭頂） */}
        {accessoryId === 'scout_headband' && (
          <g>
            <path d="M69 32 Q100 25 131 32 L130 39 Q100 32 70 39 Z" fill="#10B981" stroke="#065F46" strokeWidth="2" />
            <path d="M129 33 L143 28 L139 37 Z" fill="#059669" />
          </g>
        )}

        {accessoryId === 'wisdom_charm' && (
          <g>
            <circle cx="100" cy="108" r="8" fill="#DBEAFE" stroke="#1D4ED8" strokeWidth="2" />
            <polygon points="100,102 105,108 100,114 95,108" fill="#3B82F6" />
          </g>
        )}

        {accessoryId === 'hero_crown' && (
          <g>
            <polygon points="78,28 81,8 92,19 100,4 108,19 119,8 122,28" fill="#FACC15" stroke="#A16207" strokeWidth="2.5" />
            <circle cx="100" cy="20" r="3.5" fill="#EF4444" />
          </g>
        )}

        {/* 3. 武器層（握在右手邊斜舉） */}
        <g transform="translate(139, 134) rotate(22)">
          {weaponId === 'wooden_sword' && (
            <g>
              <rect x="-3" y="-44" width="6" height="36" rx="2" fill="#C68B59" stroke="#78350F" strokeWidth="2" />
              <rect x="-10" y="-10" width="20" height="5" rx="2" fill="#92400E" />
              <rect x="-3" y="-5" width="6" height="10" rx="2" fill="#78350F" />
            </g>
          )}
          {weaponId === 'bronze_sword' && (
            <g>
              <polygon points="0,-52 5,-42 5,-10 -5,-10 -5,-42" fill="#E2E8F0" stroke="#475569" strokeWidth="2" />
              <rect x="-11" y="-10" width="22" height="5" rx="2" fill="#D97706" stroke="#78350F" strokeWidth="1.5" />
              <rect x="-3" y="-5" width="6" height="10" rx="2" fill="#78350F" />
            </g>
          )}
          {weaponId === 'star_wand' && (
            <g>
              <rect x="-2.5" y="-38" width="5" height="44" rx="2" fill="#6366F1" stroke="#312E81" strokeWidth="1.5" />
              <polygon points="0,-54 4,-45 14,-44 7,-37 9,-28 0,-33 -9,-28 -7,-37 -14,-44 -4,-45" fill="#FACC15" stroke="#CA8A04" strokeWidth="2" />
            </g>
          )}
          {weaponId === 'flame_blade' && (
            <g>
              <polygon points="0,-56 7,-42 4,-10 -4,-10 -7,-42" fill="#FB923C" stroke="#9A3412" strokeWidth="2" />
              <polygon points="0,-50 3,-40 2,-13 -2,-13 -3,-40" fill="#FEF08A" />
              <rect x="-12" y="-10" width="24" height="5" rx="2" fill="#DC2626" />
              <rect x="-3" y="-5" width="6" height="10" rx="2" fill="#7F1D1D" />
            </g>
          )}
          {weaponId === 'legendary_sword' && (
            <g>
              <polygon points="0,-58 6,-44 6,-10 -6,-10 -6,-44" fill="#FDE047" stroke="#A16207" strokeWidth="2" />
              <rect x="-13" y="-10" width="26" height="6" rx="2" fill="#2563EB" />
              <rect x="-3" y="-4" width="6" height="10" rx="2" fill="#1E3A8A" />
            </g>
          )}
          {weaponId === 'abyss_excalibur' && (
            <g>
              <polygon points="0,-60 7,-45 5,-10 -5,-10 -7,-45" fill="#A855F7" stroke="#4C1D95" strokeWidth="2" />
              <polygon points="0,-52 3,-40 2,-13 -2,-13 -3,-40" fill="#E9D5FF" />
              <rect x="-13" y="-10" width="26" height="6" rx="2" fill="#FACC15" />
              <rect x="-3" y="-4" width="6" height="10" rx="2" fill="#3B0764" />
            </g>
          )}
        </g>
      </svg>
    </div>
  );
};
