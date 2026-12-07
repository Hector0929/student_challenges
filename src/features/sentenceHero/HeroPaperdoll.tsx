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

const SKIN_HEX: Record<string, { main: string; dark: string }> = {
  fair: { main: '#FCDCC0', dark: '#E5BC9B' },
  light: { main: '#F9CDA8', dark: '#D6B090' },
  warm: { main: '#EEBA8C', dark: '#CE9B6F' },
  tan: { main: '#D49A6A', dark: '#B47E52' },
  deep: { main: '#A66F47', dark: '#8A5936' },
};

/**
 * 方案 A：保留孩子在房間捏好的「頭部造型」（臉、髮型、眼鏡），
 * 身體以下完全替換為專屬 RPG 勇者套裝（披風、護肩、胸甲、腿甲、戰靴與手持武器）。
 */
export const HeroPaperdoll: React.FC<HeroPaperdollProps> = ({
  avatarProfile,
  weaponId,
  armorId,
  accessoryId,
  className = 'w-24 h-24',
}) => {
  const config = useMemo(
    () => normalizeAvatar(avatarProfile?.avatar_config) ?? DEFAULT_AVATAR,
    [avatarProfile?.avatar_config],
  );

  const headOnlySvg = useMemo(
    () =>
      renderAvatarSvg(config, {
        background: false,
        includeBody: false,
        includeHat: accessoryId === 'none',
      }),
    [accessoryId, config],
  );

  const skin = SKIN_HEX[config.skin] ?? SKIN_HEX.light;

  return (
    <div className={`relative inline-flex items-center justify-center ${className}`}>
      {/* 第 1 層（底層）：完整 RPG 勇者身體套裝（含背後披風、手臂、軀幹、雙腿、戰靴） */}
      <svg
        viewBox="0 0 200 200"
        className="absolute inset-0 w-full h-full pointer-events-none overflow-visible"
        aria-hidden="true"
      >
        {renderRpgBody(armorId, skin)}
      </svg>

      {/* 第 2 層（中層）：孩子房間原本捏好的頭部造型 */}
      <div className="relative z-10 w-full h-full" dangerouslySetInnerHTML={{ __html: headOnlySvg }} />

      {/* 第 3 層（頂層）：RPG 飾品與右手握持武器 */}
      <svg
        viewBox="0 0 200 200"
        className="absolute inset-0 z-20 w-full h-full pointer-events-none overflow-visible"
        aria-hidden="true"
      >
        {renderRpgAccessory(accessoryId)}
        {renderHeldWeapon(weaponId)}
      </svg>
    </div>
  );
};

