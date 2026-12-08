import { WEAPONS } from './rpgMath';
import type {
  AccessoryId,
  ArmorId,
  ConsumableId,
  EnemyState,
  SentenceHeroSave,
  StageType,
  WeaponId,
  WorldId,
} from './types';

export type WaveEnemyDef = Omit<EnemyState, 'stage'>;

export interface StageNodeDef {
  id: string;
  worldId: WorldId;
  stage: StageType;
  title: string;
  subtitle: string;
  rewardExp: number;
  partnerExp: number;
  /** 前置關卡：全部通關才解鎖此關 */
  requires: string[];
  /** 固定或保底掉落的武器碎片 */
  shardDrop?: { weaponId: WeaponId; count: number };
  /** 首次通關必掉防具或飾品 */
  firstClearArmor?: ArmorId;
  firstClearAccessory?: AccessoryId;
  /** 隨機藥水掉落 */
  potionDrop?: ConsumableId;
  /** 三波次向右推進怪獸編制（Wave 1 → Wave 2 → Wave 3） */
  waves: WaveEnemyDef[][];
  /** 代表怪獸（供結算畫面頭像與相容讀取） */
  enemies: WaveEnemyDef[];
}

export interface WorldDef {
  id: WorldId;
  name: string;
  icon: string;
  themeBg: string;
  desc: string;
  stages: StageNodeDef[];
}

