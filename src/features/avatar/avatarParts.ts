/**
 * 捏臉頭像：部件資料與 SVG 繪製（1:3 全身比例 ＋ 3D Low-Poly 無黑邊積木風格）。
 * 頭像是 200×200 的全身小人（頭高 56px、全長 168px，頭身比 1:3），全部由這裡的路徑即時畫出來，
 * 資料庫只存「每一類選了哪一個」（AvatarConfig 格式完全相容）。
 * 新增部件時只能往後加、不要改 id，已經存好的頭像才不會變樣。
 * 標了 later 的部件要在裝扮小舖用星幣買（features/cosmetics），隨機捏臉不會抽到。
 */

import type { SeasonId } from '../cosmetics/cosmetics';

export interface AvatarConfig {
    v: 1;
    face: string;
    skin: number;
    hair: string;
    hairColor: number;
    eyes: string;
    mouth: string;
    cheek: string;
    outfit: string;
    outfitColor: number;
    hat: string;
    hatColor: number;
    faceAcc: string;
    bg: number;
}

export interface AvatarPart {
    id: string;
    name: string;
    /** 要在裝扮小舖用星幣買 */
    later?: boolean;
    /** 魔王寶物：打倒單字闖關這個世界（world id）的魔王才拿得到，不能買 */
    boss?: string;
    /** 季節限定：只在這個檔期才買得到（也要標 later） */
    season?: SeasonId;
}

const EYE_INK = '#3A2820'; // 五官深色（無外框，僅用於眼睛、嘴巴與眼鏡框）

export const SKIN = ['#FFE3CC', '#F9CDA8', '#EBB38A', '#CF9266', '#A06A47', '#6E4732'];
export const HAIR_COLORS = ['#3A2A24', '#6B4430', '#A8682F', '#EDBE52', '#DB6A3E', '#8E6CCF', '#4FA3E0', '#FF8FB8'];
export const CLOTH = ['#FF7A6B', '#FFB547', '#6CC56E', '#4FA3E0', '#9C7BE6', '#FF8FB8', '#46557A', '#F7F3FF'];
export const BG = ['#A8DF8E', '#F5B85C', '#B6B7F5', '#E7BFF2', '#9FD8F5', '#FFD3A3'];
export const BG_NAMES = ['草地綠', '橘子', '薰衣草', '粉紫', '天空藍', '杏桃'];

const darker = (hex: string, k = 0.82) =>
    '#' + [1, 3, 5].map((i) => Math.max(0, Math.min(255, Math.round(parseInt(hex.slice(i, i + 2), 16) * k))).toString(16).padStart(2, '0')).join('');

const lighter = (hex: string, k = 1.12) =>
    '#' +
    [1, 3, 5]
        .map((i) => {
            const v = parseInt(hex.slice(i, i + 2), 16);
            return Math.max(0, Math.min(255, Math.round(v + (255 - v) * (k - 1)))).toString(16).padStart(2, '0');
        })
        .join('');

function star(cx: number, cy: number, R: number, r: number) {
    let d = '';
    for (let k = 0; k < 10; k++) {
        const a = -Math.PI / 2 + (k * Math.PI) / 5;
        const rr = k % 2 ? r : R;
        d += `${k ? 'L' : 'M'}${(cx + Math.cos(a) * rr).toFixed(1)} ${(cy + Math.sin(a) * rr).toFixed(1)} `;
    }
    return d + 'Z';
}

/* ---------- 臉型（1:3 比例：頭頂 y=24，下巴 y=80，中心 (100,52)） ---------- */
export const FACES: (AvatarPart & { d: string; shadeD: string; ear: number })[] = [
    {
        id: 'round',
        name: '圓圓臉',
        d: 'M100 24 L118 26 L130 36 L132 54 L128 70 L116 79 L100 81 L84 79 L72 70 L68 54 L70 36 L82 26 Z',
        shadeD: 'M100 24 L118 26 L130 36 L132 54 L128 70 L116 79 L100 81 L106 72 L114 54 L110 34 Z',
        ear: 32,
    },
    {
        id: 'oval',
        name: '蛋形臉',
        d: 'M100 22 L116 25 L128 36 L129 54 L124 72 L113 81 L100 83 L87 81 L76 72 L71 54 L72 36 L84 25 Z',
        shadeD: 'M100 22 L116 25 L128 36 L129 54 L124 72 L113 81 L100 83 L106 72 L112 54 L109 34 Z',
        ear: 30,
    },
    {
        id: 'bun',
        name: '包子臉',
        d: 'M100 25 L118 27 L131 38 L135 58 L130 73 L116 80 L100 81 L84 80 L70 73 L65 58 L69 38 L82 27 Z',
        shadeD: 'M100 25 L118 27 L131 38 L135 58 L130 73 L116 80 L100 81 L107 72 L115 56 L110 35 Z',
        ear: 34,
    },
    {
        id: 'square',
        name: '方圓臉',
        d: 'M80 24 L120 24 L131 34 L131 68 L120 80 L80 80 L69 68 L69 34 Z',
        shadeD: 'M102 24 L120 24 L131 34 L131 68 L120 80 L102 80 L114 68 L114 34 Z',
        ear: 32,
    },
    {
        id: 'heart',
        name: '尖下巴',
        d: 'M100 24 L119 26 L131 37 L131 54 L122 71 L100 83 L78 71 L69 54 L69 37 L81 26 Z',
        shadeD: 'M100 24 L119 26 L131 37 L131 54 L122 71 L100 83 L106 70 L113 52 L110 34 Z',
        ear: 32,
    },
];

