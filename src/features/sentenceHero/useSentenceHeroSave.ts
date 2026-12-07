import { useCallback, useEffect, useState } from 'react';
import { loadGameData, saveGameData } from '../../hooks/useGameSaveBridge';
import { spendStars } from '../../lib/stars';
import {
  ACCESSORIES,
  ARMORS,
  CONSUMABLE_SHOP,
  WEAPONS,
  applyHeroExp,
  applyPartnerExp,
} from './rpgMath';
import {
  SENTENCE_HERO_GAME_ID,
  createDefaultSentenceHeroSave,
  normalizeSentenceHeroSave,
} from './saveStore';
import { craftWeaponFromShards } from './worldMap';
import type {
  AccessoryId,
  ArmorId,
  ConsumableId,
  SentenceHeroSave,
  WeaponId,
} from './types';

const localKey = (userId: string) => `sentence_hero_save:${userId || 'guest'}`;

function readLocalSave(userId: string): SentenceHeroSave {
  try {
    const raw = localStorage.getItem(localKey(userId));
    if (!raw) return createDefaultSentenceHeroSave();
    return normalizeSentenceHeroSave(JSON.parse(raw));
  } catch {
    return createDefaultSentenceHeroSave();
  }
}

function writeLocalSave(userId: string, save: SentenceHeroSave) {
  try {
    localStorage.setItem(localKey(userId), JSON.stringify(save));
  } catch {
    /* 忽略無痕模式儲存失敗 */
  }
}

/** 根據目前等級計算應解鎖的基礎等級武器 */
function unlockWeaponsByLevel(save: SentenceHeroSave): { nextSave: SentenceHeroSave; newlyUnlocked: WeaponId[] } {
  const currentSet = new Set<WeaponId>(save.unlockedWeapons);
  const newlyUnlocked: WeaponId[] = [];

  for (const weapon of Object.values(WEAPONS)) {
    if (!weapon.shardsRequired && save.level >= weapon.unlockLevel && !currentSet.has(weapon.id)) {
      currentSet.add(weapon.id);
      newlyUnlocked.push(weapon.id);
    }
  }

  return {
    nextSave: {
      ...save,
      unlockedWeapons: Array.from(currentSet),
    },
    newlyUnlocked,
  };
}

export interface BattleCompletionInput {
  victory: boolean;
  stageNodeId?: string;
  gainedExp: number;
  partnerExp: number;
  correctCount: number;
  shardDrop?: { weaponId: WeaponId; count: number };
  firstClearArmor?: ArmorId;
  firstClearAccessory?: AccessoryId;
  potionDrop?: ConsumableId;
  remainingConsumables?: Record<ConsumableId, number>;
}

