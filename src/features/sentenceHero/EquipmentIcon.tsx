import React from 'react';
import type { AccessoryId, ArmorId, WeaponId } from './types';

interface EquipmentIconProps {
  kind: 'weapon' | 'armor' | 'accessory';
  id: WeaponId | ArmorId | AccessoryId;
  className?: string;
}

/** 專屬 RPG 裝備向量插畫（搭配裝備室與戰利品彈窗使用） */
export const EquipmentIcon: React.FC<EquipmentIconProps> = ({ kind, id, className = 'w-11 h-11' }) => {
  return (
    <svg viewBox="0 0 64 64" className={`shrink-0 ${className}`} aria-hidden="true">
      {kind === 'weapon' && renderWeapon(id as WeaponId)}
      {kind === 'armor' && renderArmor(id as ArmorId)}
      {kind === 'accessory' && renderAccessory(id as AccessoryId)}
    </svg>
  );
};

function renderWeapon(id: WeaponId) {
  switch (id) {
    case 'wooden_sword':
      return (
        <g>
          <rect x="29" y="10" width="6" height="34" rx="2" fill="#C68B59" stroke="#78350F" strokeWidth="2" />
          <rect x="20" y="42" width="24" height="5" rx="2" fill="#92400E" />
          <rect x="29" y="47" width="6" height="9" rx="2" fill="#78350F" />
        </g>
      );
    case 'bronze_sword':
      return (
        <g>
          <polygon points="32,6 37,14 37,42 27,42 27,14" fill="#E2E8F0" stroke="#475569" strokeWidth="2" />
          <line x1="32" y1="12" x2="32" y2="40" stroke="#94A3B8" strokeWidth="2" />
          <rect x="19" y="41" width="26" height="6" rx="2" fill="#D97706" stroke="#78350F" strokeWidth="1.5" />
          <rect x="29" y="47" width="6" height="10" rx="2" fill="#78350F" />
        </g>
      );
    case 'star_wand':
      return (
        <g>
          <rect x="30" y="24" width="4" height="34" rx="2" fill="#6366F1" stroke="#312E81" strokeWidth="1.5" />
          <polygon
            points="32,6 36,15 46,16 39,23 41,32 32,27 23,32 25,23 18,16 28,15"
            fill="#FACC15"
            stroke="#CA8A04"
            strokeWidth="2"
          />
        </g>
      );
    case 'flame_blade':
      return (
        <g>
          <polygon points="32,5 39,16 36,42 28,42 25,16" fill="#FB923C" stroke="#9A3412" strokeWidth="2" />
          <polygon points="32,10 35,18 33,38 31,38 29,18" fill="#FEF08A" />
          <rect x="18" y="41" width="28" height="6" rx="2" fill="#DC2626" stroke="#7F1D1D" strokeWidth="1.5" />
          <rect x="29" y="47" width="6" height="10" rx="2" fill="#7F1D1D" />
        </g>
      );
    case 'legendary_sword':
      return (
        <g>
          <polygon points="32,5 38,14 38,42 26,42 26,14" fill="#FDE047" stroke="#A16207" strokeWidth="2" />
          <rect x="18" y="41" width="28" height="6" rx="2" fill="#3B82F6" stroke="#1E3A8A" strokeWidth="1.5" />
          <circle cx="32" cy="44" r="3.5" fill="#FDE047" />
          <rect x="29" y="47" width="6" height="10" rx="2" fill="#1E3A8A" />
        </g>
      );
    case 'abyss_excalibur':
      return (
        <g>
          <polygon points="32,4 40,15 37,42 27,42 24,15" fill="#A855F7" stroke="#4C1D95" strokeWidth="2" />
          <polygon points="32,9 35,18 33,39 31,39 29,18" fill="#E9D5FF" />
          <rect x="17" y="41" width="30" height="6" rx="2" fill="#FACC15" stroke="#854D0E" strokeWidth="1.5" />
          <rect x="29" y="47" width="6" height="10" rx="2" fill="#3B0764" />
        </g>
      );
  }
}

function renderArmor(id: ArmorId) {
  switch (id) {
    case 'cloth_tunic':
      return (
        <g>
          <path d="M18 16 L26 12 L32 16 L38 12 L46 16 L52 28 L44 31 L44 52 L20 52 L20 31 L12 28 Z" fill="#6CC56E" stroke="#3F7E41" strokeWidth="2" />
          <rect x="20" y="38" width="24" height="5" fill="#92400E" />
        </g>
      );
    case 'knight_mail':
      return (
        <g>
          <path d="M16 15 L26 11 L32 16 L38 11 L48 15 L54 27 L45 31 L45 53 L19 53 L19 31 L10 27 Z" fill="#CBD5E1" stroke="#475569" strokeWidth="2" />
          <path d="M22 22 L42 22 L40 42 L32 48 L24 42 Z" fill="#94A3B8" stroke="#475569" strokeWidth="1.5" />
          <rect x="19" y="42" width="26" height="5" fill="#1E293B" />
        </g>
      );
    case 'star_cloak':
      return (
        <g>
          <path d="M16 14 L26 11 L32 16 L38 11 L48 14 L55 50 L43 53 L21 53 L9 50 Z" fill="#4338CA" stroke="#1E1B4B" strokeWidth="2" />
          <polygon points="32,20 34,26 40,26 35,30 37,36 32,32 27,36 29,30 24,26 30,26" fill="#FDE047" />
          <circle cx="22" cy="42" r="2" fill="#FEF08A" />
          <circle cx="42" cy="40" r="2" fill="#FEF08A" />
        </g>
      );
    case 'dragon_plate':
      return (
        <g>
          <path d="M15 15 L25 10 L32 16 L39 10 L49 15 L55 26 L46 31 L45 53 L19 53 L18 31 L9 26 Z" fill="#DC2626" stroke="#7F1D1D" strokeWidth="2" />
          <path d="M23 21 L41 21 L39 41 L32 48 L25 41 Z" fill="#F59E0B" stroke="#92400E" strokeWidth="1.5" />
          <polygon points="32,25 36,34 32,40 28,34" fill="#FEF08A" />
        </g>
      );
  }
}

function renderAccessory(id: AccessoryId) {
  switch (id) {
    case 'none':
      return <circle cx="32" cy="32" r="14" fill="none" stroke="#CBD5E1" strokeWidth="2.5" strokeDasharray="4 4" />;
    case 'scout_headband':
      return (
        <g>
          <path d="M14 28 Q32 20 50 28 L48 36 Q32 29 16 36 Z" fill="#10B981" stroke="#065F46" strokeWidth="2" />
          <path d="M46 30 L56 26 L53 33 Z" fill="#059669" />
          <path d="M46 33 L56 38 L51 41 Z" fill="#059669" />
        </g>
      );
    case 'wisdom_charm':
      return (
        <g>
          <circle cx="32" cy="34" r="15" fill="#DBEAFE" stroke="#1D4ED8" strokeWidth="2.5" />
          <polygon points="32,22 41,34 32,46 23,34" fill="#3B82F6" stroke="#1E40AF" strokeWidth="1.5" />
          <circle cx="32" cy="34" r="4" fill="#93C5FD" />
        </g>
      );
    case 'hero_crown':
      return (
        <g>
          <polygon points="14,44 16,22 25,31 32,16 39,31 48,22 50,44" fill="#FACC15" stroke="#A16207" strokeWidth="2" />
          <rect x="14" y="42" width="36" height="7" rx="2" fill="#EAB308" stroke="#A16207" strokeWidth="1.5" />
          <circle cx="32" cy="35" r="3.5" fill="#EF4444" />
        </g>
      );
  }
}
