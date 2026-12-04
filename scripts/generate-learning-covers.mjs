/**
 * 產生學習項目的插畫封面（SVG，800×500，16:10，和遊戲封面同比例）。
 * 畫面本身有特色的學習遊戲改用截圖（scripts/capture-game-covers.mjs），
 * 白底題目頁的數學單元、概念站、句子重組則用這裡畫的封面，免得縮圖長得都一樣。
 *
 * 用法：node scripts/generate-learning-covers.mjs [id...]
 * 產出：public/games/covers/learning/<id>.svg
 *       首頁入口圖示：public/images/entries/<id>.svg（240×240）
 */
import fs from 'node:fs';
import path from 'node:path';

const OUT = path.resolve('public/games/covers/learning');
const W = 800;
const H = 500;
const FONT = `'Nunito','Baloo 2','PingFang TC','Noto Sans TC','Microsoft JhengHei',sans-serif`;
/** 用 <img> 顯示的 SVG 不能載入外部圖檔，所以怪獸圖要內嵌成 data URI */
const embedPng = (rel) => `data:image/png;base64,${fs.readFileSync(path.resolve('public/images', rel)).toString('base64')}`;
const KAI = `'BiauKai','Kaiti TC','STKaiti','DFKai-SB','KaiTi',serif`;

/* ---------- 共用小工具 ---------- */
const r1 = (n) => Math.round(n * 10) / 10;
const pts = (arr) => arr.map(([x, y]) => `${r1(x)},${r1(y)}`).join(' ');
const text = (x, y, s, { size = 40, fill = '#fff', weight = 900, anchor = 'middle', font = FONT, extra = '' } = {}) =>
    `<text x="${x}" y="${y}" font-family="${font}" font-size="${size}" font-weight="${weight}" fill="${fill}" text-anchor="${anchor}" dominant-baseline="central" ${extra}>${s}</text>`;
const pill = (cx, cy, label, { size = 34, fill = '#fff', color = '#1f2937', padX = 22 } = {}) => {
    const w = label.length * size * 0.62 + padX * 2;
    const h = size * 1.6;
    return `<g filter="url(#sh)"><rect x="${r1(cx - w / 2)}" y="${r1(cy - h / 2)}" width="${r1(w)}" height="${r1(h)}" rx="${r1(h / 2)}" fill="${fill}"/>${text(cx, cy + 1, label, { size, fill: color })}</g>`;
};
/** 四角星閃光 */
const sparkle = (x, y, s, o = 0.9) =>
    `<path d="M${x} ${y - s} Q${x} ${y} ${x + s} ${y} Q${x} ${y} ${x} ${y + s} Q${x} ${y} ${x - s} ${y} Q${x} ${y} ${x} ${y - s}Z" fill="#fff" opacity="${o}"/>`;

/** 背景：斜向漸層 + 柔和光斑 + 點點 + 閃光 */
const frame = (c1, c2, body) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}">
<defs>
  <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${c1}"/><stop offset="1" stop-color="${c2}"/></linearGradient>
  <pattern id="dots" width="28" height="28" patternUnits="userSpaceOnUse"><circle cx="2" cy="2" r="2" fill="#fff" opacity=".22"/></pattern>
  <filter id="sh" x="-20%" y="-20%" width="140%" height="150%"><feDropShadow dx="0" dy="8" stdDeviation="8" flood-color="#0f172a" flood-opacity=".22"/></filter>
  <filter id="soft" x="-20%" y="-20%" width="140%" height="140%"><feDropShadow dx="0" dy="4" stdDeviation="4" flood-color="#0f172a" flood-opacity=".18"/></filter>
</defs>
<rect width="${W}" height="${H}" fill="url(#bg)"/>
<rect width="${W}" height="${H}" fill="url(#dots)"/>
<circle cx="90" cy="70" r="140" fill="#fff" opacity=".16"/>
<circle cx="730" cy="450" r="190" fill="#fff" opacity=".12"/>
<circle cx="700" cy="60" r="60" fill="#fff" opacity=".14"/>
${sparkle(120, 400, 16, 0.75)}${sparkle(690, 150, 12, 0.8)}${sparkle(560, 60, 9, 0.7)}
${body}
</svg>
`;

/* ---------- 各項目的圖案 ---------- */
const COVERS = {
    /* 分數：披薩少一片，旁邊寫 3/4 */
    fractions: () => {
        const cx = 340, cy = 265, r = 150;
        const slice = (a0, a1, dx = 0, dy = 0) => {
            const p = (a) => [cx + dx + r * Math.cos(a), cy + dy + r * Math.sin(a)];
            const [x0, y0] = p(a0), [x1, y1] = p(a1);
            return `<path d="M${cx + dx} ${cy + dy} L${r1(x0)} ${r1(y0)} A${r} ${r} 0 0 1 ${r1(x1)} ${r1(y1)} Z" fill="#FDE68A" stroke="#F59E0B" stroke-width="14" stroke-linejoin="round"/>`;
        };
        const pep = (x, y) => `<circle cx="${x}" cy="${y}" r="17" fill="#EF4444"/><circle cx="${x - 5}" cy="${y - 5}" r="5" fill="#FCA5A5"/>`;
        const q = Math.PI / 2;
        return frame('#FBCFE8', '#EC4899', `
<g filter="url(#sh)">
  ${slice(0, q)}${slice(q, 2 * q)}${slice(2 * q, 3 * q)}
  ${pep(280, 330)}${pep(400, 320)}${pep(250, 230)}${pep(310, 190)}${pep(390, 380)}${pep(220, 300)}
</g>
<g filter="url(#sh)" transform="rotate(-8 ${cx} ${cy})">
  ${slice(3 * q, 4 * q, 46, -46)}
  ${pep(cx + 46 + 70, cy - 46 - 60)}${pep(cx + 46 + 40, cy - 46 - 110)}
