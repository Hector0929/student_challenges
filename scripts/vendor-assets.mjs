/**
 * 把小遊戲和網頁用到的字型、程式庫從 node_modules 複製到 public/vendor/，
 * 不再從 Google Fonts、cdnjs、Tailwind CDN 載入（離線也能用、少傳一次 IP 給第三方）。
 *
 * 用法：npm run vendor   （升級字型或程式庫版本後重跑一次，產出的檔案要 commit）
 */
import { copyFileSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const NM = join(ROOT, 'node_modules');
const OUT = join(ROOT, 'public/vendor');

/** 字型與用到的粗細（中文字用系統字型：蘋果的蘋方、Windows 的微軟正黑體、Android 的思源黑體） */
const FONTS = {
    fredoka: [400, 500, 600, 700],
    nunito: [400, 600, 700],
    orbitron: [400, 700],
    'press-start-2p': [400],
    'jetbrains-mono': [400, 700],
    dotgothic16: [400],
};

rmSync(join(OUT, 'fonts'), { recursive: true, force: true });
mkdirSync(join(OUT, 'fonts/files'), { recursive: true });

let css = '/* 由 scripts/vendor-assets.mjs 產生，請不要手動修改。字型授權：SIL Open Font License 1.1 */\n';
let copied = 0;
for (const [name, weights] of Object.entries(FONTS)) {
    for (const weight of weights) {
        const source = readFileSync(join(NM, '@fontsource', name, `${weight}.css`), 'utf8');
        // 只留 woff2（所有支援的瀏覽器都能用），檔案複製到 fonts/files/
        const rewritten = source.replace(/src: url\(\.\/files\/([^)]+\.woff2)\) format\('woff2'\)(, url\([^)]+\) format\('woff'\))?/g, (_m, file) => {
            copyFileSync(join(NM, '@fontsource', name, 'files', file), join(OUT, 'fonts/files', file));
            copied += 1;
            return `src: url(./files/${file}) format('woff2')`;
        });
        css += rewritten + '\n';
    }
}
writeFileSync(join(OUT, 'fonts/fonts.css'), css);

// Sortable.js（句子重組遊戲的拖拉）
mkdirSync(join(OUT, 'sortable'), { recursive: true });
copyFileSync(join(NM, 'sortablejs/Sortable.min.js'), join(OUT, 'sortable/Sortable.min.js'));

// 小遊戲用的 Tailwind：事先編譯好，只包含這些遊戲實際用到的 class（取代執行時才編譯的 Tailwind CDN）
mkdirSync(join(OUT, 'tailwind'), { recursive: true });
execFileSync(
    join(NM, '.bin/tailwindcss'),
    ['-c', join(ROOT, 'scripts/tailwind.games.config.cjs'), '-i', join(ROOT, 'scripts/tailwind.games.css'), '-o', join(OUT, 'tailwind/games.css'), '--minify'],
    { cwd: ROOT, stdio: 'inherit' },
);

console.log(`字型檔 ${copied} 個、Sortable、Tailwind 已輸出到 public/vendor/`);