/** 讀寫 SentenceHero 存檔（雲端 game_saves 為主、localStorage 為快取） */
export function useSentenceHeroSave(userId: string) {
  const [save, setSave] = useState<SentenceHeroSave>(() => readLocalSave(userId));
  const [loading, setLoading] = useState(Boolean(userId));

  useEffect(() => {
    let active = true;
    if (!userId) return;

    loadGameData(userId, SENTENCE_HERO_GAME_ID).then((res) => {
      if (!active) return;
      if (res.ok && res.data) {
        const cloud = normalizeSentenceHeroSave(res.data);
        setSave(cloud);
        writeLocalSave(userId, cloud);
      }
      setLoading(false);
    });

    return () => {
      active = false;
    };
  }, [userId]);

  const persist = useCallback(
    (next: SentenceHeroSave) => {
      const stamped: SentenceHeroSave = {
        ...next,
        updatedAt: new Date().toISOString(),
      };
      setSave(stamped);
      writeLocalSave(userId, stamped);
      if (userId) {
        void saveGameData(userId, SENTENCE_HERO_GAME_ID, stamped);
      }
    },
    [userId],
  );

  const equipWeapon = useCallback(
    (weaponId: WeaponId) => {
      if (!save.unlockedWeapons.includes(weaponId)) return;
      persist({ ...save, weaponId });
    },
    [persist, save],
  );

  const equipArmor = useCallback(
    (armorId: ArmorId) => {
      if (!save.unlockedArmors.includes(armorId)) return;
      persist({ ...save, armorId });
    },
    [persist, save],
  );

  const equipAccessory = useCallback(
    (accessoryId: AccessoryId) => {
      if (!save.unlockedAccessories.includes(accessoryId)) return;
      persist({ ...save, accessoryId });
    },
    [persist, save],
  );

  const selectPartner = useCallback(
    (partnerId: string) => {
      const existing = save.partnerLevels[partnerId] ?? { level: 1, exp: 0 };
      persist({
        ...save,
        partnerId,
        partnerLevels: {
          ...save.partnerLevels,
          [partnerId]: existing,
        },
      });
    },
    [persist, save],
  );

  const craftWeapon = useCallback(
    (weaponId: WeaponId) => {
      const res = craftWeaponFromShards(save, weaponId);
      if (res.crafted) persist(res.nextSave);
      return res.crafted;
    },
    [persist, save],
  );

  /** 僅限消耗品（藥水與提示卷軸）可用星幣購買 */
  const buyConsumable = useCallback(
    async (itemId: ConsumableId): Promise<{ ok: boolean; message: string }> => {
      const item = CONSUMABLE_SHOP[itemId];
      const owned = save.potions[itemId] ?? 0;
      if (owned >= item.maxStack) {
        return { ok: false, message: `${item.name}已達攜帶上限 (${item.maxStack})` };
      }
      try {
        await spendStars(userId, item.starCost, SENTENCE_HERO_GAME_ID, `購買${item.name}`);
        persist({
          ...save,
          potions: {
            ...save.potions,
            [itemId]: owned + 1,
          },
        });
        return { ok: true, message: `已購買 ${item.name}！` };
      } catch (err) {
        return {
          ok: false,
          message: err instanceof Error ? err.message : '星幣購買失敗',
        };
      }
    },
    [persist, save, userId],
  );

  const recordBattleResult = useCallback(
    (params: BattleCompletionInput) => {
      const accExpBonus = ACCESSORIES[save.accessoryId]?.expBonus ?? 0;
      const finalHeroExp = Math.round(params.gainedExp * (1 + accExpBonus));
      const expRes = applyHeroExp(save, finalHeroExp);
      const unlockRes = unlockWeaponsByLevel(expRes.nextSave);

      // 夥伴同步累積經驗值
      const pRes = applyPartnerExp(save.partnerLevels[save.partnerId], params.partnerExp);
      const nextPartnerLevels = {
        ...save.partnerLevels,
        [save.partnerId]: pRes.next,
      };

      const nextCleared = [...save.clearedStages];
      const nextArmors = new Set<ArmorId>(save.unlockedArmors);
      const nextAccessories = new Set<AccessoryId>(save.unlockedAccessories);
      const nextShards = { ...save.weaponShards };
      const nextPotions = params.remainingConsumables
        ? { ...params.remainingConsumables }
        : { ...save.potions };

      let droppedArmor: ArmorId | undefined;
      let droppedAccessory: AccessoryId | undefined;
      let droppedShard: { weaponId: WeaponId; count: number } | undefined;
      let droppedPotion: ConsumableId | undefined;

      if (params.victory) {
        if (params.stageNodeId && !nextCleared.includes(params.stageNodeId)) {
          nextCleared.push(params.stageNodeId);
        }
        if (params.firstClearArmor && !nextArmors.has(params.firstClearArmor)) {
          nextArmors.add(params.firstClearArmor);
          droppedArmor = params.firstClearArmor;
        }
        if (params.firstClearAccessory && !nextAccessories.has(params.firstClearAccessory)) {
          nextAccessories.add(params.firstClearAccessory);
          droppedAccessory = params.firstClearAccessory;
        }
        if (params.shardDrop && !unlockRes.nextSave.unlockedWeapons.includes(params.shardDrop.weaponId)) {
          const prev = nextShards[params.shardDrop.weaponId] ?? 0;
          nextShards[params.shardDrop.weaponId] = prev + params.shardDrop.count;
          droppedShard = params.shardDrop;
        }
        if (params.potionDrop) {
          nextPotions[params.potionDrop] = Math.min(9, (nextPotions[params.potionDrop] ?? 0) + 1);
          droppedPotion = params.potionDrop;
        }
      }

      const nextSave: SentenceHeroSave = {
        ...unlockRes.nextSave,
        unlockedArmors: Array.from(nextArmors),
        unlockedAccessories: Array.from(nextAccessories),
        weaponShards: nextShards,
        partnerLevels: nextPartnerLevels,
        potions: nextPotions,
        clearedStages: nextCleared,
        totalWins: save.totalWins + (params.victory ? 1 : 0),
        totalCorrect: save.totalCorrect + params.correctCount,
      };

      persist(nextSave);

      return {
        prevLevel: save.level,
        nextLevel: nextSave.level,
        leveledUp: expRes.leveledUp,
        partnerLeveledUp: pRes.leveledUp,
        partnerNextLevel: pRes.next.level,
        newlyUnlocked: unlockRes.newlyUnlocked,
        droppedArmorName: droppedArmor ? ARMORS[droppedArmor].name : undefined,
        droppedAccessoryName: droppedAccessory ? ACCESSORIES[droppedAccessory].name : undefined,
        droppedShard,
        droppedPotionName: droppedPotion ? CONSUMABLE_SHOP[droppedPotion].name : undefined,
      };
    },
    [persist, save],
  );

  return {
    save,
    loading,
    equipWeapon,
    equipArmor,
    equipAccessory,
    selectPartner,
    craftWeapon,
    buyConsumable,
    recordBattleResult,
  };
}