function renderRpgBody(armorId: ArmorId, skin: { main: string; dark: string }) {
  if (armorId === 'knight_mail') {
    return (
      <g>
        {/* 背後皇家藍披風 */}
        <polygon points="70,86 130,86 146,162 100,170 54,162" fill="#2563EB" />
        <polygon points="100,86 130,86 146,162 100,170" fill="#1D4ED8" />

        {/* 鋼鐵雙腿與戰靴 */}
        <polygon points="77,134 98,134 97,175 79,175" fill="#64748B" />
        <polygon points="90,134 98,134 97,175 90,175" fill="#475569" />
        <polygon points="102,134 123,134 121,175 103,175" fill="#64748B" />
        <polygon points="113,134 123,134 121,175 113,175" fill="#475569" />
        {/* 銀色膝甲與戰靴 */}
        <polygon points="73,174 98,174 98,188 71,188" fill="#CBD5E1" />
        <polygon points="88,174 98,174 98,188 88,188" fill="#94A3B8" />
        <polygon points="102,174 127,174 129,188 102,188" fill="#CBD5E1" />
        <polygon points="115,174 127,174 129,188 115,188" fill="#94A3B8" />

        {/* 手臂與銀甲護腕 */}
        <polygon points="62,98 75,98 70,136 56,134" fill="#94A3B8" />
        <polygon points="56,133 69,134 67,143 55,141" fill={skin.main} />
        <polygon points="125,98 138,98 144,134 130,136" fill="#64748B" />
        <polygon points="131,134 144,133 145,141 133,143" fill={skin.dark} />

        {/* 騎士銀色胸甲（左右立體分色） */}
        <polygon points="73,84 100,82 127,84 125,136 100,141 75,136" fill="#E2E8F0" />
        <polygon points="100,82 127,84 125,136 100,141" fill="#CBD5E1" />
        {/* 胸口騎士徽章 */}
        <polygon points="100,94 111,103 107,118 100,123 93,118 89,103" fill="#3B82F6" />
        <polygon points="100,97 104,107 100,117 96,107" fill="#FDE047" />
        {/* 雙肩鋼鐵護肩 */}
        <polygon points="58,95 76,82 79,101 61,105" fill="#CBD5E1" />
        <polygon points="142,95 124,82 121,101 139,105" fill="#94A3B8" />
        {/* 腰帶與金扣 */}
        <rect x="75" y="128" width="50" height="7" rx="2" fill="#1E293B" />
        <rect x="94" y="126" width="12" height="11" rx="2" fill="#FACC15" />
      </g>
    );
  }

  if (armorId === 'star_cloak') {
    return (
      <g>
        {/* 背後星夜大披風 */}
        <polygon points="68,84 132,84 152,168 100,176 48,168" fill="#312E81" />
        <polygon points="100,84 132,84 152,168 100,176" fill="#1E1B4B" />

        {/* 長袍下擺與法師靴 */}
        <polygon points="75,132 125,132 132,176 68,176" fill="#4338CA" />
        <polygon points="100,132 125,132 132,176 100,176" fill="#3730A3" />
        <polygon points="75,175 97,175 97,188 73,188" fill="#1E1B4B" />
        <polygon points="103,175 125,175 127,188 103,188" fill="#0F172A" />

        {/* 寬袖與雙手 */}
        <polygon points="58,96 75,92 70,136 52,132" fill="#4F46E5" />
        <polygon points="54,132 68,134 66,142 54,140" fill={skin.main} />
        <polygon points="125,92 142,96 148,132 130,136" fill="#3730A3" />
        <polygon points="132,134 146,132 146,140 134,142" fill={skin.dark} />

        {/* 星光法師長袍軀幹與金色滾邊 */}
        <polygon points="74,84 100,82 126,84 125,135 75,135" fill="#4F46E5" />
        <polygon points="100,82 126,84 125,135 100,135" fill="#4338CA" />
        <polygon points="96,84 104,84 105,176 95,176" fill="#FACC15" opacity="0.85" />
        {/* 領口金星 */}
        <polygon points="100,87 103,94 110,94 104,98 106,105 100,101 94,105 96,98 90,94 97,94" fill="#FDE047" />
        <circle cx="82" cy="148" r="2.5" fill="#FEF08A" />
        <circle cx="119" cy="154" r="2.5" fill="#FEF08A" />
      </g>
    );
  }

  if (armorId === 'dragon_plate') {
    return (
      <g>
        {/* 背後龍翼戰袍 */}
        <polygon points="66,84 134,84 154,166 100,174 46,166" fill="#7F1D1D" />
        <polygon points="100,84 134,84 154,166 100,174" fill="#450A0A" />

        {/* 黑曜石腿甲與烈焰戰靴 */}
        <polygon points="77,134 98,134 97,175 79,175" fill="#292524" />
        <polygon points="102,134 123,134 121,175 103,175" fill="#1C1917" />
        <polygon points="72,174 98,174 98,188 70,188" fill="#DC2626" />
        <polygon points="102,174 128,174 130,188 102,188" fill="#991B1B" />

        {/* 龍鱗手臂 */}
        <polygon points="60,97 75,97 70,135 55,133" fill="#B91C1C" />
        <polygon points="56,133 69,134 67,142 55,140" fill={skin.main} />
        <polygon points="125,97 140,97 145,133 130,135" fill="#991B1B" />
        <polygon points="131,134 144,133 145,140 133,142" fill={skin.dark} />

        {/* 龍鱗胸甲 */}
        <polygon points="73,84 100,82 127,84 125,136 100,143 75,136" fill="#DC2626" />
        <polygon points="100,82 127,84 125,136 100,143" fill="#B91C1C" />
        {/* 金色龍鱗胸紋與核心寶石 */}
        <polygon points="84,92 116,92 112,124 100,132 88,124" fill="#F59E0B" />
        <polygon points="100,97 108,110 100,122 92,110" fill="#FEF08A" />
        {/* 雙肩尖刺龍角護肩 */}
        <polygon points="53,93 76,80 80,101 58,105" fill="#F59E0B" />
        <polygon points="147,93 124,80 120,101 142,105" fill="#D97706" />
        {/* 戰甲金腰帶 */}
        <rect x="75" y="128" width="50" height="7" rx="2" fill="#450A0A" />
        <rect x="93" y="126" width="14" height="11" rx="2" fill="#FACC15" />
      </g>
    );
  }

  // 預設：cloth_tunic（冒險者布衣套裝）
  return (
    <g>
      {/* 冒險褲與棕靴 */}
      <polygon points="77,134 98,134 97,176 79,176" fill="#3F4E70" />
      <polygon points="91,134 98,134 97,176 91,176" fill="#323E5A" />
      <polygon points="102,134 123,134 121,176 103,176" fill="#3F4E70" />
      <polygon points="114,134 123,134 121,176 113,176" fill="#323E5A" />
      <polygon points="73,175 97,175 98,187 72,187" fill="#92400E" />
      <polygon points="102,175 127,175 128,187 102,187" fill="#78350F" />

      {/* 手臂 */}
      <polygon points="62,100 75,102 69,135 58,133" fill={skin.main} />
      <polygon points="56,132 69,133 67,142 55,140" fill={skin.main} />
      <polygon points="125,102 138,100 142,133 131,135" fill={skin.dark} />
      <polygon points="131,133 144,132 145,140 133,142" fill={skin.dark} />

      {/* 森林綠冒險者布衣 + 斜背皮帶 */}
      <polygon points="75,84 61,98 73,108 78,96" fill="#6CC56E" />
      <polygon points="125,84 139,98 127,108 122,96" fill="#52A854" />
      <polygon points="75,84 100,82 125,84 124,136 76,136" fill="#6CC56E" />
      <polygon points="100,82 125,84 124,136 100,136" fill="#52A854" />
      <polygon points="77,85 85,84 123,128 116,134" fill="#92400E" />
      <rect x="76" y="128" width="48" height="7" rx="2" fill="#78350F" />
      <rect x="95" y="127" width="10" height="9" rx="1.5" fill="#FACC15" />
    </g>
  );
}