export const WORLD_MAP: WorldDef[] = [
  {
    id: 'forest',
    name: '翡翠森林',
    icon: '🌿',
    themeBg: 'from-emerald-50 to-lime-50 border-emerald-200',
    desc: '三波次向右推進討伐森林魔物，挑戰森之史萊姆王！',
    stages: [
      {
        id: 'forest-1',
        worldId: 'forest',
        stage: 'stage1_monster',
        title: '1-1 森林巡邏小兵',
        subtitle: '3 波推進戰・Lv.2~4・基礎例句重組',
        rewardExp: 55,
        partnerExp: 30,
        requires: [],
        potionDrop: 'small_potion',
        waves: [
          [{ id: 'slime_new', name: '草原史萊姆', image: '/images/monsters/slime_new.png', level: 2, hp: 135, maxHp: 135, atk: 17, shield: 0, maxShield: 0 }],
          [{ id: 'cactus_boy', name: '仙人掌小子', image: '/images/monsters/new/cactus_boy.png', level: 3, hp: 155, maxHp: 155, atk: 19, shield: 0, maxShield: 0 }],
          [{ id: 'balloon_pup', name: '森林巡邏隊長', image: '/images/monsters/new/balloon_pup.png', level: 4, hp: 190, maxHp: 190, atk: 21, shield: 1, maxShield: 1 }],
        ],
        enemies: [
          { id: 'balloon_pup', name: '森林巡邏隊長', image: '/images/monsters/new/balloon_pup.png', level: 4, hp: 190, maxHp: 190, atk: 21, shield: 1, maxShield: 1 },
        ],
      },
      {
        id: 'forest-2',
        worldId: 'forest',
        stage: 'stage2_elite',
        title: '1-2 苔原守衛軍',
        subtitle: '3 波推進戰・Lv.4~6・含 1 干擾詞',
        rewardExp: 90,
        partnerExp: 45,
        requires: ['forest-1'],
        firstClearArmor: 'knight_mail',
        shardDrop: { weaponId: 'flame_blade', count: 1 },
        waves: [
          [{ id: 'lucky_clover', name: '幸運草精靈', image: '/images/monsters/lucky_clover.png', level: 4, hp: 170, maxHp: 170, atk: 21, shield: 0, maxShield: 0 }],
          [{ id: 'cactus_boy', name: '荊棘突擊兵', image: '/images/monsters/new/cactus_boy.png', level: 5, hp: 195, maxHp: 195, atk: 23, shield: 1, maxShield: 1 }],
          [{ id: 'mossy_golem', name: '青苔巨像守衛', image: '/images/monsters/evo/mossy_golem.png', level: 6, hp: 240, maxHp: 240, atk: 26, shield: 2, maxShield: 2 }],
        ],
        enemies: [
          { id: 'mossy_golem', name: '青苔巨像守衛', image: '/images/monsters/evo/mossy_golem.png', level: 6, hp: 240, maxHp: 240, atk: 26, shield: 2, maxShield: 2 },
        ],
      },
      {
        id: 'forest-boss',
        worldId: 'forest',
        stage: 'stage3_boss',
        title: '1-BOSS 森之史萊姆王',
        subtitle: '3 波推進魔王戰・Lv.6~8・含 2 干擾詞',
        rewardExp: 145,
        partnerExp: 70,
        requires: ['forest-1', 'forest-2'],
        firstClearAccessory: 'scout_headband',
        shardDrop: { weaponId: 'flame_blade', count: 1 },
        waves: [
          [{ id: 'balloon_pup', name: '王宮斥候犬', image: '/images/monsters/new/balloon_pup.png', level: 6, hp: 180, maxHp: 180, atk: 23, shield: 1, maxShield: 1 }],
          [{ id: 'mossy_golem', name: '青苔親衛隊長', image: '/images/monsters/evo/mossy_golem.png', level: 7, hp: 220, maxHp: 220, atk: 25, shield: 1, maxShield: 1 }],
          [{ id: 'boss_slime', name: '森之史萊姆王', image: '/images/monsters/cutout/boss_slime.png', level: 8, hp: 340, maxHp: 340, atk: 31, shield: 2, maxShield: 2 }],
        ],
        enemies: [
          { id: 'boss_slime', name: '森之史萊姆王', image: '/images/monsters/cutout/boss_slime.png', level: 8, hp: 340, maxHp: 340, atk: 31, shield: 2, maxShield: 2 },
        ],
      },
    ],
  },
  {
    id: 'volcano',
    name: '烈焰火山',
    icon: '🌋',
    themeBg: 'from-orange-50 to-rose-50 border-orange-200',
    desc: '通關翡翠森林魔王後解鎖・深入火山收集烈焰魔劍碎片！',
    stages: [
      {
        id: 'volcano-1',
        worldId: 'volcano',
        stage: 'stage1_monster',
        title: '2-1 熔岩斥候隊',
        subtitle: '3 波推進戰・Lv.9~11・聽音排句',
        rewardExp: 85,
        partnerExp: 40,
        requires: ['forest-boss'],
        shardDrop: { weaponId: 'flame_blade', count: 1 },
        waves: [
          [{ id: 'fire', name: '火焰小鳥', image: '/images/monsters/fire.png', level: 9, hp: 220, maxHp: 220, atk: 28, shield: 0, maxShield: 0 }],
          [{ id: 'magma_blob', name: '熔岩史萊姆', image: '/images/monsters/evo/magma_blob.png', level: 10, hp: 260, maxHp: 260, atk: 31, shield: 1, maxShield: 1 }],
          [{ id: 'demon_imp', name: '火山先鋒惡魔', image: '/images/monsters/evo/demon_imp.png', level: 11, hp: 320, maxHp: 320, atk: 35, shield: 1, maxShield: 1 }],
        ],
        enemies: [
          { id: 'demon_imp', name: '火山先鋒惡魔', image: '/images/monsters/evo/demon_imp.png', level: 11, hp: 320, maxHp: 320, atk: 35, shield: 1, maxShield: 1 },
        ],
      },
      {
        id: 'volcano-2',
        worldId: 'volcano',
        stage: 'stage2_elite',
        title: '2-2 年獸雙煞',
        subtitle: '3 波推進戰・Lv.11~13・含 1 干擾詞',
        rewardExp: 120,
        partnerExp: 55,
        requires: ['volcano-1'],
        firstClearArmor: 'star_cloak',
        shardDrop: { weaponId: 'flame_blade', count: 1 },
        waves: [
          [{ id: 'magma_blob', name: '熾熱岩漿怪', image: '/images/monsters/evo/magma_blob.png', level: 11, hp: 245, maxHp: 245, atk: 30, shield: 1, maxShield: 1 }],
          [{ id: 'demon_imp', name: '赤焰小惡魔', image: '/images/monsters/evo/demon_imp.png', level: 12, hp: 285, maxHp: 285, atk: 33, shield: 1, maxShield: 1 }],
          [{ id: 'nian_beast', name: '赤焰年獸統領', image: '/images/monsters/evo/nian_beast.png', level: 13, hp: 360, maxHp: 360, atk: 38, shield: 2, maxShield: 2 }],
        ],
        enemies: [
          { id: 'nian_beast', name: '赤焰年獸統領', image: '/images/monsters/evo/nian_beast.png', level: 13, hp: 360, maxHp: 360, atk: 38, shield: 2, maxShield: 2 },
        ],
      },
      {
        id: 'volcano-boss',
        worldId: 'volcano',
        stage: 'stage3_boss',
        title: '2-BOSS 煉獄炎魔領主',
        subtitle: '3 波推進魔王戰・Lv.13~15・含 2 干擾詞',
        rewardExp: 195,
        partnerExp: 85,
        requires: ['volcano-1', 'volcano-2'],
        firstClearAccessory: 'wisdom_charm',
        shardDrop: { weaponId: 'abyss_excalibur', count: 1 },
        waves: [
          [{ id: 'magma_blob', name: '熔岩突擊兵', image: '/images/monsters/evo/magma_blob.png', level: 13, hp: 270, maxHp: 270, atk: 33, shield: 1, maxShield: 1 }],
          [{ id: 'nian_beast', name: '烈焰近衛軍', image: '/images/monsters/evo/nian_beast.png', level: 14, hp: 310, maxHp: 310, atk: 36, shield: 2, maxShield: 2 }],
          [{ id: 'boss_flame', name: '煉獄炎魔領主', image: '/images/monsters/cutout/boss_flame.png', level: 15, hp: 460, maxHp: 460, atk: 42, shield: 3, maxShield: 3 }],
        ],
        enemies: [
          { id: 'boss_flame', name: '煉獄炎魔領主', image: '/images/monsters/cutout/boss_flame.png', level: 15, hp: 460, maxHp: 460, atk: 42, shield: 3, maxShield: 3 },
        ],
      },
    ],
  },
  {
    id: 'sky',
    name: '雷暴天空城',
    icon: '⛈️',
    themeBg: 'from-sky-50 to-indigo-50 border-sky-200',
    desc: '擊敗炎魔領主後升空推進，迎戰蒼穹雷霆魔王！',
    stages: [
      {
        id: 'sky-1',
        worldId: 'sky',
        stage: 'stage1_monster',
        title: '3-1 雲端巡邏隊',
        subtitle: '3 波推進戰・Lv.16~18・聽音排句',
        rewardExp: 115,
        partnerExp: 55,
        requires: ['volcano-boss'],
        potionDrop: 'large_potion',
        waves: [
          [{ id: 'cloud_puff', name: '雲朵精靈', image: '/images/monsters/evo/cloud_puff.png', level: 16, hp: 290, maxHp: 290, atk: 36, shield: 0, maxShield: 0 }],
          [{ id: 'astro_turtle', name: '太空重甲龜', image: '/images/monsters/new/astro_turtle.png', level: 17, hp: 340, maxHp: 340, atk: 39, shield: 1, maxShield: 1 }],
          [{ id: 'wind_slime', name: '疾風雲端隊長', image: '/images/monsters/evo/wind_slime.png', level: 18, hp: 410, maxHp: 410, atk: 44, shield: 2, maxShield: 2 }],
        ],
        enemies: [
          { id: 'wind_slime', name: '疾風雲端隊長', image: '/images/monsters/evo/wind_slime.png', level: 18, hp: 410, maxHp: 410, atk: 44, shield: 2, maxShield: 2 },
        ],
      },
      {
        id: 'sky-2',
        worldId: 'sky',
        stage: 'stage2_elite',
        title: '3-2 雷霆禁衛軍',
        subtitle: '3 波推進戰・Lv.18~20・含 1 干擾詞',
        rewardExp: 155,
        partnerExp: 70,
        requires: ['sky-1'],
        shardDrop: { weaponId: 'abyss_excalibur', count: 1 },
        waves: [
          [{ id: 'wind_slime', name: '疾風史萊姆', image: '/images/monsters/evo/wind_slime.png', level: 18, hp: 320, maxHp: 320, atk: 38, shield: 1, maxShield: 1 }],
          [{ id: 'robo_scout', name: '天空鋼鐵哨兵', image: '/images/monsters/evo/robo_scout.png', level: 19, hp: 370, maxHp: 370, atk: 41, shield: 2, maxShield: 2 }],
          [{ id: 'storm_lord', name: '雷暴領主', image: '/images/monsters/evo/storm_lord.png', level: 20, hp: 460, maxHp: 460, atk: 46, shield: 2, maxShield: 2 }],
        ],
        enemies: [
          { id: 'storm_lord', name: '雷暴領主', image: '/images/monsters/evo/storm_lord.png', level: 20, hp: 460, maxHp: 460, atk: 46, shield: 2, maxShield: 2 },
        ],
      },
      {
        id: 'sky-boss',
        worldId: 'sky',
        stage: 'stage3_boss',
        title: '3-BOSS 蒼穹雷霆魔王',
        subtitle: '3 波推進魔王戰・Lv.20~22・含 2 干擾詞',
        rewardExp: 240,
        partnerExp: 105,
        requires: ['sky-1', 'sky-2'],
        firstClearArmor: 'dragon_plate',
        shardDrop: { weaponId: 'abyss_excalibur', count: 2 },
        waves: [
          [{ id: 'robo_scout', name: '雷霆鋼鐵哨兵', image: '/images/monsters/evo/robo_scout.png', level: 20, hp: 350, maxHp: 350, atk: 41, shield: 1, maxShield: 1 }],
          [{ id: 'storm_lord', name: '雷暴親衛長', image: '/images/monsters/evo/storm_lord.png', level: 21, hp: 400, maxHp: 400, atk: 44, shield: 2, maxShield: 2 }],
          [{ id: 'boss_storm', name: '蒼穹雷霆魔王', image: '/images/monsters/cutout/boss_storm.png', level: 22, hp: 580, maxHp: 580, atk: 50, shield: 3, maxShield: 3 }],
        ],
        enemies: [
          { id: 'boss_storm', name: '蒼穹雷霆魔王', image: '/images/monsters/cutout/boss_storm.png', level: 22, hp: 580, maxHp: 580, atk: 50, shield: 3, maxShield: 3 },
        ],
      },
    ],
  },
  {
    id: 'abyss',
    name: '星際深淵',
    icon: '🌌',
    themeBg: 'from-purple-50 to-fuchsia-50 border-purple-200',
    desc: '最終試煉之地・三波連戰收集深淵聖劍碎片迎戰暗黑龍王！',
    stages: [
      {
        id: 'abyss-1',
        worldId: 'abyss',
        stage: 'stage1_monster',
        title: '4-1 星際前哨站',
        subtitle: '3 波推進戰・Lv.23~25・聽音排句',
        rewardExp: 145,
        partnerExp: 70,
        requires: ['sky-boss'],
        shardDrop: { weaponId: 'abyss_excalibur', count: 1 },
        waves: [
          [{ id: 'space_jelly', name: '太空水母', image: '/images/monsters/evo/space_jelly.png', level: 23, hp: 370, maxHp: 370, atk: 44, shield: 1, maxShield: 1 }],
          [{ id: 'robo_scout', name: '深淵鋼鐵兵', image: '/images/monsters/evo/robo_scout.png', level: 24, hp: 430, maxHp: 430, atk: 47, shield: 1, maxShield: 1 }],
          [{ id: 'ufo_rider', name: '星際前哨指揮官', image: '/images/monsters/evo/ufo_rider.png', level: 25, hp: 520, maxHp: 520, atk: 52, shield: 2, maxShield: 2 }],
        ],
        enemies: [
          { id: 'ufo_rider', name: '星際前哨指揮官', image: '/images/monsters/evo/ufo_rider.png', level: 25, hp: 520, maxHp: 520, atk: 52, shield: 2, maxShield: 2 },
        ],
      },
      {
        id: 'abyss-2',
        worldId: 'abyss',
        stage: 'stage2_elite',
        title: '4-2 深淵守護者',
        subtitle: '3 波推進戰・Lv.26~28・含 1 干擾詞',
        rewardExp: 195,
        partnerExp: 90,
        requires: ['abyss-1'],
        shardDrop: { weaponId: 'abyss_excalibur', count: 1 },
        waves: [
          [{ id: 'space_jelly', name: '虛空電漿水母', image: '/images/monsters/evo/space_jelly.png', level: 26, hp: 405, maxHp: 405, atk: 46, shield: 1, maxShield: 1 }],
          [{ id: 'comet_fox', name: '彗星妖狐', image: '/images/monsters/evo/comet_fox.png', level: 27, hp: 465, maxHp: 465, atk: 49, shield: 2, maxShield: 2 }],
          [{ id: 'ufo_rider', name: '深淵幽浮騎士', image: '/images/monsters/evo/ufo_rider.png', level: 28, hp: 580, maxHp: 580, atk: 55, shield: 2, maxShield: 2 }],
        ],
        enemies: [
          { id: 'ufo_rider', name: '深淵幽浮騎士', image: '/images/monsters/evo/ufo_rider.png', level: 28, hp: 580, maxHp: 580, atk: 55, shield: 2, maxShield: 2 },
        ],
      },
      {
        id: 'abyss-boss',
        worldId: 'abyss',
        stage: 'stage3_boss',
        title: '4-BOSS 週考暗黑龍王',
        subtitle: '最終 3 波魔王戰・Lv.28~30・含 2 干擾詞',
        rewardExp: 320,
        partnerExp: 140,
        requires: ['abyss-1', 'abyss-2'],
        firstClearAccessory: 'hero_crown',
        shardDrop: { weaponId: 'abyss_excalibur', count: 2 },
        waves: [
          [{ id: 'comet_fox', name: '深淵妖狐侍衛', image: '/images/monsters/evo/comet_fox.png', level: 28, hp: 440, maxHp: 440, atk: 49, shield: 2, maxShield: 2 }],
          [{ id: 'boss_ufo', name: '星際幽浮霸主', image: '/images/monsters/cutout/boss_ufo.png', level: 29, hp: 500, maxHp: 500, atk: 52, shield: 2, maxShield: 2 }],
          [{ id: 'boss_dragon', name: '週考暗黑龍王', image: '/images/monsters/cutout/boss_dragon.png', level: 30, hp: 720, maxHp: 720, atk: 60, shield: 3, maxShield: 3 }],
        ],
        enemies: [
          { id: 'boss_dragon', name: '週考暗黑龍王', image: '/images/monsters/cutout/boss_dragon.png', level: 30, hp: 720, maxHp: 720, atk: 60, shield: 3, maxShield: 3 },
        ],
      },
    ],
  },
];