</g>
<g filter="url(#sh)">
  <rect x="560" y="300" width="150" height="150" rx="34" fill="#fff"/>
  ${text(635, 343, '3', { size: 58, fill: '#DB2777' })}
  <rect x="598" y="373" width="74" height="8" rx="4" fill="#DB2777"/>
  ${text(635, 412, '4', { size: 58, fill: '#DB2777' })}
</g>`);
    },

    /* 因數與倍數：1–30 數字表，3 的倍數圈起來 */
    factors_multiples: () => {
        const cols = 6, rows = 5, cw = 72, ch = 62, x0 = 400 - (cols * cw) / 2, y0 = 92;
        let cells = '';
        for (let n = 1; n <= 30; n++) {
            const i = (n - 1) % cols, j = Math.floor((n - 1) / cols);
            const cx = x0 + i * cw + cw / 2, cy = y0 + j * ch + ch / 2;
            const hit = n % 3 === 0;
            if (hit) cells += `<circle cx="${cx}" cy="${cy}" r="25" fill="#FDE047"/><circle cx="${cx}" cy="${cy}" r="25" fill="none" stroke="#F59E0B" stroke-width="4"/>`;
            cells += text(cx, cy + 1, n, { size: 26, fill: hit ? '#92400E' : '#0E7490', weight: hit ? 900 : 700 });
        }
        return frame('#A5F3FC', '#0891B2', `
<g filter="url(#sh)"><rect x="${x0 - 22}" y="${y0 - 22}" width="${cols * cw + 44}" height="${rows * ch + 44}" rx="30" fill="#fff"/></g>
${cells}
${pill(668, 82, '× 3', { size: 30, fill: '#F59E0B', color: '#fff' })}`);
    },

    /* 周長：一塊草地，瓢蟲沿著虛線邊界走 */
    perimeter: () => {
        const x = 200, y = 130, w = 400, h = 240;
        const bug = (bx, by, rot) => `<g transform="translate(${bx} ${by}) rotate(${rot})" filter="url(#soft)">
  <circle cx="0" cy="-20" r="11" fill="#1f2937"/>
  <ellipse cx="0" cy="0" rx="22" ry="24" fill="#EF4444"/>
  <line x1="0" y1="-22" x2="0" y2="24" stroke="#1f2937" stroke-width="3"/>
  <circle cx="-10" cy="-4" r="5" fill="#1f2937"/><circle cx="10" cy="-4" r="5" fill="#1f2937"/><circle cx="-9" cy="12" r="4" fill="#1f2937"/><circle cx="9" cy="12" r="4" fill="#1f2937"/>
</g>`;
        return frame('#FEF08A', '#F59E0B', `
<g filter="url(#sh)"><rect x="${x}" y="${y}" width="${w}" height="${h}" rx="18" fill="#86EFAC"/></g>
<rect x="${x + 18}" y="${y + 18}" width="${w - 36}" height="${h - 36}" rx="10" fill="#4ADE80" opacity=".55"/>
<circle cx="300" cy="230" r="22" fill="#F472B6"/><circle cx="300" cy="230" r="9" fill="#FDE047"/>
<circle cx="370" cy="290" r="18" fill="#fff"/><circle cx="370" cy="290" r="7" fill="#FDE047"/>
<circle cx="470" cy="215" r="20" fill="#A78BFA"/><circle cx="470" cy="215" r="8" fill="#FDE047"/>
<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="18" fill="none" stroke="#fff" stroke-width="9" stroke-dasharray="22 16" stroke-linecap="round"/>
${bug(x + w, y + 70, 180)}
<path d="M${x + w + 30} ${y + 140} l0 34 m-12 -14 l12 14 l12 -14" stroke="#fff" stroke-width="6" fill="none" stroke-linecap="round" stroke-linejoin="round"/>
${pill(400, y - 36, '12 公分', { size: 28, color: '#B45309' })}
${pill(x - 70, y + h / 2, '8', { size: 30, color: '#B45309' })}`);
    },

    /* 面積：7×4 方格，正在一格一格塗滿 */
    area: () => {
        const cols = 7, rows = 4, s = 58, x0 = 400 - (cols * s) / 2, y0 = 120;
        const palette = ['#818CF8', '#A78BFA', '#6366F1', '#C4B5FD'];
        let cells = '';
        let k = 0;
        for (let j = 0; j < rows; j++)
            for (let i = 0; i < cols; i++, k++) {
                const filled = k < 19;
                cells += `<rect x="${x0 + i * s + 3}" y="${y0 + j * s + 3}" width="${s - 6}" height="${s - 6}" rx="10" fill="${filled ? palette[(i + j) % palette.length] : '#fff'}" ${filled ? '' : 'stroke="#C7D2FE" stroke-width="3" stroke-dasharray="7 6"'}/>`;
            }
        const nx = x0 + (19 % cols) * s + 3, ny = y0 + Math.floor(19 / cols) * s + 3;
        return frame('#E0E7FF', '#6366F1', `
<g filter="url(#sh)"><rect x="${x0 - 18}" y="${y0 - 18}" width="${cols * s + 36}" height="${rows * s + 36}" rx="26" fill="#EEF2FF"/></g>
${cells}
<g filter="url(#sh)" transform="rotate(-10 ${nx + 26} ${ny - 30})"><rect x="${nx}" y="${ny - 58}" width="${s - 6}" height="${s - 6}" rx="10" fill="#FBBF24"/></g>
${pill(400, y0 + rows * s + 64, '7 × 4', { size: 32, color: '#4338CA' })}`);
    },

    /* 體積：等角視角的小方塊堆成長方體，上面還有一顆正要放下來 */
    volume: () => {
        const a = 46, b = 26, h = 52, ox = 377, oy = 218;
        const P = (x, y, z) => [ox + (x - y) * a, oy + (x + y) * b - z * h];
        const cube = (i, j, k, top = '#7DD3FC', left = '#0EA5E9', right = '#0284C7', dy = 0) => {
            const t = (p) => [p[0], p[1] + dy];
            const topF = [P(i, j, k + 1), P(i + 1, j, k + 1), P(i + 1, j + 1, k + 1), P(i, j + 1, k + 1)].map(t);
            const xF = [P(i + 1, j, k), P(i + 1, j + 1, k), P(i + 1, j + 1, k + 1), P(i + 1, j, k + 1)].map(t);
            const yF = [P(i, j + 1, k), P(i + 1, j + 1, k), P(i + 1, j + 1, k + 1), P(i, j + 1, k + 1)].map(t);
            const st = 'stroke="#fff" stroke-width="2.5" stroke-linejoin="round"';
            return `<polygon points="${pts(xF)}" fill="${right}" ${st}/><polygon points="${pts(yF)}" fill="${left}" ${st}/><polygon points="${pts(topF)}" fill="${top}" ${st}/>`;
        };
        const list = [];
        for (let i = 0; i < 4; i++) for (let j = 0; j < 3; j++) for (let k = 0; k < 2; k++) {
            if (k === 1 && i === 3 && j === 0) continue; // 留一格空位
            list.push([i, j, k]);
        }
        list.sort((p, q) => p[0] + p[1] + p[2] - (q[0] + q[1] + q[2]) || p[2] - q[2]);
        return frame('#BAE6FD', '#0369A1', `
