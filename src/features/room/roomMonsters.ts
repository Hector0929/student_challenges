/**
 * 房間裡能擺的怪獸：單字闖關收服的夥伴＋怪獸塔收集到的怪獸。
 *
 * 單字闖關是獨立的 HTML 遊戲（public/games/word_quest.html），存檔在 game_saves 的 JSON 裡，
 * 這裡複製一份它的怪獸目錄（id、名字、圖片）。roomMonsters.test.ts 會比對兩邊，遊戲新增怪獸時測試會提醒要補上。
 */

export interface RoomMonster {
    /** 房間存檔用的 key：wq:<id>（單字闖關）或 tw:<id>（怪獸塔） */
    key: string;
    name: string;
    img: string;
}

interface WqMonster {
    id: string;
    name: string;
    img: string;
    /** 進化後的名字；圖片固定在 /images/monsters/evo/<id>.png */
    evo?: string;
}

export const WORD_QUEST_MONSTERS: WqMonster[] = [
    { id: 'penguin_knight', name: '企鵝騎士', img: '/images/monsters/new/penguin_knight.png', evo: '聖盾企鵝' },
    { id: 'phoenix_chick', name: '火鳳雛', img: '/images/monsters/new/phoenix_chick.png', evo: '烈焰鳳凰' },
    { id: 'moon_bunny', name: '月光兔', img: '/images/monsters/new/moon_bunny.png', evo: '新月兔仙' },
    { id: 'star_bit', name: '星星方塊', img: '/images/monsters/new/star_bit.png', evo: '閃耀星星' },
    { id: 'valentine_diamond', name: '愛心鑽石', img: '/images/monsters/new/valentine_diamond.png', evo: '天使愛心鑽' },
    { id: 'ufo_king', name: '飛碟騎士王', img: '/images/monsters/evolved/evolved_ufo_rider.png' },
    { id: 'mushroom_kin', name: '蘑菇仔', img: '/images/monsters/new/mushroom_kin.png', evo: '蘑菇長老' },
    { id: 'cactus_boy', name: '仙人掌牛仔', img: '/images/monsters/new/cactus_boy.png', evo: '仙人掌警長' },
    { id: 'wind_slime', name: '旋風史萊姆', img: '/images/monsters/new/wind_slime.png', evo: '龍捲風史萊姆' },
    { id: 'mossy_golem', name: '青苔石像', img: '/images/monsters/new/mossy_golem.png', evo: '森林巨像' },
    { id: 'ice_cube_slime', name: '冰塊史萊姆', img: '/images/monsters/new/ice_cube_slime.png', evo: '冰晶王' },
    { id: 'mystic_water', name: '水晶小妖', img: '/images/monsters/new/mystic_water.png', evo: '水晶法師' },
    { id: 'sand_castle_crab', name: '沙堡蟹', img: '/images/monsters/new/sand_castle_crab.png', evo: '城堡蟹將軍' },
    { id: 'cloud_puff', name: '棉花雲', img: '/images/monsters/new/cloud_puff.png', evo: '彩虹雲' },
    { id: 'magma_blob', name: '岩漿球', img: '/images/monsters/new/magma_blob.png', evo: '黑曜岩漿獸' },
    { id: 'demon_imp', name: '小惡魔', img: '/images/monsters/new/demon_imp.png', evo: '火焰小魔王' },
    { id: 'nian_beast', name: '年獸', img: '/images/monsters/new/nian_beast.png', evo: '金鬃年獸' },
    { id: 'gold_mimic', name: '寶箱怪', img: '/images/monsters/new/gold_mimic.png', evo: '黃金寶藏龍' },
    { id: 'storm_lord', name: '烏雲怪', img: '/images/monsters/new/storm_lord.png', evo: '雷暴魔方' },
    { id: 'ufo_rider', name: '外星飛碟', img: '/images/monsters/new/ufo_rider.png', evo: '雙層飛碟' },
    { id: 'thunder_mouse', name: '閃電鼠', img: '/images/monsters/new/thunder_mouse.png', evo: '發電鼠' },
    { id: 'clock_owl', name: '時鐘貓頭鷹', img: '/images/monsters/new/clock_owl.png', evo: '懷錶博士鴞' },
    { id: 'rainbow_snail', name: '彩虹蝸牛', img: '/images/monsters/new/rainbow_snail.png', evo: '水晶彩虹蝸牛' },
    { id: 'balloon_pup', name: '氣球小狗', img: '/images/monsters/new/balloon_pup.png', evo: '嘉年華氣球犬' },
    { id: 'temple_cat', name: '黃金神殿貓', img: '/images/monsters/new/temple_cat.png', evo: '神殿貓戰士' },
    { id: 'lantern_spirit', name: '燈籠精靈', img: '/images/monsters/new/lantern_spirit.png', evo: '寶塔燈籠' },
    { id: 'comet_fox', name: '彗星狐', img: '/images/monsters/new/comet_fox.png', evo: '星座天狐' },
    { id: 'space_jelly', name: '太空水母', img: '/images/monsters/new/space_jelly.png', evo: '太空站水母' },
    { id: 'astro_turtle', name: '小行星龜', img: '/images/monsters/new/astro_turtle.png', evo: '小行星基地龜' },
    { id: 'robo_scout', name: '機器人偵察兵', img: '/images/monsters/new/robo_scout.png', evo: '噴射機甲' },
    { id: 'boss_slime', name: '翡翠巨岩獸', img: '/images/monsters/cutout/boss_slime.png' },
    { id: 'boss_water', name: '珊瑚海龍王', img: '/images/monsters/cutout/boss_water.png' },
    { id: 'boss_flame', name: '烈焰火鳳', img: '/images/monsters/cutout/boss_flame.png' },
    { id: 'boss_storm', name: '雷霆烏雲王', img: '/images/monsters/cutout/boss_storm.png' },
    { id: 'boss_dragon', name: '彩虹飛龍', img: '/images/monsters/cutout/boss_dragon.png' },
    { id: 'boss_ufo', name: '星際指揮官', img: '/images/monsters/cutout/boss_ufo.png' },
];
const WQ_BY_ID = new Map(WORD_QUEST_MONSTERS.map((m) => [m.id, m]));
/** 遊戲裡一開始就擁有的三隻（見 word_quest.html 的 STARTERS） */
const WQ_STARTERS = ['penguin_knight', 'phoenix_chick', 'moon_bunny'];