/* ---------- 眼睛／嘴巴／臉頰（中心區域 y=52..72） ---------- */
type Drawn = AvatarPart & { svg: () => string };
const twoEyes = (f: (x: number) => string) => [88, 112].map(f).join('');
export const EYES: Drawn[] = [
    { id: 'dot', name: '圓眼', svg: () => twoEyes((x) => `<circle cx="${x}" cy="54" r="4.2" fill="${EYE_INK}"/><circle cx="${x - 1.4}" cy="52.5" r="1.5" fill="#fff"/>`) },
    { id: 'big', name: '閃亮大眼', svg: () => twoEyes((x) => `<ellipse cx="${x}" cy="54" rx="5.2" ry="6.5" fill="${EYE_INK}"/><circle cx="${x - 1.8}" cy="51.2" r="2.1" fill="#fff"/><circle cx="${x + 1.8}" cy="56.8" r="1.1" fill="#fff"/>`) },
    { id: 'happy', name: '笑瞇瞇', svg: () => twoEyes((x) => `<path d="M${x - 5} 55 Q${x} 48 ${x + 5} 55" fill="none" stroke="${EYE_INK}" stroke-width="2.8" stroke-linecap="round"/>`) },
    { id: 'wink', name: '眨眨眼', svg: () => `<circle cx="88" cy="54" r="4.2" fill="${EYE_INK}"/><circle cx="86.6" cy="52.5" r="1.5" fill="#fff"/><path d="M107 54 L117 51 M107 54 L117 57" fill="none" stroke="${EYE_INK}" stroke-width="2.6" stroke-linecap="round"/>` },
    { id: 'sleepy', name: '愛睏眼', svg: () => twoEyes((x) => `<path d="M${x - 5} 53 Q${x} 58 ${x + 5} 53" fill="none" stroke="${EYE_INK}" stroke-width="2.8" stroke-linecap="round"/>`) },
    { id: 'star', name: '星星眼', svg: () => twoEyes((x) => `<path d="${star(x, 54, 6.2, 2.9)}" fill="#FFD23F"/>`) },
    { id: 'cool', name: '酷酷眼', later: true, svg: () => twoEyes((x) => `<polygon points="${x - 6},51 ${x + 6},51 ${x + 4.5},56 ${x - 4.5},56" fill="${EYE_INK}"/>`) },
];
export const MOUTHS: Drawn[] = [
    { id: 'smile', name: '微笑', svg: () => `<path d="M93 67 Q100 73 107 67" fill="none" stroke="${EYE_INK}" stroke-width="2.6" stroke-linecap="round"/>` },
    { id: 'grin', name: '哈哈笑', svg: () => `<path d="M91 65 L109 65 Q108 76 100 76 Q92 76 91 65 Z" fill="#B5434F"/><path d="M95 73 Q100 70 105 73 Q103 75.5 100 75.5 Q97 75.5 95 73 Z" fill="#FF8C9B"/>` },
    { id: 'tongue', name: '吐舌頭', svg: () => `<path d="M93 66 Q100 72 107 66" fill="none" stroke="${EYE_INK}" stroke-width="2.6" stroke-linecap="round"/><path d="M99 69 Q99 76 103.5 76 Q107.5 76 107 69 Z" fill="#FF8C9B"/>` },
    { id: 'oh', name: '驚訝', svg: () => `<ellipse cx="100" cy="69" rx="4" ry="5" fill="#B5434F"/>` },
    { id: 'smirk', name: '得意', svg: () => `<path d="M94 69 Q102 71 108 65" fill="none" stroke="${EYE_INK}" stroke-width="2.6" stroke-linecap="round"/>` },
    { id: 'cat', name: '貓咪嘴', svg: () => `<path d="M92 67 Q96 71.5 100 67 Q104 71.5 108 67" fill="none" stroke="${EYE_INK}" stroke-width="2.4" stroke-linecap="round"/>` },
];
const blush = `<polygon points="75,61 85,60 86,65 76,66" fill="#FF8FA3" opacity=".6"/><polygon points="115,60 125,61 124,66 114,65" fill="#FF8FA3" opacity=".6"/>`;
const freckles = [[77, 61], [81, 64], [84, 61], [116, 61], [119, 64], [123, 61]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="1.2" fill="#A5714F"/>`).join('');
export const CHEEKS: Drawn[] = [
    { id: 'none', name: '沒有', svg: () => '' },
    { id: 'blush', name: '腮紅', svg: () => blush },
    { id: 'freckle', name: '小雀斑', svg: () => freckles },
    { id: 'both', name: '腮紅＋雀斑', svg: () => blush + freckles },
];

/* ---------- 髮型（Low-Poly 多邊形切面：back 在頭後，front 在頭頂） ---------- */
export const HAIRS: (AvatarPart & { front: string; shade?: string; back?: string; tie?: [number, number] })[] = [
    {
        id: 'spiky',
        name: '刺刺頭',
        front: 'M66 52 L65 34 L75 24 L80 12 L90 21 L100 9 L110 21 L120 12 L125 24 L135 34 L134 52 L128 38 L120 43 L113 33 L105 40 L100 30 L95 40 L87 33 L80 43 L72 38 Z',
        shade: 'M100 9 L110 21 L120 12 L125 24 L135 34 L134 52 L128 38 L120 43 L113 33 L105 40 L100 30 Z',
    },
    {
        id: 'bowl',
        name: '西瓜皮',
        front: 'M65 52 L66 34 L77 21 L100 18 L123 21 L134 34 L135 52 L128 42 L72 42 Z',
        shade: 'M100 18 L123 21 L134 34 L135 52 L128 42 L100 42 Z',
    },
    {
        id: 'side',
        name: '旁分短髮',
        front: 'M66 51 L66 33 L78 20 L102 18 L123 21 L134 34 L134 51 L128 38 L115 41 L92 40 L78 35 L71 42 Z',
        shade: 'M102 18 L123 21 L134 34 L134 51 L128 38 L115 41 L102 40 Z',
    },
    {
        id: 'buzz',
        name: '小平頭',
        front: 'M68 46 L70 31 L82 22 L100 20 L118 22 L130 31 L132 46 L121 36 L100 34 L79 36 Z',
        shade: 'M100 20 L118 22 L130 31 L132 46 L121 36 L100 34 Z',
    },
    {
        id: 'bob',
        name: '妹妹頭',
        back: 'M62 48 L64 28 L80 18 L100 18 L120 18 L136 28 L138 48 L140 78 L128 82 L72 82 L60 78 Z',
        front: 'M66 49 L67 32 L79 20 L100 18 L121 20 L133 32 L134 49 L126 39 L74 39 Z',
        shade: 'M100 18 L121 20 L133 32 L134 49 L126 39 L100 39 Z',
    },
    {
        id: 'pony',
        name: '馬尾',
        back: 'M126 32 L148 26 L156 46 L149 68 L137 70 L139 54 L132 42 Z',
        front: 'M66 50 L67 32 L79 20 L100 18 L121 20 L133 32 L134 49 L124 38 L106 35 L84 38 Z',
        shade: 'M100 18 L121 20 L133 32 L134 49 L124 38 L106 35 L100 35 Z',
        tie: [134, 35],
    },
    {
        id: 'buns',
        name: '雙丸子',
        back: 'M56 26 L66 16 L78 20 L80 32 L68 38 L56 34 Z M144 26 L134 16 L122 20 L120 32 L132 38 L144 34 Z',
        front: 'M66 50 L67 32 L79 20 L100 18 L121 20 L133 32 L134 50 L125 38 L108 36 L100 42 L92 36 L75 38 Z',
        shade: 'M100 18 L121 20 L133 32 L134 50 L125 38 L108 36 L100 42 Z',
    },
    {
        id: 'long',
        name: '長直髮',
        back: 'M63 48 L65 28 L80 18 L100 18 L120 18 L135 28 L137 48 L142 112 L126 116 L74 116 L58 112 Z',
        front: 'M66 52 L67 32 L79 20 L100 18 L121 20 L133 32 L134 52 L126 37 L100 31 L74 37 Z',
        shade: 'M100 18 L121 20 L133 32 L134 52 L126 37 L100 31 Z',
    },
    {
        id: 'curly',
        name: '捲捲頭',
        front: 'M64 52 L57 44 L61 32 L68 28 L72 19 L84 18 L92 13 L108 13 L116 18 L128 19 L132 28 L139 32 L143 44 L136 52 L127 41 L114 39 L100 42 L86 39 L73 41 Z',
        shade: 'M100 13 L108 13 L116 18 L128 19 L132 28 L139 32 L143 44 L136 52 L127 41 L114 39 L100 42 Z',
    },
    {
        id: 'twin',
        name: '雙馬尾',
        later: true,
        back: 'M64 36 L47 44 L45 76 L56 86 L64 78 L58 58 L67 46 Z M136 36 L153 44 L155 76 L144 86 L136 78 L142 58 L133 46 Z',
        front: 'M66 50 L67 32 L79 20 L100 18 L121 20 L133 32 L134 50 L125 38 L108 36 L100 42 L92 36 L75 38 Z',
        shade: 'M100 18 L121 20 L133 32 L134 50 L125 38 L108 36 L100 42 Z',
    },
];

/* ---------- 衣服／頭飾／臉部配件 ---------- */
export const OUTFITS: AvatarPart[] = [
    { id: 'tee', name: 'T 恤' },
    { id: 'hoodie', name: '連帽衣' },
    { id: 'overall', name: '吊帶褲' },
    { id: 'jersey', name: '運動衫' },
    { id: 'collar', name: '圓領襯衫' },
    { id: 'armor', name: '小勇者鎧甲' },
    { id: 'cape', name: '魔法師斗篷', later: true },
    { id: 'rainbow', name: '彩虹毛衣', boss: 'temple' },
];
export const HATS: AvatarPart[] = [
    { id: 'none', name: '沒有' },
    { id: 'cap', name: '棒球帽' },
    { id: 'bow', name: '蝴蝶結' },
    { id: 'cat', name: '貓耳朵' },
    { id: 'clip', name: '星星髮夾' },
    { id: 'flower', name: '小花' },
    { id: 'crown', name: '皇冠', later: true },
    { id: 'horn', name: '小惡魔角', later: true },
    { id: 'leafcrown', name: '翡翠葉冠', boss: 'meadow' },
    { id: 'thunder', name: '雷雲髮箍', boss: 'storm' },
    // 季節限定（features/cosmetics 的 SEASONS）
    { id: 'tigerhat', name: '虎頭帽', later: true, season: 'newyear' },
    { id: 'bunny', name: '玉兔耳朵', later: true, season: 'midautumn' },
    { id: 'witch', name: '巫師帽', later: true, season: 'halloween' },
    { id: 'santa', name: '聖誕帽', later: true, season: 'xmas' },
];
export const FACE_ACCS: AvatarPart[] = [
    { id: 'none', name: '沒有' },
    { id: 'glasses', name: '圓眼鏡' },
    { id: 'band', name: 'OK 繃' },
    { id: 'sticker', name: '星星貼紙' },
    { id: 'shades', name: '墨鏡', later: true },
    { id: 'goggles', name: '潛水蛙鏡', boss: 'lake' },
];

/**
 * 1:3 全身身體與服裝（y=78..190）：
 * - 腿與長褲：y=134..178
 * - 鞋子：y=175..190
 * - 軀幹與袖子：y=82..138
 * - 手臂與手掌：y=96..142
 */
function fullBodyOutfitSvg(id: string, c: string, skin: string) {
    const dk = darker(c, 0.82);
    const dk2 = darker(c, 0.68);
    const lt = lighter(c, 1.15);
    const skinDk = darker(skin, 0.86);

    // 長褲顏色：吊帶褲與鎧甲有專屬配色，其餘穿深藍長褲
    const pantsBase = id === 'overall' ? c : id === 'armor' ? '#5A6882' : '#3F4E70';
    const pantsDk = darker(pantsBase, 0.8);
    const pantsMid = darker(pantsBase, 0.68);

    // 雙腿＋立體白布鞋
    const legsAndShoes = [
        // 左腿（受光面＋暗面）
        `<polygon points="77,134 98,134 97,178 79,178" fill="${pantsBase}"/>`,
        `<polygon points="91,134 98,134 97,178 91,178" fill="${pantsDk}"/>`,
        // 右腿（受光面＋暗面）
        `<polygon points="102,134 123,134 121,178 103,178" fill="${pantsBase}"/>`,
        `<polygon points="114,134 123,134 121,178 113,178" fill="${pantsDk}"/>`,
        // 褲檔陰影
        `<polygon points="96,134 104,134 102,146 98,146" fill="${pantsMid}"/>`,
        // 左鞋（白鞋面＋側暗面＋鞋底）
        `<polygon points="73,182 78,175 97,175 98,186 73,186" fill="#FFFFFF"/>`,
        `<polygon points="88,175 97,175 98,186 87,186" fill="#E3E8F0"/>`,
        `<polygon points="72,185 98,185 98,190 72,190" fill="#8C7A6B"/>`,
        // 右鞋（白鞋面＋側暗面＋鞋底）
        `<polygon points="102,175 122,175 127,182 127,186 102,186" fill="#FFFFFF"/>`,
        `<polygon points="114,175 122,175 127,182 127,186 113,186" fill="#DCE2EC"/>`,
        `<polygon points="102,185 128,185 128,190 102,190" fill="#756558"/>`,
    ].join('');

    // 短袖手臂＋手掌
    const shortArms = [
        // 左手臂與手
        `<polygon points="64,104 75,107 69,135 58,133" fill="${skin}"/>`,
        `<polygon points="56,132 70,133 68,143 55,141" fill="${skin}"/>`,
        // 右手臂與手（背光稍深）
        `<polygon points="125,107 136,104 142,133 131,135" fill="${skinDk}"/>`,
        `<polygon points="130,133 144,132 145,141 132,143" fill="${skinDk}"/>`,
    ].join('');

    // 長袖手臂＋手掌
    const longSleeves = (sleeveCol: string) => {
        const sDk = darker(sleeveCol, 0.82);
        return [
            `<polygon points="74,85 61,96 56,133 69,135 77,102" fill="${sleeveCol}"/>`,
            `<polygon points="126,85 139,96 144,133 131,135 123,102" fill="${sDk}"/>`,
            `<polygon points="56,133 70,134 68,143 55,141" fill="${skin}"/>`,
            `<polygon points="130,134 144,133 145,141 132,143" fill="${skinDk}"/>`,
        ].join('');
    };

    // 基本短袖軀幹（多邊形切面）
    const baseTorso = (fillCol: string) => {
        const fDk = darker(fillCol, 0.84);
        const fLt = lighter(fillCol, 1.1);
        return [
            // 左短袖與右短袖
            `<polygon points="75,84 61,98 73,108 78,96" fill="${fLt}"/>`,
            `<polygon points="125,84 139,98 127,108 122,96" fill="${fDk}"/>`,
            // 軀幹主體（左亮右暗切面）
            `<polygon points="75,84 100,82 125,84 124,136 76,136" fill="${fillCol}"/>`,
            `<polygon points="100,82 125,84 124,136 100,136" fill="${fDk}"/>`,
        ].join('');
    };

    const neckV = `<polygon points="91,82 100,93 109,82" fill="${skin}"/>`;

    switch (id) {
        case 'hoodie':
            return [
                legsAndShoes,
                longSleeves(c),
                `<polygon points="75,84 100,82 125,84 125,137 75,137" fill="${c}"/>`,
                `<polygon points="100,82 125,84 125,137 100,137" fill="${dk}"/>`,
                // 連帽領口與口袋切面
                `<polygon points="76,84 89,78 100,86 111,78 124,84 114,93 100,95 86,93" fill="${dk}"/>`,
                `<polygon points="82,118 118,118 121,134 79,134" fill="${dk}"/>`,
                `<path d="M94 92 L93 108 M106 92 L107 108" stroke="#FFFFFF" stroke-width="2.5" stroke-linecap="round"/>`,
            ].join('');

        case 'overall':
            return [
                legsAndShoes,
                shortArms,
                baseTorso('#FFF7EE'),
                neckV,
                // 吊帶與胸前工作兜（Low-Poly 幾何塊）
                `<polygon points="79,84 87,84 89,108 81,108" fill="${c}"/>`,
                `<polygon points="113,84 121,84 119,108 111,108" fill="${dk}"/>`,
                `<polygon points="77,104 123,104 124,137 76,137" fill="${c}"/>`,
                `<polygon points="100,104 123,104 124,137 100,137" fill="${dk}"/>`,
                `<polygon points="88,112 112,112 110,126 90,126" fill="${lt}"/>`,
                `<circle cx="85" cy="108" r="2.8" fill="#FFD23F"/>`,
                `<circle cx="115" cy="108" r="2.8" fill="#FFD23F"/>`,
            ].join('');

        case 'jersey':
            return [
                legsAndShoes,
                shortArms,
                baseTorso(c),
                `<polygon points="90,82 100,96 110,82" fill="#FFFFFF"/>`,
                `<polygon points="92,82 100,93 108,82" fill="${skin}"/>`,
                `<polygon points="76,108 124,108 124,115 76,115" fill="#FFFFFF"/>`,
                `<polygon points="76,118 124,118 124,123 76,123" fill="${dk2}"/>`,
            ].join('');

        case 'collar':
            return [
                legsAndShoes,
                shortArms,
                baseTorso(c),
                neckV,
                // 3D 翻領與排釦
                `<polygon points="88,81 100,91 90,97 82,87" fill="#FFFFFF"/>`,
                `<polygon points="112,81 100,91 110,97 118,87" fill="#E8ECF2"/>`,
                `<circle cx="100" cy="102" r="2.2" fill="#FFFFFF"/>`,
                `<circle cx="100" cy="114" r="2.2" fill="#FFFFFF"/>`,
                `<circle cx="100" cy="126" r="2.2" fill="#FFFFFF"/>`,
            ].join('');

        case 'armor':
            return [
                legsAndShoes,
                shortArms,
                baseTorso('#C9D3E0'),
                // 胸甲與肩甲切面
                `<polygon points="77,86 123,86 119,136 81,136" fill="${c}"/>`,
                `<polygon points="100,86 123,86 119,136 100,136" fill="${dk}"/>`,
                `<polygon points="58,93 77,83 80,101 62,104" fill="#DFE7F2"/>`,
                `<polygon points="142,93 123,83 120,101 138,104" fill="#AEB9C9"/>`,
                `<polygon points="100,98 109,110 100,122 91,110" fill="#FFD23F"/>`,
                `<polygon points="100,98 109,110 100,122" fill="#E5B222"/>`,
            ].join('');

        case 'cape': {
            // 魔法師斗篷：內搭藍衣＋全身立體多邊形披風＋胸前大星星扣（對齊 3D Low-Poly 房間概念圖）
            const innerShirt = c.toUpperCase() === '#4FA3E0' ? '#6CC56E' : '#4FA3E0';
            return [
                // 披風後擺底層（暗面）
                `<polygon points="74,83 126,83 148,152 100,160 52,152" fill="${dk2}"/>`,
                legsAndShoes,
                shortArms,
                baseTorso(innerShirt),
                neckV,
                // 左披風翼（亮面＋中面切塊）
                `<polygon points="75,82 100,92 84,154 53,146 61,104" fill="${lt}"/>`,
                `<polygon points="86,87 100,92 89,155 77,152" fill="${c}"/>`,
                // 右披風翼（中面＋暗面切塊）
                `<polygon points="125,82 100,92 116,154 147,146 139,104" fill="${c}"/>`,
                `<polygon points="114,87 100,92 111,155 123,152" fill="${dk}"/>`,
                // 披風領口立體折線
                `<polygon points="75,82 90,79 100,91 81,93" fill="${lt}"/>`,
                `<polygon points="125,82 110,79 100,91 119,93" fill="${dk}"/>`,
                // 胸前黃色立體星星扣
                `<path d="${star(100, 93, 9.5, 4.5)}" fill="#FFD23F"/>`,
                `<path d="M100 83.5 L102.8 89.2 L109 90.1 L104.3 94.4 L105.6 100.6 L100 97.5 Z" fill="#E8A825"/>`,
            ].join('');
        }

        case 'rainbow': {
            const arcs = ['#FF6B6B', '#FFB547', '#FFD23F', '#6CC56E', '#4FA3E0', '#9C7BE6']
                .map((col, i) => {
                    const r = 22 - i * 3;
                    return `<path d="M${100 - r} 124 A${r} ${r} 0 0 1 ${100 + r} 124" fill="none" stroke="${col}" stroke-width="3.4" stroke-linecap="butt"/>`;
                })
                .join('');
            return [
                legsAndShoes,
                longSleeves('#FFF7EE'),
                `<polygon points="75,84 100,82 125,84 125,137 75,137" fill="#FFF7EE"/>`,
                `<polygon points="100,82 125,84 125,137 100,137" fill="#EFE4D6"/>`,
                neckV,
                arcs,
                `<polygon points="75,131 125,131 125,137 75,137" fill="#E5D7C6"/>`,
            ].join('');
        }

        default: // tee
            return [legsAndShoes, shortArms, baseTorso(c), neckV].join('');
    }
}

function hatSvg(id: string, c: string) {
    const dk = darker(c, 0.8);
    const lt = lighter(c, 1.15);
    switch (id) {
        case 'cap':
            return `<polygon points="66,34 72,18 100,14 128,18 134,34" fill="${c}"/><polygon points="100,14 128,18 134,34 100,34" fill="${dk}"/><polygon points="66,33 134,33 147,39 136,41 66,37" fill="${dk}"/><circle cx="100" cy="14" r="3" fill="${lt}"/>`;
        case 'bow':
            return `<g transform="translate(126 24) rotate(16)"><polygon points="0,0 -15,-10 -15,10" fill="${lt}"/><polygon points="0,0 15,-10 15,10" fill="${dk}"/><circle r="4.2" fill="${c}"/></g>`;
        case 'cat':
            return `<polygon points="68,30 72,6 91,20" fill="${c}"/><polygon points="132,30 128,6 109,20" fill="${dk}"/><polygon points="73,24 75,13 84,20" fill="#FFB3C4"/><polygon points="127,24 125,13 116,20" fill="#F09AAE"/>`;
        case 'clip':
            return `<path d="${star(124, 32, 8.5, 4)}" fill="#FFD23F"/>`;
        case 'flower':
            return `<g transform="translate(74 28)">${[0, 72, 144, 216, 288].map((a) => `<ellipse cx="0" cy="-6" rx="4.5" ry="6" fill="${c}" transform="rotate(${a})"/>`).join('')}<circle r="4" fill="#FFD23F"/></g>`;
        case 'crown':
            return `<polygon points="77,24 80,5 91,15 100,2 109,15 120,5 123,24" fill="#FFD23F"/><polygon points="100,2 109,15 120,5 123,24 100,24" fill="#E8B225"/><circle cx="100" cy="18" r="2.8" fill="#FF6B8B"/><circle cx="87" cy="20" r="2.2" fill="#4FA3E0"/><circle cx="113" cy="20" r="2.2" fill="#6CC56E"/>`;
        case 'leafcrown': {
            const leaf = (x: number, y: number, a: number, col: string) => `<polygon points="${x},${y - 8} ${x + 4.5},${y} ${x},${y + 8} ${x - 4.5},${y}" fill="${col}" transform="rotate(${a} ${x} ${y})"/>`;
            return `<path d="M68 32 C78 20 122 20 132 32" fill="none" stroke="#8C5A3C" stroke-width="3.5" stroke-linecap="round"/>${leaf(73, 27, -48, '#6CC56E')}${leaf(84, 21, -26, '#7ED17F')}${leaf(116, 21, 26, '#5BB55E')}${leaf(127, 27, 48, '#4CA34F')}<polygon points="100,11 106,19 100,27 94,19" fill="#3BD58A"/><polygon points="100,11 106,19 100,27" fill="#2BB872"/>`;
        }
        case 'thunder':
            return `<path d="M72 34 C72 18 128 18 128 34" fill="none" stroke="#46557A" stroke-width="3.5" stroke-linecap="round"/><polygon points="108,21 116,13 129,13 136,20 133,27 110,27" fill="#E8EEF7"/><polygon points="122,25 116,35 122,35 118,45 129,32 123,32 128,25" fill="#FFD23F"/>`;
        case 'horn':
            return `<polygon points="75,26 67,13 73,4 79,16 86,22" fill="#E2504A"/><polygon points="125,26 133,13 127,4 121,16 114,22" fill="#C23B36"/>`;
        case 'tigerhat':
            // 虎頭帽：橘色圓帽、兩個小耳朵、額頭的「王」字和黑條紋
            return `<polygon points="70,24 72,9 84,14" fill="#F08A24"/><polygon points="130,24 128,9 116,14" fill="#D9731A"/><polygon points="74,19 75,12 81,15" fill="#FFE3B8"/><polygon points="126,19 125,12 119,15" fill="#F5CF9A"/><path d="M66 36 C66 14 134 14 134 36 Z" fill="#F7962F"/><path d="M100 15 C120 15 134 22 134 36 L100 36 Z" fill="#E07F1E"/><path d="M64 34 L136 34 L136 39 L64 39 Z" fill="#FFF4DC"/><path d="M93 20 L107 20 M94 25 L106 25 M92 30 L108 30 M100 20 L100 30" stroke="#3A2820" stroke-width="2.2" stroke-linecap="round"/><path d="M73 24 L81 27 M72 30 L80 31 M127 24 L119 27 M128 30 L120 31" stroke="#3A2820" stroke-width="2" stroke-linecap="round"/>`;
        case 'bunny':
            // 玉兔耳朵：白色長耳朵（右耳折下來）＋粉紅內耳
            return `<g transform="translate(0 6)"><path d="M76 30 C70 18 70 2 77 -2 C84 2 86 18 84 28 Z" fill="#FFFFFF"/><path d="M77 26 C74 16 74 6 77 3 C80 6 81 16 80 25 Z" fill="#FFC2D1"/><path d="M116 28 C114 18 118 8 126 6 C136 6 142 12 136 16 C128 18 124 22 124 30 Z" fill="#F1ECF7"/><path d="M119 25 C119 17 122 11 127 10 C133 10 135 13 131 15 C126 16 123 20 123 26 Z" fill="#F7AFC2"/></g>`;
        case 'witch':
            // 巫師帽：大帽簷＋歪一邊的尖帽＋帽帶和星星
            return `<polygon points="60,32 140,32 128,38 72,38" fill="#4A3B7A"/><polygon points="76,32 124,32 112,10 96,-4 92,4 98,8" fill="#5D4A96"/><polygon points="100,32 124,32 112,10 104,4" fill="#4A3B7A"/><polygon points="78,26 122,26 124,32 76,32" fill="#FFB547"/><path d="${star(100, 29, 4, 1.8)}" fill="#FFF3B0"/>`;
        case 'santa':
            // 聖誕帽：紅色帽身往右垂、白色毛邊和毛球
            return `<path d="M70 32 C72 14 92 6 108 8 C124 10 136 18 140 32 Z" fill="#E2504A"/><path d="M104 8 C122 10 136 18 140 32 L104 32 Z" fill="#C23B36"/><path d="M108 9 C126 8 140 14 146 26" fill="none" stroke="#E2504A" stroke-width="7" stroke-linecap="round"/><circle cx="147" cy="30" r="6" fill="#FFFFFF"/><path d="M66 30 L134 30 L136 38 L64 38 Z" fill="#FFFFFF"/><path d="M100 30 L134 30 L136 38 L100 38 Z" fill="#ECE8F2"/>`;
        default:
            return '';
    }
}

function faceAccSvg(id: string) {
    switch (id) {
        case 'glasses':
            return `<circle cx="88" cy="54" r="9.5" fill="#FFFFFF" fill-opacity=".22" stroke="${EYE_INK}" stroke-width="2.4"/><circle cx="112" cy="54" r="9.5" fill="#FFFFFF" fill-opacity=".22" stroke="${EYE_INK}" stroke-width="2.4"/><path d="M97.5 53.5 Q100 51 102.5 53.5" fill="none" stroke="${EYE_INK}" stroke-width="2.4"/>`;
        case 'band':
            return `<g transform="translate(121 64) rotate(-25)"><rect x="-8" y="-3.5" width="16" height="7" rx="2" fill="#F5CFA0"/><rect x="-3" y="-3.5" width="6" height="7" fill="#E9B57E"/></g>`;
        case 'sticker':
            return `<path d="${star(78, 64, 5.5, 2.5)}" fill="#FFD23F"/>`;
        case 'goggles':
            return `<path d="M68 53 L77 53 M123 53 L132 53" stroke="#2F8F9D" stroke-width="4.5" stroke-linecap="round"/><circle cx="88" cy="54" r="10.5" fill="#9FD8F5" fill-opacity=".75" stroke="#2F8F9D" stroke-width="4"/><circle cx="112" cy="54" r="10.5" fill="#9FD8F5" fill-opacity=".75" stroke="#2F8F9D" stroke-width="4"/><path d="M98 54 L102 54" stroke="#2F8F9D" stroke-width="3.5"/>`;
        case 'shades':
            return `<polygon points="77,50 98,50 96,59 79,59" fill="${EYE_INK}"/><polygon points="102,50 123,50 121,59 104,59" fill="${EYE_INK}"/><path d="M74 50 L126 50" stroke="${EYE_INK}" stroke-width="2.4"/>`;
        default:
            return '';
    }
}

/* ---------- 存檔資料檢查 ---------- */
export const DEFAULT_AVATAR: AvatarConfig = {
    v: 1, face: 'round', skin: 1, hair: 'side', hairColor: 1, eyes: 'dot', mouth: 'smile', cheek: 'blush',
    outfit: 'tee', outfitColor: 3, hat: 'none', hatColor: 0, faceAcc: 'none', bg: 2,
};
const pickId = (list: AvatarPart[], v: unknown, fallback: string) => (typeof v === 'string' && list.some((p) => p.id === v) ? v : fallback);
const pickIdx = (list: unknown[], v: unknown, fallback: number) => (Number.isInteger(v) && (v as number) >= 0 && (v as number) < list.length ? (v as number) : fallback);

/** 從資料庫讀到的任意值轉成安全的設定；不是物件就回傳 null（代表還沒捏過，顯示 emoji） */
export function normalizeAvatar(raw: unknown): AvatarConfig | null {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
    const r = raw as Record<string, unknown>;
    const d = DEFAULT_AVATAR;
    return {
        v: 1,
        face: pickId(FACES, r.face, d.face),
        skin: pickIdx(SKIN, r.skin, d.skin),
        hair: pickId(HAIRS, r.hair, d.hair),
        hairColor: pickIdx(HAIR_COLORS, r.hairColor, d.hairColor),
        eyes: pickId(EYES, r.eyes, d.eyes),
        mouth: pickId(MOUTHS, r.mouth, d.mouth),
        cheek: pickId(CHEEKS, r.cheek, d.cheek),
        outfit: pickId(OUTFITS, r.outfit, d.outfit),
        outfitColor: pickIdx(CLOTH, r.outfitColor, d.outfitColor),
        hat: pickId(HATS, r.hat, d.hat),
        hatColor: pickIdx(CLOTH, r.hatColor, d.hatColor),
        faceAcc: pickId(FACE_ACCS, r.faceAcc, d.faceAcc),
        bg: pickIdx(BG, r.bg, d.bg),
    };
}

const byId = <T extends AvatarPart>(list: T[], id: string) => list.find((x) => x.id === id) ?? list[0];

/** 畫出 1:3 全身頭像 SVG 字串（無黑邊 3D Low-Poly 切面風格） */
/** 頭（含頭飾）和肩膀的範圍：頭在 y≈16–86、身體中線 x=100 */
const PORTRAIT_VIEWBOX = '46 2 108 108';

export function renderAvatarSvg(
    raw: AvatarConfig,
    {
        background = true,
        frame,
        crop = 'full',
        includeBody = true,
        includeHat = true,
    }: {
        background?: boolean;
        /** 放進另一張 SVG 裡時的位置和大小 */
        frame?: { x: number; y: number; size: number };
        /** full：全身；portrait：只取頭和肩膀（圓形大頭貼、臉部部件的縮圖用） */
        crop?: 'full' | 'portrait';
        /** false 時略過原本的房間衣服與腿部，方便 RPG 紙娃娃替換整套盔甲身體 */
        includeBody?: boolean;
        /** false 時略過房間原本的帽子，避免與 RPG 頭飾／王冠重疊 */
        includeHat?: boolean;
    } = {},
): string {
    const c = normalizeAvatar(raw) ?? DEFAULT_AVATAR;
    const face = byId(FACES, c.face);
    const hair = byId(HAIRS, c.hair);
    const skin = SKIN[c.skin];
    const skinDk = darker(skin, 0.88);
    const hairCol = HAIR_COLORS[c.hairColor];
    const hairDk = darker(hairCol, 0.8);
    const hairLt = lighter(hairCol, 1.16);
    const box = frame
        ? `x="${Number(frame.x)}" y="${Number(frame.y)}" width="${Number(frame.size)}" height="${Number(frame.size)}" overflow="visible"`
        : 'style="display:block;width:100%;height:100%"';

    const bgLayer = background
        ? `<rect width="200" height="200" fill="${BG[c.bg]}"/><polygon points="0,162 200,142 200,200 0,200" fill="${darker(BG[c.bg], 0.88)}"/><circle cx="100" cy="96" r="76" fill="#FFFFFF" opacity=".2"/>`
        : '';

    const shine = hair.id === 'buzz' ? '' : `<polygon points="78,26 96,21 93,26 76,30" fill="${hairLt}" opacity=".55"/>`;

    const viewBox = crop === 'portrait' ? PORTRAIT_VIEWBOX : '0 0 200 200';
    return `<svg viewBox="${viewBox}" xmlns="http://www.w3.org/2000/svg" aria-hidden="true" focusable="false" ${box}>${bgLayer}${
        hair.back ? `<path d="${hair.back}" fill="${hairDk}"/>` : ''
    }${includeBody ? fullBodyOutfitSvg(c.outfit, CLOTH[c.outfitColor], skin) : ''}<polygon points="92,75 108,75 108,86 92,86" fill="${skinDk}"/><circle cx="${100 - face.ear}" cy="54" r="7" fill="${skin}"/><circle cx="${100 + face.ear}" cy="54" r="7" fill="${skinDk}"/><path d="${face.d}" fill="${skin}"/><path d="${face.shadeD}" fill="${skinDk}" opacity=".55"/>${byId(CHEEKS, c.cheek).svg()}${byId(EYES, c.eyes).svg()}${byId(MOUTHS, c.mouth).svg()}<path d="${hair.front}" fill="${hairCol}"/>${
        hair.shade ? `<path d="${hair.shade}" fill="${hairDk}"/>` : ''
    }${shine}${hair.tie ? `<circle cx="${hair.tie[0]}" cy="${hair.tie[1]}" r="4.5" fill="${CLOTH[0]}"/>` : ''}${faceAccSvg(c.faceAcc)}${includeHat ? hatSvg(c.hat, CLOTH[c.hatColor]) : ''}</svg>`;
}

/* ---------- 編輯器用的分類 ---------- */
type IdKey = 'face' | 'hair' | 'eyes' | 'mouth' | 'cheek' | 'outfit' | 'hat' | 'faceAcc';
type ColorKey = 'skin' | 'hairColor' | 'outfitColor' | 'hatColor';
export interface AvatarCategory {
    key: IdKey | 'bg';
    label: string;
    parts: AvatarPart[];
    color?: { key: ColorKey; label: string; swatches: string[] };
}
const available = (list: AvatarPart[]) => list.filter((p) => !p.later && !p.boss);
/** 選單裡會列出 later／boss 的部件，但要買過或打倒魔王才能用（編輯器會上鎖） */
export const AVATAR_CATEGORIES: AvatarCategory[] = [
    { key: 'face', label: '臉型', parts: FACES, color: { key: 'skin', label: '膚色', swatches: SKIN } },
    { key: 'hair', label: '髮型', parts: HAIRS, color: { key: 'hairColor', label: '髮色', swatches: HAIR_COLORS } },
    { key: 'eyes', label: '眼睛', parts: EYES },
    { key: 'mouth', label: '嘴巴', parts: MOUTHS },
    { key: 'cheek', label: '臉頰', parts: CHEEKS },
    { key: 'outfit', label: '衣服', parts: OUTFITS, color: { key: 'outfitColor', label: '顏色', swatches: CLOTH } },
    { key: 'hat', label: '頭飾', parts: HATS, color: { key: 'hatColor', label: '顏色', swatches: CLOTH } },
    { key: 'faceAcc', label: '臉部配件', parts: FACE_ACCS },
    { key: 'bg', label: '背景', parts: BG_NAMES.map((name, i) => ({ id: String(i), name })) },
];

/** 套用某一類的選擇（背景存數字，其他存 id） */
export function withPart(c: AvatarConfig, key: AvatarCategory['key'], id: string): AvatarConfig {
    return key === 'bg' ? { ...c, bg: Number(id) } : { ...c, [key]: id };
}
export function isSelected(c: AvatarConfig, key: AvatarCategory['key'], id: string) {
    return key === 'bg' ? c.bg === Number(id) : c[key] === id;
}

export function randomAvatar(rand: () => number = Math.random): AvatarConfig {
    const pick = <T,>(a: T[]) => a[Math.floor(rand() * a.length)];
    const ids = (list: AvatarPart[]) => available(list).map((p) => p.id);
    const idx = (list: unknown[]) => Math.floor(rand() * list.length);
    return {
        v: 1,
        face: pick(ids(FACES)),
        skin: idx(SKIN),
        hair: pick(ids(HAIRS)),
        hairColor: idx(HAIR_COLORS),
        eyes: pick(ids(EYES)),
        mouth: pick(ids(MOUTHS)),
        cheek: pick(ids(CHEEKS)),
        outfit: pick(ids(OUTFITS)),
        outfitColor: idx(CLOTH),
        hat: rand() < 0.5 ? 'none' : pick(ids(HATS)),
        hatColor: idx(CLOTH),
        faceAcc: rand() < 0.6 ? 'none' : pick(ids(FACE_ACCS)),
        bg: idx(BG),
    };
}