<g filter="url(#sh)">${list.map(([i, j, k]) => cube(i, j, k)).join('')}</g>
<g filter="url(#sh)">${cube(3, 0, 1, '#FDE68A', '#FBBF24', '#F59E0B', -100)}</g>
<path d="M${P(3.5, 0.5, 2)[0]} ${P(3.5, 0.5, 2)[1] - 30} l0 30 m-11 -12 l11 12 l11 -12" stroke="#fff" stroke-width="5" fill="none" stroke-linecap="round" stroke-linejoin="round"/>
${pill(170, 420, '4 × 3 × 2', { size: 28, color: '#0369A1' })}`);
    },

    /* 一元一次方程式：天平兩邊一樣重 */
    linear_equation: () => {
        const pan = (cx, cy) => `<line x1="${cx - 70}" y1="${cy}" x2="${cx}" y2="${cy - 120}" stroke="#065F46" stroke-width="4"/><line x1="${cx + 70}" y1="${cy}" x2="${cx}" y2="${cy - 120}" stroke="#065F46" stroke-width="4"/>
<path d="M${cx - 95} ${cy} h190 a95 34 0 0 1 -190 0z" fill="#fff" filter="url(#soft)"/>`;
        const weight = (x, y) => `<circle cx="${x}" cy="${y}" r="17" fill="#FBBF24" stroke="#fff" stroke-width="3"/>${text(x, y + 1, '1', { size: 18, fill: '#92400E' })}`;
        const L = 230, R = 570, py = 300;
        const rightW = [[-58, 0], [-20, 0], [18, 0], [56, 0], [-39, -32], [-1, -32], [37, -32]].map(([dx, dy]) => weight(R + dx, py - 18 + dy)).join('');
        return frame('#A7F3D0', '#059669', `
<g filter="url(#sh)">
  <path d="M340 450 h120 l-24 -40 h-72z" fill="#065F46"/>
  <rect x="392" y="140" width="16" height="275" rx="8" fill="#065F46"/>
  <rect x="${L - 10}" y="172" width="${R - L + 20}" height="16" rx="8" fill="#065F46"/>
  <circle cx="400" cy="150" r="22" fill="#FBBF24" stroke="#065F46" stroke-width="6"/>
</g>
${pan(L, py)}${pan(R, py)}
<g filter="url(#soft)"><rect x="${L - 70}" y="${py - 74}" width="62" height="62" rx="14" fill="#6366F1"/>${text(L - 39, py - 43, 'x', { size: 40, font: `Georgia,'Times New Roman',serif`, weight: 700, extra: 'font-style="italic"' })}</g>
${weight(L + 22, py - 18)}${weight(L + 60, py - 18)}${weight(L + 41, py - 50)}
${rightW}
${pill(400, 70, 'x + 3 = 7', { size: 32, color: '#047857' })}`);
    },

    /* 多項式：代數磚 x²、x、1 */
    polynomials: () => {
        const tile = (x, y, w, h, fill, label, size = 34) =>
            `<g filter="url(#soft)"><rect x="${x}" y="${y}" width="${w}" height="${h}" rx="14" fill="${fill}" stroke="#fff" stroke-width="4"/>${text(x + w / 2, y + h / 2 + 1, label, { size, font: `Georgia,'Times New Roman',serif`, weight: 700, extra: 'font-style="italic"' })}</g>`;
        const X = 150, S = 46;
        return frame('#DDD6FE', '#7C3AED', `
${tile(X, 120, 170, 170, '#3B82F6', 'x²', 56)}
${tile(X + 200, 120, S, 170, '#10B981', 'x', 30)}${tile(X + 260, 120, S, 170, '#10B981', 'x', 30)}${tile(X + 320, 120, S, 170, '#10B981', 'x', 30)}
${tile(X + 400, 120, S, S, '#F59E0B', '1', 24)}${tile(X + 456, 120, S, S, '#F59E0B', '1', 24)}
${tile(X + 400, 176, S, S, '#F59E0B', '1', 24)}${tile(X + 456, 176, S, S, '#F59E0B', '1', 24)}
${pill(400, 380, 'x² + 3x + 4', { size: 34, color: '#6D28D9' })}`);
    },

    /* 怪獸單字闖關：三隻初始夥伴站在草地上，頭上是單字字母 */
    word_quest: () => {
        const mon = (file, x, y, s) => `<image href="${embedPng(`monsters/new/${file}.png`)}" x="${x}" y="${y}" width="${s}" height="${s}" filter="url(#soft)"/>`;
        const tile = (x, y, ch, fill, rot) =>
            `<g filter="url(#soft)" transform="rotate(${rot} ${x + 30} ${y + 30})"><rect x="${x}" y="${y}" width="60" height="60" rx="14" fill="${fill}"/>${text(x + 30, y + 31, ch, { size: 36, fill: '#1f2937' })}</g>`;
        return frame('#C4B5FD', '#6D28D9', `
