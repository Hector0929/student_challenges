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
  enemies: Array<Omit<EnemyState, 'stage'>>;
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
    desc: '打倒森林小兵後，挑戰森之史萊姆王！',
    stages: [
      {
        id: 'forest-1',
        worldId: 'forest',
        stage: 'stage1_monster',
        title: '1-1 森林巡邏小兵',
        subtitle: '2 隻小怪聯手・基礎例句重組',
        rewardExp: 35,
        partnerExp: 20,
        requires: [],
        potionDrop: 'small_potion',
        enemies: [
          { id: 'slime_new', name: '草原史萊姆', image: '/images/monsters/slime_new.png', hp: 85, maxHp: 85, atk: 18, shield: 0, maxShield: 0 },
          { id: 'cactus_boy', name: '仙人掌小子', image: '/images/monsters/new/cactus_boy.png', hp: 95, maxHp: 95, atk: 20, shield: 0, maxShield: 0 },
        ],
      },
      {
        id: 'forest-2',
        worldId: 'forest',
        stage: 'stage2_elite',
        title: '1-2 苔原守衛軍',
        subtitle: '2 隻森林菁英・含 1 干擾詞',
        rewardExp: 55,
        partnerExp: 30,
        requires: ['forest-1'],
        firstClearArmor: 'knight_mail',
        shardDrop: { weaponId: 'flame_blade', count: 1 },
        enemies: [
          { id: 'lucky_clover', name: '幸運草精靈', image: '/images/monsters/lucky_clover.png', hp: 125, maxHp: 125, atk: 23, shield: 1, maxShield: 1 },
          { id: 'mossy_golem', name: '青苔魔像', image: '/images/monsters/evo/mossy_golem.png', hp: 145, maxHp: 145, atk: 25, shield: 1, maxShield: 1 },
        ],
      },
      {
        id: 'forest-boss',
        worldId: 'forest',
        stage: 'stage3_boss',
        title: '1-BOSS 森之史萊姆王',
        subtitle: '2 層護盾大魔王＋2 小兵・含 2 干擾詞',
        rewardExp: 90,
        partnerExp: 45,
        requires: ['forest-1', 'forest-2'],
        firstClearAccessory: 'scout_headband',
        shardDrop: { weaponId: 'flame_blade', count: 1 },
        enemies: [
          { id: 'boss_slime', name: '森之史萊姆王', image: '/images/monsters/cutout/boss_slime.png', hp: 210, maxHp: 210, atk: 30, shield: 2, maxShield: 2 },
          { id: 'balloon_pup', name: '氣球小犬', image: '/images/monsters/new/balloon_pup.png', hp: 110, maxHp: 110, atk: 22, shield: 0, maxShield: 0 },
          { id: 'mossy_golem', name: '青苔親衛', image: '/images/monsters/evo/mossy_golem.png', hp: 125, maxHp: 125, atk: 24, shield: 1, maxShield: 1 },
        ],
      },
    ],
  },
  {
    id: 'volcano',
    name: '烈焰火山',
    icon: '🌋',
    themeBg: 'from-orange-50 to-rose-50 border-orange-200',
    desc: '通關翡翠森林魔王後解鎖・收集烈焰魔劍碎片！',
    stages: [
      {
        id: 'volcano-1',
        worldId: 'volcano',
        stage: 'stage1_monster',
        title: '2-1 熔岩斥候隊',
        subtitle: '2 隻火系小兵・聽音排句',
        rewardExp: 50,
        partnerExp: 25,
        requires: ['forest-boss'],
        shardDrop: { weaponId: 'flame_blade', count: 1 },
        enemies: [
          { id: 'fire', name: '火焰小鳥', image: '/images/monsters/fire.png', hp: 120, maxHp: 120, atk: 25, shield: 0, maxShield: 0 },
          { id: 'magma_blob', name: '熔岩史萊姆', image: '/images/monsters/evo/magma_blob.png', hp: 135, maxHp: 135, atk: 27, shield: 0, maxShield: 0 },
        ],
      },
      {
        id: 'volcano-2',
        worldId: 'volcano',
        stage: 'stage2_elite',
        title: '2-2 年獸雙煞',
        subtitle: '2 隻赤焰菁英・含 1 干擾詞',
        rewardExp: 75,
        partnerExp: 35,
        requires: ['volcano-1'],
        firstClearArmor: 'star_cloak',
        shardDrop: { weaponId: 'flame_blade', count: 1 },
        enemies: [
          { id: 'demon_imp', name: '赤焰小惡魔', image: '/images/monsters/evo/demon_imp.png', hp: 165, maxHp: 165, atk: 30, shield: 1, maxShield: 1 },
          { id: 'nian_beast', name: '赤焰年獸', image: '/images/monsters/evo/nian_beast.png', hp: 185, maxHp: 185, atk: 33, shield: 1, maxShield: 1 },
        ],
      },
      {
        id: 'volcano-boss',
        worldId: 'volcano',
        stage: 'stage3_boss',
        title: '2-BOSS 煉獄炎魔領主',
        subtitle: '2 層護盾＋炎魔軍團・含 2 干擾詞',
        rewardExp: 120,
        partnerExp: 55,
        requires: ['volcano-1', 'volcano-2'],
        firstClearAccessory: 'wisdom_charm',
        shardDrop: { weaponId: 'abyss_excalibur', count: 1 },
        enemies: [
          { id: 'boss_flame', name: '煉獄炎魔領主', image: '/images/monsters/cutout/boss_flame.png', hp: 265, maxHp: 265, atk: 37, shield: 2, maxShield: 2 },
          { id: 'nian_beast', name: '烈焰護衛', image: '/images/monsters/evo/nian_beast.png', hp: 150, maxHp: 150, atk: 30, shield: 1, maxShield: 1 },
          { id: 'magma_blob', name: '熔岩突擊兵', image: '/images/monsters/evo/magma_blob.png', hp: 160, maxHp: 160, atk: 31, shield: 1, maxShield: 1 },
        ],
      },
    ],
  },
  {
    id: 'sky',
    name: '雷暴天空城',
    icon: '⛈️',
    themeBg: 'from-sky-50 to-indigo-50 border-sky-200',
    desc: '擊敗炎魔領主後升空挑戰蒼穹雷霆魔王！',
    stages: [
      {
        id: 'sky-1',
        worldId: 'sky',
        stage: 'stage1_monster',
        title: '3-1 雲端巡邏隊',
        subtitle: '2 隻天空小兵・聽音排句',
        rewardExp: 70,
        partnerExp: 35,
        requires: ['volcano-boss'],
        potionDrop: 'large_potion',
        enemies: [
          { id: 'cloud_puff', name: '雲朵精靈', image: '/images/monsters/evo/cloud_puff.png', hp: 160, maxHp: 160, atk: 33, shield: 0, maxShield: 0 },
          { id: 'astro_turtle', name: '太空小龜', image: '/images/monsters/new/astro_turtle.png', hp: 175, maxHp: 175, atk: 34, shield: 1, maxShield: 1 },
        ],
      },
      {
        id: 'sky-2',
        worldId: 'sky',
        stage: 'stage2_elite',
        title: '3-2 雷霆禁衛軍',
        subtitle: '2 隻風暴菁英・含 1 干擾詞',
        rewardExp: 95,
        partnerExp: 45,
        requires: ['sky-1'],
        shardDrop: { weaponId: 'abyss_excalibur', count: 1 },
        enemies: [
          { id: 'wind_slime', name: '疾風史萊姆', image: '/images/monsters/evo/wind_slime.png', hp: 200, maxHp: 200, atk: 37, shield: 1, maxShield: 1 },
          { id: 'storm_lord', name: '雷暴領主', image: '/images/monsters/evo/storm_lord.png', hp: 225, maxHp: 225, atk: 39, shield: 1, maxShield: 1 },
        ],
      },
      {
        id: 'sky-boss',
        worldId: 'sky',
        stage: 'stage3_boss',
        title: '3-BOSS 蒼穹雷霆魔王',
        subtitle: '2 層護盾＋雷霆軍團・含 2 干擾詞',
        rewardExp: 150,
        partnerExp: 70,
        requires: ['sky-1', 'sky-2'],
        firstClearArmor: 'dragon_plate',
        shardDrop: { weaponId: 'abyss_excalibur', count: 2 },
        enemies: [
          { id: 'boss_storm', name: '蒼穹雷霆魔王', image: '/images/monsters/cutout/boss_storm.png', hp: 320, maxHp: 320, atk: 44, shield: 2, maxShield: 2 },
          { id: 'storm_lord', name: '雷暴親衛', image: '/images/monsters/evo/storm_lord.png', hp: 190, maxHp: 190, atk: 38, shield: 1, maxShield: 1 },
          { id: 'robo_scout', name: '鋼鐵哨兵', image: '/images/monsters/evo/robo_scout.png', hp: 200, maxHp: 200, atk: 38, shield: 1, maxShield: 1 },
        ],
      },
    ],
  },
  {
    id: 'abyss',
    name: '星際深淵',
    icon: '🌌',
    themeBg: 'from-purple-50 to-fuchsia-50 border-purple-200',
    desc: '最終試煉之地・收集深淵聖劍碎片迎戰暗黑龍王！',
    stages: [
      {
        id: 'abyss-1',
        worldId: 'abyss',
        stage: 'stage1_monster',
        title: '4-1 星際前哨站',
        subtitle: '2 隻星際小兵・聽音排句',
        rewardExp: 90,
        partnerExp: 45,
        requires: ['sky-boss'],
        shardDrop: { weaponId: 'abyss_excalibur', count: 1 },
        enemies: [
          { id: 'space_jelly', name: '太空水母', image: '/images/monsters/evo/space_jelly.png', hp: 200, maxHp: 200, atk: 38, shield: 1, maxShield: 1 },
          { id: 'robo_scout', name: '鋼鐵偵察兵', image: '/images/monsters/evo/robo_scout.png', hp: 220, maxHp: 220, atk: 41, shield: 1, maxShield: 1 },
        ],
      },
      {
        id: 'abyss-2',
        worldId: 'abyss',
        stage: 'stage2_elite',
        title: '4-2 深淵守護者',
        subtitle: '2 隻宇宙菁英・含 1 干擾詞',
        rewardExp: 120,
        partnerExp: 60,
        requires: ['abyss-1'],
        shardDrop: { weaponId: 'abyss_excalibur', count: 1 },
        enemies: [
          { id: 'comet_fox', name: '彗星妖狐', image: '/images/monsters/evo/comet_fox.png', hp: 245, maxHp: 245, atk: 44, shield: 1, maxShield: 1 },
          { id: 'ufo_rider', name: '幽浮騎士', image: '/images/monsters/evo/ufo_rider.png', hp: 265, maxHp: 265, atk: 46, shield: 1, maxShield: 1 },
        ],
      },
      {
        id: 'abyss-boss',
        worldId: 'abyss',
        stage: 'stage3_boss',
        title: '4-BOSS 週考暗黑龍王',
        subtitle: '最終魔王軍團・含 2 干擾詞',
        rewardExp: 200,
        partnerExp: 90,
        requires: ['abyss-1', 'abyss-2'],
        firstClearAccessory: 'hero_crown',
        shardDrop: { weaponId: 'abyss_excalibur', count: 2 },
        enemies: [
          { id: 'boss_dragon', name: '週考暗黑龍王', image: '/images/monsters/cutout/boss_dragon.png', hp: 390, maxHp: 390, atk: 52, shield: 2, maxShield: 2 },
          { id: 'boss_ufo', name: '星際幽浮霸主', image: '/images/monsters/cutout/boss_ufo.png', hp: 235, maxHp: 235, atk: 46, shield: 1, maxShield: 1 },
          { id: 'comet_fox', name: '深淵妖狐', image: '/images/monsters/evo/comet_fox.png', hp: 240, maxHp: 240, atk: 46, shield: 1, maxShield: 1 },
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
