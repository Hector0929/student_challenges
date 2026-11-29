/**
 * 捏臉頭像：部件資料與 SVG 繪製。
 * 頭像是 200×200 的胸像（頭＋肩膀），全部由這裡的路徑即時畫出來，資料庫只存「每一類選了哪一個」。
 * 新增部件時只能往後加、不要改 id，已經存好的頭像才不會變樣。
 * 標了 later 的部件要在裝扮小舖用星幣買（features/cosmetics），隨機捏臉不會抽到。
 */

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
}

const L = '#5D4037'; // 外框色＝App 的文字咖啡色
const o = `stroke="${L}" stroke-width="4" stroke-linejoin="round" stroke-linecap="round"`;

export const SKIN = ['#FFE3CC', '#F9CDA8', '#EBB38A', '#CF9266', '#A06A47', '#6E4732'];
export const HAIR_COLORS = ['#3A2A24', '#6B4430', '#A8682F', '#EDBE52', '#DB6A3E', '#8E6CCF', '#4FA3E0', '#FF8FB8'];
export const CLOTH = ['#FF7A6B', '#FFB547', '#6CC56E', '#4FA3E0', '#9C7BE6', '#FF8FB8', '#46557A', '#F7F3FF'];
export const BG = ['#A8DF8E', '#F5B85C', '#B6B7F5', '#E7BFF2', '#9FD8F5', '#FFD3A3'];
export const BG_NAMES = ['草地綠', '橘子', '薰衣草', '粉紫', '天空藍', '杏桃'];

const darker = (hex: string, k = 0.82) =>
    '#' + [1, 3, 5].map((i) => Math.round(parseInt(hex.slice(i, i + 2), 16) * k).toString(16).padStart(2, '0')).join('');

function star(cx: number, cy: number, R: number, r: number) {
    let d = '';
    for (let k = 0; k < 10; k++) {
        const a = -Math.PI / 2 + (k * Math.PI) / 5;
        const rr = k % 2 ? r : R;
        d += `${k ? 'L' : 'M'}${(cx + Math.cos(a) * rr).toFixed(1)} ${(cy + Math.sin(a) * rr).toFixed(1)} `;
    }
    return d + 'Z';
}

/* ---------- 臉型 ---------- */
export const FACES: (AvatarPart & { d: string; ear: number })[] = [
    { id: 'round', name: '圓圓臉', d: 'M100 40 C134 40 152 64 152 96 C152 128 130 148 100 148 C70 148 48 128 48 96 C48 64 66 40 100 40 Z', ear: 50 },
    { id: 'oval', name: '蛋形臉', d: 'M100 36 C130 36 147 60 147 94 C147 128 128 152 100 152 C72 152 53 128 53 94 C53 60 70 36 100 36 Z', ear: 54 },
    { id: 'bun', name: '包子臉', d: 'M100 42 C132 42 150 62 154 94 C158 128 134 148 100 148 C66 148 42 128 46 94 C50 62 68 42 100 42 Z', ear: 52 },
    { id: 'square', name: '方圓臉', d: 'M78 40 L122 40 C142 40 152 52 152 72 L152 116 C152 136 138 148 118 148 L82 148 C62 148 48 136 48 116 L48 72 C48 52 58 40 78 40 Z', ear: 50 },
    { id: 'heart', name: '尖下巴', d: 'M100 40 C136 40 152 64 152 92 C152 120 128 142 100 150 C72 142 48 120 48 92 C48 64 64 40 100 40 Z', ear: 50 },
];