<ellipse cx="400" cy="470" rx="420" ry="110" fill="#4ADE80"/>
<ellipse cx="400" cy="480" rx="360" ry="80" fill="#22C55E"/>
<ellipse cx="400" cy="420" rx="250" ry="26" fill="#000" opacity=".12"/>
${mon('penguin_knight', 150, 200, 210)}${mon('moon_bunny', 450, 200, 210)}${mon('phoenix_chick', 285, 160, 240)}
${tile(268, 60, 'W', '#FDE68A', -8)}${tile(340, 50, 'O', '#A7F3D0', 4)}${tile(412, 60, 'R', '#BFDBFE', -4)}${tile(484, 52, 'D', '#FBCFE8', 8)}`);
    },

    /* 成語大挑戰：展開的卷軸寫著四字成語，蓋上紅色印章 */
    idiom: () =>
        frame('#FECACA', '#BE123C', `
<g filter="url(#sh)">
  <rect x="150" y="140" width="500" height="200" fill="#FEF3C7"/>
  <rect x="150" y="140" width="500" height="200" fill="none" stroke="#F59E0B" stroke-width="4" stroke-dasharray="2 10" opacity=".5"/>
  <rect x="118" y="124" width="34" height="232" rx="14" fill="#92400E"/><rect x="648" y="124" width="34" height="232" rx="14" fill="#92400E"/>
  <rect x="124" y="112" width="22" height="20" rx="6" fill="#FBBF24"/><rect x="124" y="348" width="22" height="20" rx="6" fill="#FBBF24"/>
  <rect x="654" y="112" width="22" height="20" rx="6" fill="#FBBF24"/><rect x="654" y="348" width="22" height="20" rx="6" fill="#FBBF24"/>
</g>
${['一', '石', '二', '鳥'].map((c, i) => text(235 + i * 105, 240, c, { size: 92, fill: '#1f2937', font: KAI, weight: 400 })).join('')}
<g transform="rotate(-8 600 330)"><rect x="566" y="296" width="68" height="68" rx="10" fill="#DC2626" opacity=".9"/>${text(600, 331, '妙', { size: 44, fill: '#fff', font: KAI, weight: 400 })}</g>
${pill(400, 420, '四字成語', { size: 28, color: '#BE123C' })}`),

    /* 加法：計算機鍵盤，答案正跳出來 */
    akila: () => {
        const keys = ['7', '8', '9', '4', '5', '6', '1', '2', '3'];
        const kx = 210, ky = 150, k = 70;
        const keyEls = keys.map((d, i) => {
            const x = kx + (i % 3) * (k + 12), y = ky + Math.floor(i / 3) * (k + 12);
            const hot = d === '5';
            return `<rect x="${x}" y="${y}" width="${k}" height="${k}" rx="18" fill="${hot ? '#FBBF24' : '#fff'}"/><rect x="${x}" y="${y + k - 12}" width="${k}" height="12" rx="6" fill="#000" opacity=".08"/>${text(x + k / 2, y + k / 2 - 2, d, { size: 34, fill: hot ? '#92400E' : '#1E3A8A' })}`;
        }).join('');
        return frame('#BFDBFE', '#2563EB', `
<g filter="url(#sh)"><rect x="${kx - 26}" y="${ky - 26}" width="${3 * k + 24 + 52}" height="${3 * k + 24 + 52}" rx="34" fill="#DBEAFE"/></g>
<g filter="url(#soft)">${keyEls}</g>
<g filter="url(#sh)"><rect x="500" y="120" width="190" height="96" rx="28" fill="#fff"/>${text(595, 168, '23+19', { size: 38, fill: '#1E3A8A' })}</g>
<g filter="url(#sh)"><circle cx="600" cy="320" r="62" fill="#F472B6"/>${text(600, 322, '42', { size: 52 })}</g>
<path d="M595 228 v20 m-10 -8 l10 10 l10 -10" stroke="#fff" stroke-width="6" fill="none" stroke-linecap="round" stroke-linejoin="round"/>
${sparkle(680, 270, 14)}`);
    },

    /* 減法：五顆蘋果拿走兩顆 */
    subtraction: () => {
        const apple = (x, y, gone = false) => `<g filter="url(#soft)" opacity="${gone ? 0.95 : 1}" transform="translate(${x} ${y})${gone ? ' rotate(14)' : ''}">
  <path d="M0 -30 q4 -16 14 -22" stroke="#78350F" stroke-width="6" fill="none" stroke-linecap="round"/>
  <path d="M4 -34 q22 -18 34 -2 q-18 12 -34 2z" fill="#22C55E"/>
  <path d="M0 -22 c-30 -18 -58 4 -52 34 c4 26 30 44 52 32 c22 12 48 -6 52 -32 c6 -30 -22 -52 -52 -34z" fill="${gone ? '#FCA5A5' : '#EF4444'}"/>
  <ellipse cx="-22" cy="-4" rx="9" ry="14" fill="#fff" opacity=".35"/>
</g>`;
        return frame('#BBF7D0', '#059669', `
<g filter="url(#sh)"><rect x="90" y="215" width="490" height="150" rx="36" fill="#fff" opacity=".9"/></g>
${apple(160, 292)}${apple(272, 292)}${apple(384, 292)}
<rect x="450" y="232" width="110" height="116" rx="22" fill="none" stroke="#86EFAC" stroke-width="5" stroke-dasharray="12 9"/>
${apple(610, 170, true)}${apple(690, 250, true)}
${pill(335, 425, '5 − 2 = 3', { size: 32, color: '#047857' })}
${pill(140, 90, 'Combo ×5', { size: 24, fill: '#F97316', color: '#fff' })}`);
    },

    /* 乘法：3 排 × 4 顆糖果 */
    multiplication: () => {
        const colors = ['#F472B6', '#FBBF24', '#34D399', '#60A5FA'];
        const x0 = 205, y0 = 140, gx = 92, gy = 88;
        let candies = '';
        for (let j = 0; j < 3; j++)
            for (let i = 0; i < 4; i++) {
                const x = x0 + i * gx, y = y0 + j * gy, c = colors[(i + j) % colors.length];
                candies += `<g transform="translate(${x} ${y})"><path d="M-44 -14 l14 14 l-14 14z M44 -14 l-14 14 l14 14z" fill="${c}" opacity=".75"/><circle r="28" fill="${c}"/><path d="M-16 -12 q16 -14 32 0" stroke="#fff" stroke-width="5" fill="none" stroke-linecap="round" opacity=".7"/></g>`;
            }
        return frame('#E9D5FF', '#7C3AED', `
