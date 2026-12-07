import { useCallback, useEffect, useState } from 'react';
import { loadGameData, saveGameData } from '../../hooks/useGameSaveBridge';
import { WEAPONS, applyHeroExp } from './rpgMath';
import {
  SENTENCE_HERO_GAME_ID,
  createDefaultSentenceHeroSave,
  normalizeSentenceHeroSave,
} from './saveStore';
import type { SentenceHeroSave, WeaponId } from './types';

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

/** 根據目前等級計算應解鎖的所有武器 */
function unlockWeaponsByLevel(save: SentenceHeroSave): { nextSave: SentenceHeroSave; newlyUnlocked: WeaponId[] } {
  const currentSet = new Set<WeaponId>(save.unlockedWeapons);
  const newlyUnlocked: WeaponId[] = [];

  for (const weapon of Object.values(WEAPONS)) {
    if (save.level >= weapon.unlockLevel && !currentSet.has(weapon.id)) {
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

  const selectPartner = useCallback(
    (partnerId: string) => {
      persist({ ...save, partnerId });
    },
    [persist, save],
  );

  const recordBattleResult = useCallback(
    (params: { victory: boolean; gainedExp: number; correctCount: number }) => {
      const expRes = applyHeroExp(save, params.gainedExp);
      const unlockRes = unlockWeaponsByLevel(expRes.nextSave);
      const nextSave: SentenceHeroSave = {
        ...unlockRes.nextSave,
        totalWins: save.totalWins + (params.victory ? 1 : 0),
        totalCorrect: save.totalCorrect + params.correctCount,
      };
      persist(nextSave);
      return {
        prevLevel: save.level,
        nextLevel: nextSave.level,
        leveledUp: expRes.leveledUp,
        newlyUnlocked: unlockRes.newlyUnlocked,
      };
    },
    [persist, save],
  );

  return {
    save,
    loading,
    equipWeapon,
    selectPartner,
    recordBattleResult,
  };
}