const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);

/** 從單字闖關的存檔讀出已收服的怪獸（star ≥ 1）；進化過的換成進化後的名字和圖 */
export function monstersFromWordQuest(save: unknown): RoomMonster[] {
    if (!isObj(save)) return [];
    const mons = isObj(save.mons) ? save.mons : {};
    const owned = new Map<string, boolean>(); // id → 是否進化
    for (const id of WQ_STARTERS) owned.set(id, false);
    for (const [id, v] of Object.entries(mons)) {
        if (!WQ_BY_ID.has(id) || !isObj(v)) continue;
        if ((Number(v.star) || 0) >= 1 || WQ_STARTERS.includes(id)) owned.set(id, v.evo === true);
    }
    return WORD_QUEST_MONSTERS.filter((m) => owned.has(m.id)).map((m) => {
        const evo = owned.get(m.id) && m.evo;
        return { key: `wq:${m.id}`, name: evo || m.name, img: evo ? `/images/monsters/evo/${m.id}.png` : m.img };
    });
}

/** 怪獸塔的收集（monsters_collected，egg: 開頭的是還沒孵化的蛋） */
export function monstersFromTower(collected: readonly string[] | null | undefined, catalog: Record<string, { name: string; image: string }>): RoomMonster[] {
    const seen = new Set<string>();
    const out: RoomMonster[] = [];
    for (const id of collected ?? []) {
        if (id.startsWith('egg:') || seen.has(id) || !Object.prototype.hasOwnProperty.call(catalog, id)) continue;
        seen.add(id);
        out.push({ key: `tw:${id}`, name: catalog[id].name, img: catalog[id].image });
    }
    return out;
}

/** 合併兩邊；同一張圖（例如兩邊都有的年獸）只留一隻 */
export function mergeMonsters(...lists: RoomMonster[][]): RoomMonster[] {
    const imgs = new Set<string>();
    const out: RoomMonster[] = [];
    for (const m of lists.flat()) {
        if (imgs.has(m.img)) continue;
        imgs.add(m.img);
        out.push(m);
    }
    return out;
}