<g filter="url(#sh)"><rect x="${x0 - 62}" y="${y0 - 58}" width="${3 * gx + 124}" height="${2 * gy + 116}" rx="34" fill="#F5F3FF"/></g>
<g filter="url(#soft)">${candies}</g>
${text(x0 - 90, y0 + gy, '3', { size: 44, fill: '#fff' })}
${text(x0 + 1.5 * gx, y0 - 92, '4', { size: 44, fill: '#fff' })}
${pill(635, 330, '3 × 4 = 12', { size: 30, color: '#6D28D9' })}
${pill(650, 110, 'Combo ×5', { size: 24, fill: '#F97316', color: '#fff' })}`);
    },

    /* 除法：12 片餅乾平分到 3 個盤子 */
    division: () => {
        const cookie = (x, y) => `<g transform="translate(${x} ${y})"><circle r="22" fill="#D97706"/><circle r="18" fill="#F59E0B"/><circle cx="-7" cy="-5" r="3.5" fill="#78350F"/><circle cx="7" cy="2" r="3.5" fill="#78350F"/><circle cx="-2" cy="9" r="3" fill="#78350F"/></g>`;
        const plate = (cx, cy) => `<g filter="url(#sh)"><ellipse cx="${cx}" cy="${cy}" rx="105" ry="44" fill="#fff"/><ellipse cx="${cx}" cy="${cy - 4}" rx="80" ry="30" fill="#FFF7ED"/></g>
<g filter="url(#soft)">${cookie(cx - 42, cy - 14)}${cookie(cx + 4, cy - 18)}${cookie(cx + 46, cy - 10)}${cookie(cx - 4, cy - 46)}</g>`;
        return frame('#FED7AA', '#EA580C', `
${plate(170, 300)}${plate(400, 300)}${plate(630, 300)}
${pill(400, 120, '12 ÷ 3 = 4', { size: 32, color: '#C2410C' })}
${pill(400, 425, 'Combo ×5', { size: 24, fill: '#7C3AED', color: '#fff' })}`);
    },

    /* 英文書港：帆船載著單字旗 */
    english_harbour: () =>
        frame('#99F6E4', '#0F766E', `
<path d="M0 360 q100 -30 200 0 t200 0 t200 0 t200 0 v140 h-800z" fill="#0EA5E9" opacity=".55"/>
<g filter="url(#sh)">
  <path d="M200 330 h360 l-50 70 h-260z" fill="#B45309"/>
  <rect x="200" y="322" width="360" height="16" rx="8" fill="#92400E"/>
  <rect x="372" y="90" width="12" height="236" rx="6" fill="#78350F"/>
  <path d="M390 110 L390 300 L540 300 Z" fill="#fff"/>
  <path d="M366 140 L366 300 L246 300 Z" fill="#FDE68A"/>
  <path d="M384 90 l52 16 l-52 16z" fill="#EF4444"/>
</g>
<g filter="url(#soft)">
  <rect x="560" y="130" width="140" height="56" rx="16" fill="#fff"/>${text(630, 158, 'apple', { size: 30, fill: '#0F766E' })}
  <rect x="590" y="206" width="110" height="56" rx="16" fill="#FDE68A"/>${text(645, 234, 'cat', { size: 30, fill: '#92400E' })}
  <rect x="90" y="150" width="120" height="56" rx="16" fill="#fff"/>${text(150, 178, 'ship', { size: 30, fill: '#0F766E' })}
</g>
<path d="M0 410 q100 -26 200 0 t200 0 t200 0 t200 0 v90 h-800z" fill="#0284C7"/>
<path d="M60 440 q30 -10 60 0 M520 455 q30 -10 60 0 M300 470 q30 -10 60 0" stroke="#fff" stroke-width="5" fill="none" stroke-linecap="round" opacity=".6"/>`),

    /* 句子重組：單字卡排成一句，有一張正被拿起來 */
    sentence: () => {
        const card = (x, y, word, fill, rot = 0, w = word.length * 26 + 56) =>
            `<g filter="url(#sh)" transform="rotate(${rot} ${x + w / 2} ${y + 40})"><rect x="${x}" y="${y}" width="${w}" height="80" rx="20" fill="${fill}"/><rect x="${x}" y="${y + 64}" width="${w}" height="16" rx="8" fill="#000" opacity=".08"/>${text(x + w / 2, y + 37, word, { size: 40, fill: '#1f2937' })}</g>`;
        return frame('#FBCFE8', '#DB2777', `
<g filter="url(#sh)"><rect x="110" y="250" width="580" height="130" rx="32" fill="#fff" opacity=".9"/></g>
${card(140, 275, 'I', '#FDE68A')}${card(232, 275, 'can', '#A7F3D0')}
<rect x="380" y="275" width="132" height="80" rx="20" fill="none" stroke="#F472B6" stroke-width="5" stroke-dasharray="14 10"/>
${card(540, 275, 'fast', '#BFDBFE')}
${card(392, 120, 'run', '#FBCFE8', -9)}
<path d="M450 222 q4 22 0 40 m-12 -12 l12 13 l12 -13" stroke="#fff" stroke-width="6" fill="none" stroke-linecap="round" stroke-linejoin="round"/>
<path d="M600 150 l34 -50 M622 170 l50 -20" stroke="#fff" stroke-width="6" stroke-linecap="round" opacity=".8"/>`);
    },

    /* 國語概念站：米字格裡一個毛筆字，旁邊放一枝毛筆 */
    concept_chinese: () => {
        const x = 260, y = 90, s = 280;
        return frame('#FECDD3', '#E11D48', `