/* ---------- 眼睛／嘴巴／臉頰 ---------- */
type Drawn = AvatarPart & { svg: () => string };
const twoEyes = (f: (x: number) => string) => [80, 120].map(f).join('');
export const EYES: Drawn[] = [
    { id: 'dot', name: '圓眼', svg: () => twoEyes((x) => `<circle cx="${x}" cy="98" r="7" fill="${L}"/><circle cx="${x - 2.5}" cy="95.5" r="2.4" fill="#fff"/>`) },
    { id: 'big', name: '閃亮大眼', svg: () => twoEyes((x) => `<ellipse cx="${x}" cy="97" rx="8.5" ry="11" fill="${L}"/><circle cx="${x - 3}" cy="92" r="3.4" fill="#fff"/><circle cx="${x + 3}" cy="102" r="1.8" fill="#fff"/>`) },
    { id: 'happy', name: '笑瞇瞇', svg: () => twoEyes((x) => `<path d="M${x - 8} 100 Q${x} 89 ${x + 8} 100" fill="none" ${o}/>`) },
    { id: 'wink', name: '眨眨眼', svg: () => `<circle cx="80" cy="98" r="7" fill="${L}"/><circle cx="77.5" cy="95.5" r="2.4" fill="#fff"/><path d="M112 99 L127 95 M112 99 L127 103" fill="none" ${o}/>` },
    { id: 'sleepy', name: '愛睏眼', svg: () => twoEyes((x) => `<path d="M${x - 8} 96 Q${x} 104 ${x + 8} 96" fill="none" ${o}/>`) },
    { id: 'star', name: '星星眼', svg: () => twoEyes((x) => `<path d="${star(x, 98, 10, 4.6)}" fill="#FFD23F" ${o} stroke-width="3"/>`) },
    { id: 'cool', name: '酷酷眼', later: true, svg: () => twoEyes((x) => `<path d="M${x - 9} 94 L${x + 9} 94 L${x + 7} 101 L${x - 7} 101 Z" fill="${L}"/>`) },
];
export const MOUTHS: Drawn[] = [
    { id: 'smile', name: '微笑', svg: () => `<path d="M88 120 Q100 131 112 120" fill="none" ${o}/>` },
    { id: 'grin', name: '哈哈笑', svg: () => `<path d="M85 117 L115 117 Q113 136 100 136 Q87 136 85 117 Z" fill="#B5434F" ${o} stroke-width="3.5"/><path d="M92 131 Q100 126 108 131 Q104 135 100 135 Q96 135 92 131 Z" fill="#FF8C9B"/>` },
    { id: 'tongue', name: '吐舌頭', svg: () => `<path d="M88 119 Q100 129 112 119" fill="none" ${o}/><path d="M99 125 Q99 136 106 136 Q112 136 111 125" fill="#FF8C9B" ${o} stroke-width="3"/>` },
    { id: 'oh', name: '驚訝', svg: () => `<ellipse cx="100" cy="124" rx="6.5" ry="8" fill="#B5434F" ${o} stroke-width="3.5"/>` },
    { id: 'smirk', name: '得意', svg: () => `<path d="M90 124 Q104 128 113 117" fill="none" ${o}/>` },
    { id: 'cat', name: '貓咪嘴', svg: () => `<path d="M88 120 Q94 127 100 120 Q106 127 112 120" fill="none" ${o}/>` },
];
const blush = `<ellipse cx="68" cy="115" rx="9" ry="5.5" fill="#FF8FA3" opacity=".55"/><ellipse cx="132" cy="115" rx="9" ry="5.5" fill="#FF8FA3" opacity=".55"/>`;
const freckles = [[64, 112], [70, 116], [74, 111], [126, 111], [130, 116], [136, 112]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="1.8" fill="#A5714F"/>`).join('');
export const CHEEKS: Drawn[] = [
    { id: 'none', name: '沒有', svg: () => '' },
    { id: 'blush', name: '腮紅', svg: () => blush },
    { id: 'freckle', name: '小雀斑', svg: () => freckles },
    { id: 'both', name: '腮紅＋雀斑', svg: () => blush + freckles },
];

/* ---------- 髮型：back 畫在頭和肩膀後面，front 蓋在頭上 ---------- */
export const HAIRS: (AvatarPart & { front: string; back?: string; tie?: [number, number] })[] = [
    { id: 'spiky', name: '刺刺頭', front: 'M46 98 C42 62 54 42 70 37 L74 16 L88 30 L100 11 L112 30 L126 16 L130 37 C146 42 158 62 154 98 L147 74 L136 82 L127 63 L114 75 L100 57 L86 75 L73 63 L64 82 L53 74 Z' },
    { id: 'bowl', name: '西瓜皮', front: 'M44 98 C40 48 66 29 100 29 C134 29 160 48 156 98 C155 89 151 83 146 81 L54 81 C49 83 45 89 44 98 Z' },
    { id: 'side', name: '旁分短髮', front: 'M46 96 C42 52 68 30 102 30 C138 30 160 54 154 96 C150 80 144 70 136 66 C116 72 88 72 64 62 C56 70 50 82 46 96 Z' },
    { id: 'buzz', name: '小平頭', front: 'M49 84 C49 50 72 37 100 37 C128 37 151 50 151 84 C139 68 121 62 100 62 C79 62 61 68 49 84 Z' },
    { id: 'bob', name: '妹妹頭', back: 'M40 100 C40 52 64 30 100 30 C136 30 160 52 160 100 L160 140 C160 148 150 149 146 142 L54 142 C50 149 40 148 40 140 Z', front: 'M46 92 C44 52 66 32 100 32 C134 32 156 52 154 92 C151 80 146 73 140 71 L60 71 C54 73 49 80 46 92 Z' },
    { id: 'pony', name: '馬尾', back: 'M138 50 C178 38 188 84 174 116 C168 130 154 126 158 110 C162 90 156 72 138 66 Z', front: 'M46 96 C42 52 68 30 100 30 C136 30 158 52 154 92 C140 72 120 62 92 67 C74 71 58 81 46 96 Z', tie: [150, 56] },
    { id: 'buns', name: '雙丸子', back: 'M38 46 a20 20 0 1 0 40 0 a20 20 0 1 0 -40 0 Z M122 46 a20 20 0 1 0 40 0 a20 20 0 1 0 -40 0 Z', front: 'M46 96 C42 52 68 30 100 30 C132 30 158 52 154 96 C150 77 136 65 112 63 L100 73 L88 63 C64 65 50 77 46 96 Z' },
    { id: 'long', name: '長直髮', back: 'M42 98 C40 50 64 30 100 30 C136 30 160 50 158 98 L163 182 L37 182 Z', front: 'M46 102 C42 52 68 30 100 30 C132 30 158 52 154 102 C150 72 132 52 100 48 C68 52 50 72 46 102 Z' },
    { id: 'curly', name: '捲捲頭', front: 'M44 98 C30 88 33 66 46 61 C42 43 60 31 73 35 C79 22 97 20 104 28 C114 20 134 24 137 37 C153 37 163 53 157 63 C169 71 167 91 156 98 C150 84 140 78 130 80 C122 71 110 73 104 79 C96 71 82 73 76 81 C66 75 54 81 44 98 Z' },
    { id: 'twin', name: '雙馬尾', later: true, back: 'M40 60 C14 70 16 120 34 136 C42 142 50 134 44 124 C36 108 40 86 52 76 Z M160 60 C186 70 184 120 166 136 C158 142 150 134 156 124 C164 108 160 86 148 76 Z', front: 'M46 96 C42 52 68 30 100 30 C132 30 158 52 154 96 C150 77 136 65 112 63 L100 73 L88 63 C64 65 50 77 46 96 Z' },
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
];
export const FACE_ACCS: AvatarPart[] = [
    { id: 'none', name: '沒有' },
    { id: 'glasses', name: '圓眼鏡' },
    { id: 'band', name: 'OK 繃' },
    { id: 'sticker', name: '星星貼紙' },
    { id: 'shades', name: '墨鏡', later: true },
    { id: 'goggles', name: '潛水蛙鏡', boss: 'lake' },
];

function outfitSvg(id: string, c: string, skin: string) {
    const dk = darker(c);
    const shoulders = (fill: string) => `<path d="M30 204 C30 170 58 152 100 152 C142 152 170 170 170 204 Z" fill="${fill}" ${o}/>`;
    const neckV = `<path d="M86 153 Q100 170 114 153" fill="${skin}" ${o}/>`;
    switch (id) {
        case 'hoodie':
            return `${shoulders(c)}<path d="M62 164 C70 146 88 142 100 148 C112 142 130 146 138 164 C126 174 112 176 100 172 C88 176 74 174 62 164 Z" fill="${dk}" ${o}/>${neckV}<path d="M92 170 L91 190 M108 170 L109 190" fill="none" stroke="#fff" stroke-width="3.5" stroke-linecap="round"/><circle cx="91" cy="192" r="3" fill="#fff"/><circle cx="109" cy="192" r="3" fill="#fff"/>`;
        case 'overall':
            return `${shoulders('#FFF7EE')}${neckV}<path d="M70 158 L80 180 M130 158 L120 180" fill="none" stroke="${c}" stroke-width="9" stroke-linecap="round"/><path d="M74 178 L126 178 L128 204 L72 204 Z" fill="${c}" ${o}/><circle cx="82" cy="184" r="3.5" fill="#FFD23F" ${o} stroke-width="2"/><circle cx="118" cy="184" r="3.5" fill="#FFD23F" ${o} stroke-width="2"/>`;
        case 'jersey':
            return `${shoulders(c)}<path d="M84 152 L100 172 L116 152" fill="${skin}" ${o}/><path d="M40 184 L160 184" stroke="#fff" stroke-width="7"/><path d="M42 194 L158 194" stroke="${dk}" stroke-width="5"/><path d="M86 153 L100 171 L114 153" fill="none" stroke="#fff" stroke-width="3"/>`;
        case 'collar':
            return `${shoulders(c)}${neckV}<path d="M100 166 C92 176 74 176 72 160 C82 154 92 154 100 166 Z M100 166 C108 176 126 176 128 160 C118 154 108 154 100 166 Z" fill="#fff" ${o} stroke-width="3"/><circle cx="100" cy="184" r="3" fill="${dk}"/><circle cx="100" cy="196" r="3" fill="${dk}"/>`;
        case 'armor':
            return `${shoulders('#C9D3E0')}${neckV}<path d="M76 168 L124 168 L120 204 L80 204 Z" fill="${c}" ${o}/><path d="M100 176 L108 186 L100 196 L92 186 Z" fill="#FFD23F" ${o} stroke-width="2.5"/><ellipse cx="44" cy="174" rx="18" ry="12" fill="#AEB9C9" ${o}/><ellipse cx="156" cy="174" rx="18" ry="12" fill="#AEB9C9" ${o}/>`;
        case 'cape':
            return `<path d="M24 204 C28 166 56 148 100 148 C144 148 172 166 176 204 Z" fill="${dk}" ${o}/><path d="M50 204 C54 176 72 158 100 158 C128 158 146 176 150 204 Z" fill="${c}" ${o}/>${neckV}<path d="${star(100, 186, 9, 4)}" fill="#FFD23F" ${o} stroke-width="2.5"/>`;
        case 'rainbow':
            return `${shoulders('#FFF7EE')}${neckV}${['#FF6B6B', '#FFB547', '#FFD23F', '#6CC56E', '#4FA3E0', '#9C7BE6']
                .map((col, i) => `<path d="M${46 + i * 9} 204 C${46 + i * 9} ${178 + i * 3} ${70 + i * 5} ${164 + i * 4} 100 ${164 + i * 4} C${130 - i * 5} ${164 + i * 4} ${154 - i * 9} ${178 + i * 3} ${154 - i * 9} 204" fill="none" stroke="${col}" stroke-width="7"/>`)
                .join('')}<path d="M30 204 C30 170 58 152 100 152 C142 152 170 170 170 204 Z" fill="none" ${o}/>`;
        default: // tee
            return `${shoulders(c)}${neckV}<path d="M58 176 L60 204 M142 176 L140 204" fill="none" ${o} stroke-width="3" opacity=".5"/>`;
    }
}
function hatSvg(id: string, c: string) {
    switch (id) {
        case 'cap':
            return `<path d="M50 74 C50 38 74 26 100 26 C126 26 150 38 150 74 Z" fill="${c}" ${o}/><path d="M50 74 L150 74 C166 74 176 80 172 86 L50 84 Z" fill="${darker(c)}" ${o}/><circle cx="100" cy="27" r="4" fill="${darker(c)}" ${o} stroke-width="2.5"/>`;
        case 'bow':
            return `<g transform="translate(136 46) rotate(18)"><path d="M0 0 L-22 -14 L-22 14 Z M0 0 L22 -14 L22 14 Z" fill="${c}" ${o}/><circle r="6" fill="${darker(c)}" ${o} stroke-width="3"/></g>`;
        case 'cat':
            return `<path d="M54 60 L60 22 L88 42 Z M146 60 L140 22 L112 42 Z" fill="${c}" ${o}/><path d="M62 48 L64 32 L77 42 Z M138 48 L136 32 L123 42 Z" fill="#FFB3C4"/>`;
        case 'clip':
            return `<path d="${star(134, 58, 12, 5.5)}" fill="#FFD23F" ${o} stroke-width="3"/>`;
        case 'flower':
            return `<g transform="translate(62 54)">${[0, 72, 144, 216, 288].map((a) => `<ellipse cx="0" cy="-9" rx="6.5" ry="9" fill="${c}" ${o} stroke-width="2.5" transform="rotate(${a})"/>`).join('')}<circle r="5.5" fill="#FFD23F" ${o} stroke-width="2.5"/></g>`;
        case 'crown':
            return `<path d="M68 44 L72 14 L87 30 L100 10 L113 30 L128 14 L132 44 Z" fill="#FFD23F" ${o}/><circle cx="100" cy="34" r="4" fill="#FF6B8B"/><circle cx="82" cy="37" r="3" fill="#4FA3E0"/><circle cx="118" cy="37" r="3" fill="#6CC56E"/>`;
        case 'leafcrown': {
            const leaf = (x: number, y: number, a: number) => `<ellipse cx="${x}" cy="${y}" rx="6" ry="11" fill="#6CC56E" ${o} stroke-width="2.5" transform="rotate(${a} ${x} ${y})"/>`;
            return `<path d="M54 64 C66 44 134 44 146 64" fill="none" stroke="#8C5A3C" stroke-width="5" stroke-linecap="round"/>${leaf(60, 54, -50)}${leaf(74, 44, -30)}${leaf(126, 44, 30)}${leaf(140, 54, 50)}${leaf(87, 39, -12)}${leaf(113, 39, 12)}<path d="M100 26 L109 38 L100 50 L91 38 Z" fill="#3BD58A" ${o} stroke-width="3"/><path d="M96 34 L100 30 L104 34" fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round" opacity=".8"/>`;
        }
        case 'thunder':
            return `<path d="M60 66 C60 40 140 40 140 66" fill="none" stroke="#46557A" stroke-width="5" stroke-linecap="round"/><path d="M114 40 a10 10 0 0 1 10 -12 a13 13 0 0 1 24 2 a9 9 0 0 1 4 17 L118 47 a8 8 0 0 1 -4 -7 Z" fill="#E8EEF7" ${o} stroke-width="3"/><path d="M134 46 L126 60 L134 60 L128 74 L144 56 L136 56 L142 46 Z" fill="#FFD23F" ${o} stroke-width="2.5"/>`;
        case 'horn':
            return `<path d="M64 50 C56 34 60 20 70 14 C70 26 76 36 82 42 Z M136 50 C144 34 140 20 130 14 C130 26 124 36 118 42 Z" fill="#E2504A" ${o}/>`;
        default:
            return '';
    }
}
function faceAccSvg(id: string) {
    switch (id) {
        case 'glasses':
            return `<circle cx="80" cy="98" r="14" fill="#fff" fill-opacity=".25" ${o} stroke-width="3.5"/><circle cx="120" cy="98" r="14" fill="#fff" fill-opacity=".25" ${o} stroke-width="3.5"/><path d="M94 97 Q100 93 106 97" fill="none" ${o} stroke-width="3.5"/>`;
        case 'band':
            return `<g transform="translate(134 116) rotate(-28)"><rect x="-13" y="-5.5" width="26" height="11" rx="5.5" fill="#F5CFA0" ${o} stroke-width="2.5"/><rect x="-4.5" y="-5.5" width="9" height="11" fill="#E9B57E"/></g>`;
        case 'sticker':
            return `<path d="${star(66, 116, 8, 3.6)}" fill="#FFD23F" ${o} stroke-width="2.5"/>`;
        case 'goggles':
            return `<path d="M48 97 L62 97 M138 97 L152 97" stroke="#2F8F9D" stroke-width="7" stroke-linecap="round"/><circle cx="80" cy="98" r="16" fill="#9FD8F5" fill-opacity=".75" stroke="#2F8F9D" stroke-width="6"/><circle cx="120" cy="98" r="16" fill="#9FD8F5" fill-opacity=".75" stroke="#2F8F9D" stroke-width="6"/><path d="M95 98 L105 98" stroke="#2F8F9D" stroke-width="5"/><path d="M72 92 Q76 88 81 88 M112 92 Q116 88 121 88" fill="none" stroke="#fff" stroke-width="2.5" stroke-linecap="round"/>`;
        case 'shades':
            return `<path d="M64 92 L96 92 L94 106 Q80 112 66 106 Z M104 92 L136 92 L134 106 Q120 112 106 106 Z" fill="${L}"/><path d="M60 92 L140 92" ${o} stroke-width="3.5"/>`;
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

/** 畫出頭像 SVG 字串；所有內容都來自上面的常數，設定值只用來查表 */
export function renderAvatarSvg(
    raw: AvatarConfig,
    { background = true, frame }: { background?: boolean; /** 放進另一張 SVG 裡時的位置和大小 */ frame?: { x: number; y: number; size: number } } = {},
): string {
    const c = normalizeAvatar(raw) ?? DEFAULT_AVATAR;
    const face = byId(FACES, c.face);
    const hair = byId(HAIRS, c.hair);
    const skin = SKIN[c.skin];
    const hairFill = `fill="${HAIR_COLORS[c.hairColor]}" ${o}`;
    const shine = hair.id === 'buzz' ? '' : `<path d="M70 46 Q84 36 100 36" fill="none" stroke="#fff" stroke-width="4" stroke-linecap="round" opacity=".35"/>`;
    const box = frame
        ? `x="${Number(frame.x)}" y="${Number(frame.y)}" width="${Number(frame.size)}" height="${Number(frame.size)}" overflow="visible"`
        : 'style="display:block;width:100%;height:100%"';
    return `<svg viewBox="0 0 200 200" xmlns="http://www.w3.org/2000/svg" aria-hidden="true" focusable="false" ${box}>${
        background ? `<rect width="200" height="200" fill="${BG[c.bg]}"/><circle cx="100" cy="92" r="78" fill="#fff" opacity=".22"/>` : ''
    }${hair.back ? `<path d="${hair.back}" ${hairFill}/>` : ''}${outfitSvg(c.outfit, CLOTH[c.outfitColor], skin)}<rect x="88" y="132" width="24" height="26" fill="${skin}" ${o}/><circle cx="${100 - face.ear}" cy="100" r="11" fill="${skin}" ${o}/><circle cx="${100 + face.ear}" cy="100" r="11" fill="${skin}" ${o}/><path d="${face.d}" fill="${skin}" ${o}/>${byId(CHEEKS, c.cheek).svg()}${byId(EYES, c.eyes).svg()}${byId(MOUTHS, c.mouth).svg()}<path d="${hair.front}" ${hairFill}/>${shine}${
        hair.tie ? `<circle cx="${hair.tie[0]}" cy="${hair.tie[1]}" r="6" fill="${CLOTH[0]}" ${o} stroke-width="3"/>` : ''
    }${faceAccSvg(c.faceAcc)}${hatSvg(c.hat, CLOTH[c.hatColor])}</svg>`;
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
