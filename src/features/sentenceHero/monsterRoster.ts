import type { StageType } from './types';

export interface MonsterAppearance {
  id: string;
  name: string;
  image: string;
}

/** 可在營地挑選並肩作戰的怪獸圖鑑夥伴 */
export const HERO_PARTNERS: MonsterAppearance[] = [
  { id: 'penguin_knight', name: '企鵝騎士', image: '/images/monsters/evo/penguin_knight.png' },
  { id: 'phoenix_chick', name: '火鳳雛', image: '/images/monsters/evo/phoenix_chick.png' },
  { id: 'moon_bunny', name: '月光兔', image: '/images/monsters/evo/moon_bunny.png' },
  { id: 'thunder_mouse', name: '雷電鼠', image: '/images/monsters/evo/thunder_mouse.png' },
  { id: 'temple_cat', name: '神社招財貓', image: '/images/monsters/evo/temple_cat.png' },
];

/** 依關卡階級從怪獸圖鑑對應挑選對手立繪 */
export const STAGE_MONSTER_POOL: Record<StageType, MonsterAppearance[]> = {
  stage1_monster: [
    { id: 'slime_new', name: '草原史萊姆', image: '/images/monsters/slime_new.png' },
    { id: 'cactus_boy', name: '仙人掌小子', image: '/images/monsters/new/cactus_boy.png' },
    { id: 'balloon_pup', name: '氣球小犬', image: '/images/monsters/new/balloon_pup.png' },
    { id: 'astro_turtle', name: '太空小龜', image: '/images/monsters/new/astro_turtle.png' },
    { id: 'lucky_clover', name: '幸運草精靈', image: '/images/monsters/lucky_clover.png' },
  ],
  stage2_elite: [
    { id: 'storm_lord', name: '雷暴領主', image: '/images/monsters/evo/storm_lord.png' },
    { id: 'mossy_golem', name: '青苔魔像', image: '/images/monsters/evo/mossy_golem.png' },
    { id: 'nian_beast', name: '赤焰年獸', image: '/images/monsters/evo/nian_beast.png' },
    { id: 'comet_fox', name: '彗星妖狐', image: '/images/monsters/evo/comet_fox.png' },
    { id: 'robo_scout', name: '鋼鐵偵察兵', image: '/images/monsters/evo/robo_scout.png' },
  ],
  stage3_boss: [
    { id: 'boss_dragon', name: '週考暗黑龍王', image: '/images/monsters/cutout/boss_dragon.png' },
    { id: 'boss_flame', name: '煉獄炎魔領主', image: '/images/monsters/cutout/boss_flame.png' },
    { id: 'boss_storm', name: '蒼穹雷霆魔王', image: '/images/monsters/cutout/boss_storm.png' },
    { id: 'boss_water', name: '深海海皇巨獸', image: '/images/monsters/cutout/boss_water.png' },
    { id: 'boss_ufo', name: '星際幽浮霸主', image: '/images/monsters/cutout/boss_ufo.png' },
  ],
};

/** 依關卡隨機抽選一隻圖鑑怪獸 */
export function pickMonsterForStage(stage: StageType, rng: () => number = Math.random): MonsterAppearance {
  const pool = STAGE_MONSTER_POOL[stage];
  return pool[Math.floor(rng() * pool.length)] ?? pool[0];
}

/** 依關卡隨機抽選一組多怪獸小隊（Stage 1/2 兩隻、Stage 3 三隻） */
export function pickMonsterSquadForStage(stage: StageType, rng: () => number = Math.random): MonsterAppearance[] {
  const pickDistinct = (pool: MonsterAppearance[], count: number): MonsterAppearance[] => {
    const copy = [...pool];
    for (let i = copy.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    return copy.slice(0, count);
  };

  if (stage === 'stage1_monster') {
    return pickDistinct(STAGE_MONSTER_POOL.stage1_monster, 2);
  }
  if (stage === 'stage2_elite') {
    return pickDistinct(STAGE_MONSTER_POOL.stage2_elite, 2);
  }
  // Stage 3：1 隻週考大魔王領軍 + 2 隻圖鑑菁英護衛
  const boss = pickDistinct(STAGE_MONSTER_POOL.stage3_boss, 1);
  const guards = pickDistinct(STAGE_MONSTER_POOL.stage2_elite, 2);
  return [...boss, ...guards];
}

/** 依 ID 取得夥伴資訊 */
export function getPartnerById(id?: string): MonsterAppearance {
  return HERO_PARTNERS.find((p) => p.id === id) ?? HERO_PARTNERS[0];
}