<g filter="url(#sh)"><rect x="${x}" y="${y}" width="${s}" height="${s}" rx="20" fill="#FFFBEB"/></g>
<rect x="${x + 14}" y="${y + 14}" width="${s - 28}" height="${s - 28}" fill="none" stroke="#F87171" stroke-width="4"/>
<g stroke="#FCA5A5" stroke-width="2.5" stroke-dasharray="10 8">
  <line x1="${x + 14}" y1="${y + s / 2}" x2="${x + s - 14}" y2="${y + s / 2}"/><line x1="${x + s / 2}" y1="${y + 14}" x2="${x + s / 2}" y2="${y + s - 14}"/>
  <line x1="${x + 14}" y1="${y + 14}" x2="${x + s - 14}" y2="${y + s - 14}"/><line x1="${x + s - 14}" y1="${y + 14}" x2="${x + 14}" y2="${y + s - 14}"/>
</g>
${text(x + s / 2, y + s / 2 + 6, '學', { size: 200, fill: '#1f2937', font: KAI, weight: 400 })}
<g filter="url(#sh)" transform="rotate(32 610 260)">
  <rect x="596" y="90" width="28" height="230" rx="10" fill="#92400E"/>
  <rect x="596" y="110" width="28" height="12" fill="#FBBF24"/>
  <rect x="592" y="300" width="36" height="26" rx="6" fill="#1f2937"/>
  <path d="M594 326 q16 90 16 96 q0 -6 16 -96z" fill="#1f2937"/>
</g>
<circle cx="170" cy="400" r="34" fill="#1f2937" opacity=".85"/><circle cx="160" cy="390" r="9" fill="#fff" opacity=".25"/>`);
    },

    /* 英語概念站：A B C 積木 + 對話泡泡 */
    concept_english: () => {
        const block = (x, y, s, letter, face, side, rot = 0) =>
            `<g filter="url(#sh)" transform="rotate(${rot} ${x + s / 2} ${y + s / 2})">
  <rect x="${x}" y="${y}" width="${s}" height="${s}" rx="18" fill="${side}"/>
  <rect x="${x + 10}" y="${y + 10}" width="${s - 20}" height="${s - 20}" rx="12" fill="${face}"/>
  ${text(x + s / 2, y + s / 2 + 4, letter, { size: s * 0.56, fill: '#fff' })}
</g>`;
        return frame('#99F6E4', '#0D9488', `
${block(200, 270, 150, 'A', '#F87171', '#DC2626')}
${block(370, 270, 150, 'B', '#60A5FA', '#2563EB')}
${block(285, 110, 150, 'C', '#FBBF24', '#D97706', 6)}
<g filter="url(#sh)">
  <rect x="540" y="100" width="170" height="110" rx="32" fill="#fff"/>
  <path d="M580 205 l-18 44 l50 -40z" fill="#fff"/>
  ${text(625, 155, 'Hi!', { size: 52, fill: '#0F766E' })}
</g>`);
    },

    /* 數學概念站：尺、三角板和四則運算符號 */
    concept_math: () => {
        let ticks = '';
        for (let i = 0; i <= 14; i++) ticks += `<line x1="${150 + i * 30}" y1="330" x2="${150 + i * 30}" y2="${i % 5 === 0 ? 362 : 350}" stroke="#92400E" stroke-width="4" stroke-linecap="round"/>`;
        const bubble = (x, y, r, s, fill) => `<g filter="url(#soft)"><circle cx="${x}" cy="${y}" r="${r}" fill="${fill}"/>${text(x, y + 2, s, { size: r * 1.15 })}</g>`;
        return frame('#C7D2FE', '#4338CA', `
<g filter="url(#sh)" transform="rotate(-6 360 360)"><rect x="130" y="320" width="460" height="80" rx="14" fill="#FCD34D"/>${ticks}</g>
<g filter="url(#sh)"><path d="M220 120 L220 300 L420 300 Z" fill="#fff" opacity=".85"/><path d="M252 190 L252 272 L334 272 Z" fill="#A5B4FC"/></g>
${bubble(520, 140, 44, '+', '#F472B6')}${bubble(640, 210, 40, '−', '#34D399')}
${bubble(560, 270, 36, '×', '#FB923C')}${bubble(670, 100, 32, '÷', '#38BDF8')}
${text(130, 92, '123', { size: 48, fill: '#fff', extra: 'opacity=".9"' })}`);
    },

    /* 自然概念站：燒瓶冒泡、葉子、磁鐵 */
    concept_science: () =>
        frame('#BBF7D0', '#16A34A', `
<g filter="url(#sh)">
  <path d="M352 90 h96 v110 l92 170 a28 28 0 0 1 -24 42 h-232 a28 28 0 0 1 -24 -42 l92 -170z" fill="#fff" opacity=".95"/>
  <path d="M313 300 h174 l40 72 a12 12 0 0 1 -10 18 h-234 a12 12 0 0 1 -10 -18z" fill="#22D3EE"/>
  <rect x="340" y="78" width="120" height="24" rx="12" fill="#fff"/>
</g>
<circle cx="380" cy="350" r="12" fill="#fff" opacity=".8"/><circle cx="430" cy="330" r="8" fill="#fff" opacity=".8"/><circle cx="410" cy="260" r="10" fill="#fff" opacity=".7"/><circle cx="395" cy="200" r="7" fill="#fff" opacity=".6"/><circle cx="420" cy="150" r="5" fill="#fff" opacity=".6"/>
<g filter="url(#sh)" transform="rotate(-25 175 210)">
  <path d="M175 110 C240 160 240 260 175 310 C110 260 110 160 175 110z" fill="#4ADE80"/>
  <path d="M175 125 V300 M175 180 l-30 -22 M175 230 l34 -24 M175 260 l-28 -20" stroke="#15803D" stroke-width="5" fill="none" stroke-linecap="round"/>