function renderRpgAccessory(accessoryId: AccessoryId) {
  if (accessoryId === 'scout_headband') {
    return (
      <g>
        <path d="M68 33 Q100 26 132 33 L131 40 Q100 33 69 40 Z" fill="#10B981" />
        <path d="M100 29 Q116 30 132 33 L131 40 Q116 36 100 35 Z" fill="#059669" />
        <path d="M130 34 L145 29 L140 39 Z" fill="#059669" />
      </g>
    );
  }
  if (accessoryId === 'wisdom_charm') {
    return (
      <g>
        <circle cx="100" cy="108" r="8" fill="#DBEAFE" />
        <polygon points="100,101 106,108 100,115 94,108" fill="#3B82F6" />
        <circle cx="100" cy="108" r="2.5" fill="#93C5FD" />
      </g>
    );
  }
  if (accessoryId === 'hero_crown') {
    return (
      <g>
        <polygon points="76,27 80,8 92,19 100,4 108,19 120,8 124,27" fill="#FACC15" />
        <polygon points="100,4 108,19 120,8 124,27 100,27" fill="#EAB308" />
        <circle cx="100" cy="19" r="3.5" fill="#EF4444" />
      </g>
    );
  }
  return null;
}

function renderHeldWeapon(weaponId: WeaponId) {
  return (
    <g transform="translate(141, 134) rotate(20)">
      {weaponId === 'wooden_sword' && (
        <g>
          <rect x="-3" y="-44" width="6" height="36" rx="2" fill="#C68B59" />
          <rect x="0" y="-44" width="3" height="36" rx="1" fill="#A46B3C" />
          <rect x="-10" y="-10" width="20" height="5" rx="2" fill="#92400E" />
          <rect x="-3" y="-5" width="6" height="10" rx="2" fill="#78350F" />
        </g>
      )}
      {weaponId === 'bronze_sword' && (
        <g>
          <polygon points="0,-52 5,-42 5,-10 -5,-10 -5,-42" fill="#E2E8F0" />
          <polygon points="0,-52 5,-42 5,-10 0,-10" fill="#CBD5E1" />
          <rect x="-11" y="-10" width="22" height="5" rx="2" fill="#D97706" />
          <rect x="-3" y="-5" width="6" height="10" rx="2" fill="#78350F" />
        </g>
      )}
      {weaponId === 'star_wand' && (
        <g>
          <rect x="-2.5" y="-38" width="5" height="44" rx="2" fill="#6366F1" />
          <polygon points="0,-54 4,-45 14,-44 7,-37 9,-28 0,-33 -9,-28 -7,-37 -14,-44 -4,-45" fill="#FACC15" />
        </g>
      )}
      {weaponId === 'flame_blade' && (
        <g>
          <polygon points="0,-56 7,-42 4,-10 -4,-10 -7,-42" fill="#FB923C" />
          <polygon points="0,-50 3,-40 2,-13 -2,-13 -3,-40" fill="#FEF08A" />
          <rect x="-12" y="-10" width="24" height="5" rx="2" fill="#DC2626" />
          <rect x="-3" y="-5" width="6" height="10" rx="2" fill="#7F1D1D" />
        </g>
      )}
      {weaponId === 'legendary_sword' && (
        <g>
          <polygon points="0,-58 6,-44 6,-10 -6,-10 -6,-44" fill="#FDE047" />
          <polygon points="0,-58 6,-44 6,-10 0,-10" fill="#EAB308" />
          <rect x="-13" y="-10" width="26" height="6" rx="2" fill="#2563EB" />
          <rect x="-3" y="-4" width="6" height="10" rx="2" fill="#1E3A8A" />
        </g>
      )}
      {weaponId === 'abyss_excalibur' && (
        <g>
          <polygon points="0,-60 7,-45 5,-10 -5,-10 -7,-45" fill="#A855F7" />
          <polygon points="0,-52 3,-40 2,-13 -2,-13 -3,-40" fill="#E9D5FF" />
          <rect x="-13" y="-10" width="26" height="6" rx="2" fill="#FACC15" />
          <rect x="-3" y="-4" width="6" height="10" rx="2" fill="#3B0764" />
        </g>
      )}
    </g>
  );
}