/** 依關卡 ID 查找定義 */
export function findStageNode(stageNodeId: string): StageNodeDef | undefined {
  for (const world of WORLD_MAP) {
    const found = world.stages.find((s) => s.id === stageNodeId);
    if (found) return found;
  }
  return undefined;
}

/** 檢查某關卡是否已解鎖（打完小兵才解鎖魔王、打完前世界魔王才解鎖下一個世界） */
export function isStageUnlocked(stageNode: StageNodeDef, clearedStages: string[]): boolean {
  return stageNode.requires.every((reqId) => clearedStages.includes(reqId));
}

/** 使用稀有武器碎片合成完整武器 */
export function craftWeaponFromShards(
  save: SentenceHeroSave,
  weaponId: WeaponId,
): { nextSave: SentenceHeroSave; crafted: boolean } {
  const def = WEAPONS[weaponId];
  if (!def.shardsRequired) return { nextSave: save, crafted: false };
  if (save.unlockedWeapons.includes(weaponId)) return { nextSave: save, crafted: false };

  const ownedShards = save.weaponShards[weaponId] ?? 0;
  if (ownedShards < def.shardsRequired) return { nextSave: save, crafted: false };

  return {
    crafted: true,
    nextSave: {
      ...save,
      unlockedWeapons: [...save.unlockedWeapons, weaponId],
      weaponShards: {
        ...save.weaponShards,
        [weaponId]: ownedShards - def.shardsRequired,
      },
      weaponId,
    },
  };
}