</g>
<g filter="url(#sh)" transform="rotate(20 630 250)">
  <path d="M570 180 v80 a60 60 0 0 0 120 0 v-80 h-40 v80 a20 20 0 0 1 -40 0 v-80z" fill="#EF4444"/>
  <rect x="570" y="170" width="40" height="36" fill="#E5E7EB"/><rect x="650" y="170" width="40" height="36" fill="#E5E7EB"/>
</g>`),

    /* 今日複習：日曆頁 + 五科顏色的打勾清單 */
    concept_review: () => {
        const rows = [['#F43F5E', true], ['#6366F1', true], ['#14B8A6', true], ['#22C55E', false], ['#F97316', false]];
        const list = rows
            .map(([c, done], i) => {
                const y = 150 + i * 56;
                return `<circle cx="452" cy="${y}" r="16" fill="${c}"/>
<rect x="482" y="${y - 9}" width="${done ? 150 : 190}" height="18" rx="9" fill="#E2E8F0"/>
${done ? `<path d="M650 ${y} l12 12 l24 -26" stroke="#16A34A" stroke-width="8" fill="none" stroke-linecap="round" stroke-linejoin="round"/>` : ''}`;
            })
            .join('\n');
        return frame('#FDE68A', '#F59E0B', `
<g filter="url(#sh)" transform="rotate(-5 230 260)">
  <rect x="110" y="120" width="240" height="250" rx="26" fill="#fff"/>
  <path d="M110 146 a26 26 0 0 1 26 -26 h188 a26 26 0 0 1 26 26 v44 h-240z" fill="#EF4444"/>
  <circle cx="170" cy="120" r="10" fill="#7F1D1D"/><circle cx="290" cy="120" r="10" fill="#7F1D1D"/>
  ${text(230, 158, 'TODAY', { size: 30 })}
  ${text(230, 280, '5', { size: 150, fill: '#1f2937' })}
</g>
<g filter="url(#sh)"><rect x="420" y="110" width="290" height="300" rx="26" fill="#fff"/></g>
${list}`);
    },

    /* 社會概念站：地球儀 + 地圖釘 */
    concept_social: () =>
        frame('#FED7AA', '#EA580C', `
<g filter="url(#sh)">
  <path d="M310 420 h180 l-20 -26 h-140z" fill="#92400E"/>
  <rect x="392" y="360" width="16" height="40" fill="#92400E"/>
  <path d="M260 250 a140 140 0 0 0 280 0" fill="none" stroke="#B45309" stroke-width="12" stroke-linecap="round"/>
  <circle cx="400" cy="230" r="125" fill="#38BDF8"/>
</g>
<clipPath id="globe"><circle cx="400" cy="230" r="125"/></clipPath>
<g clip-path="url(#globe)">
  <path d="M300 150 q40 -30 80 -6 q30 20 10 50 q-24 36 -62 26 q-40 -12 -28 -70z" fill="#4ADE80"/>
  <path d="M420 230 q50 -20 90 10 q20 40 -12 70 q-40 30 -70 -6 q-24 -30 -8 -74z" fill="#4ADE80"/>
  <path d="M330 290 q24 -10 36 14 q6 30 -20 40 q-30 -10 -16 -54z" fill="#4ADE80"/>
  <ellipse cx="400" cy="230" rx="125" ry="46" fill="none" stroke="#fff" stroke-width="3" opacity=".5"/>
  <ellipse cx="400" cy="230" rx="52" ry="125" fill="none" stroke="#fff" stroke-width="3" opacity=".5"/>
</g>
<circle cx="360" cy="170" r="30" fill="#fff" opacity=".25"/>
<g filter="url(#sh)" transform="translate(560 120)">
  <path d="M0 110 C-18 76 -46 44 -46 0 A46 46 0 0 1 46 0 C46 44 18 76 0 110Z" fill="#EF4444"/>
  <circle cx="0" cy="0" r="18" fill="#fff"/>
</g>`),
};

/* ---------- 首頁入口圖示（方形 240×240，給群島、怪獸塔、銀行、商店街、遊戲那一排） ---------- */
const ENTRY_OUT = path.resolve('public/images/entries');
const square = (c1, c2, body) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 240" width="240" height="240">
<defs>
  <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${c1}"/><stop offset="1" stop-color="${c2}"/></linearGradient>
  <pattern id="dots" width="20" height="20" patternUnits="userSpaceOnUse"><circle cx="2" cy="2" r="1.6" fill="#fff" opacity=".22"/></pattern>
  <filter id="sh" x="-20%" y="-20%" width="140%" height="150%"><feDropShadow dx="0" dy="5" stdDeviation="5" flood-color="#0f172a" flood-opacity=".22"/></filter>
</defs>
<rect width="240" height="240" fill="url(#bg)"/>
<rect width="240" height="240" fill="url(#dots)"/>
<circle cx="30" cy="30" r="60" fill="#fff" opacity=".16"/>
<circle cx="220" cy="225" r="70" fill="#fff" opacity=".12"/>
${sparkle(200, 40, 9, 0.85)}${sparkle(34, 196, 7, 0.7)}
${body}
</svg>
`;

const ENTRIES = {
    /* 群島：海上小島和椰子樹 */
    island: () =>
        square('#BAE6FD', '#0284C7', `
<circle cx="56" cy="58" r="22" fill="#FDE047"/>
<path d="M0 168 q30 -10 60 0 t60 0 t60 0 t60 0 v72 h-240z" fill="#38BDF8"/>
<g filter="url(#sh)"><path d="M48 172 q72 -58 144 0z" fill="#FCD34D"/></g>
<path d="M118 160 q-6 -50 8 -88" stroke="#92400E" stroke-width="10" fill="none" stroke-linecap="round"/>
<g fill="#22C55E">
  <path d="M126 72 q-40 -16 -64 12 q30 -6 64 -12z"/><path d="M126 72 q40 -18 66 8 q-32 -4 -66 -8z"/>
  <path d="M126 72 q-26 -36 -2 -54 q-2 28 2 54z"/><path d="M126 72 q20 -34 50 -32 q-26 12 -50 32z"/>
</g>
<circle cx="118" cy="80" r="7" fill="#92400E"/><circle cx="132" cy="82" r="7" fill="#78350F"/>
<path d="M0 196 q30 -8 60 0 t60 0 t60 0 t60 0 v44 h-240z" fill="#0EA5E9"/>`),

    /* 怪獸塔：石塔、旗子和窗口裡的眼睛 */
    tower: () =>
        square('#DDD6FE', '#6D28D9', `
<g filter="url(#sh)">
  <path d="M78 214 l12 -130 h60 l12 130z" fill="#CBD5E1"/>
  <path d="M120 84 h30 l12 130 h-42z" fill="#94A3B8"/>
  <rect x="72" y="66" width="96" height="26" rx="6" fill="#E2E8F0"/>
  <rect x="72" y="52" width="18" height="18" fill="#E2E8F0"/><rect x="111" y="52" width="18" height="18" fill="#E2E8F0"/><rect x="150" y="52" width="18" height="18" fill="#E2E8F0"/>
  <path d="M104 214 v-30 a16 16 0 0 1 32 0 v30z" fill="#7C2D12"/>
  <rect x="106" y="112" width="28" height="34" rx="14" fill="#1E1B4B"/>
</g>
<circle cx="114" cy="128" r="4.5" fill="#FDE047"/><circle cx="127" cy="128" r="4.5" fill="#FDE047"/>
<rect x="118" y="14" width="5" height="40" fill="#475569"/>
<path d="M123 16 l34 10 l-34 10z" fill="#F43F5E"/>`),

    /* 銀行：小豬撲滿和金幣 */
    bank: () => {
        const coin = (x, y, r = 16) => `<g filter="url(#sh)"><circle cx="${x}" cy="${y}" r="${r}" fill="#F59E0B"/><circle cx="${x}" cy="${y}" r="${r - 4}" fill="#FCD34D"/>${text(x, y + 1, '$', { size: r, fill: '#B45309' })}</g>`;
        return square('#FEF3C7', '#F59E0B', `
<g filter="url(#sh)">
  <ellipse cx="116" cy="140" rx="70" ry="56" fill="#F9A8D4"/>
  <path d="M140 92 l10 -30 l20 26z" fill="#F472B6"/>
  <ellipse cx="184" cy="140" rx="18" ry="20" fill="#F472B6"/>
  <rect x="78" y="182" width="18" height="24" rx="6" fill="#F472B6"/><rect x="136" y="182" width="18" height="24" rx="6" fill="#F472B6"/>
</g>
<circle cx="180" cy="134" r="4" fill="#9D174D"/><circle cx="190" cy="146" r="4" fill="#9D174D"/>
<circle cx="150" cy="118" r="6" fill="#1f2937"/>
<rect x="96" y="88" width="40" height="8" rx="4" fill="#9D174D"/>
${coin(116, 54, 20)}${coin(44, 190)}${coin(206, 76, 14)}`);
    },

    /* 商店街：條紋遮雨棚的小店 */
    shop: () => {
        let awning = '';
        for (let i = 0; i < 6; i++) awning += `<path d="M${36 + i * 28} 92 h28 v20 a14 14 0 0 1 -28 0z" fill="${i % 2 ? '#fff' : '#EF4444'}"/>`;
        return square('#BBF7D0', '#16A34A', `
<g filter="url(#sh)">
  <rect x="44" y="96" width="152" height="112" rx="8" fill="#FFF7ED"/>
  <rect x="30" y="70" width="180" height="26" rx="8" fill="#B91C1C"/>
  ${awning}
  <rect x="58" y="130" width="60" height="50" rx="6" fill="#7DD3FC"/>
  <rect x="134" y="130" width="46" height="78" rx="6" fill="#92400E"/>
  <circle cx="170" cy="170" r="4" fill="#FCD34D"/>
</g>
<path d="M66 172 l12 -14 l10 10 l14 -20 l10 24" fill="#FBBF24"/>
<g filter="url(#sh)"><rect x="92" y="34" width="56" height="30" rx="8" fill="#FBBF24"/>${text(120, 50, 'SHOP', { size: 15, fill: '#7C2D12' })}</g>`);
    },

    /* 遊戲：遊戲手把 */
    games: () =>
        square('#FBCFE8', '#DB2777', `
<g filter="url(#sh)">
  <path d="M70 84 h100 a46 46 0 0 1 44 58 l-12 44 a22 22 0 0 1 -38 8 l-22 -26 h-44 l-22 26 a22 22 0 0 1 -38 -8 l-12 -44 a46 46 0 0 1 44 -58z" fill="#6366F1"/>
</g>
<rect x="64" y="118" width="38" height="12" rx="4" fill="#fff"/><rect x="77" y="105" width="12" height="38" rx="4" fill="#fff"/>
<circle cx="164" cy="112" r="9" fill="#FDE047"/><circle cx="184" cy="132" r="9" fill="#34D399"/><circle cx="144" cy="132" r="9" fill="#F472B6"/><circle cx="164" cy="152" r="9" fill="#38BDF8"/>
<rect x="108" y="98" width="24" height="8" rx="4" fill="#A5B4FC"/>
${sparkle(60, 58, 10)}${sparkle(196, 196, 8)}`),
};

/* ---------- 輸出 ---------- */
const only = process.argv.slice(2);
fs.mkdirSync(OUT, { recursive: true });
fs.mkdirSync(ENTRY_OUT, { recursive: true });
for (const [id, make] of Object.entries(COVERS)) {
    if (only.length && !only.includes(id)) continue;
    fs.writeFileSync(path.join(OUT, `${id}.svg`), make());
    console.log('✓', id);
}
for (const [id, make] of Object.entries(ENTRIES)) {
    if (only.length && !only.includes(id)) continue;
    fs.writeFileSync(path.join(ENTRY_OUT, `${id}.svg`), make());
    console.log('✓ entry', id);
}
