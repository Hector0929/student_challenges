/**
 * 截取每個獎勵遊戲的畫面當遊戲目錄封面。
 * 用法：先開 dev server（npm run dev），再執行
 *   node scripts/capture-game-covers.mjs [baseUrl] [gameId...]
 * 產出：public/games/covers/<id>.jpg（800×500，16:10）
 *       學習項目：public/games/covers/learning/<id>.jpg（只截畫面有特色的；其他用 generate-learning-covers.mjs 畫的 SVG）
 *
 * 每個遊戲可在 STEPS 裡指定「怎麼進到遊戲畫面」，沒指定就截開始畫面。
 */
import { chromium } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';

const BASE = process.argv[2]?.startsWith('http') ? process.argv[2] : 'http://localhost:5173';
const only = process.argv.slice(2).filter((a) => !a.startsWith('http'));
const OUT = path.resolve('public/games/covers');
const LEARNING_OUT = path.join(OUT, 'learning');

const GAMES = {
    parkour: '/games/parkour_game_v3.html',
    shooting: '/games/shooting_game.html',
    tetris: '/games/Tetris.html',
    snake: '/games/snake_game.html',
    ns_shaft: '/games/ns_shaft.html',
    neon_breaker: '/games/neon_breaker.html',
    memory_matrix: '/games/memory_matrix.html',
    neon_slicer: '/games/neon_slicer.html',
    '2048_cyber': '/games/2048_cyber.html',
    bubble_shooter: '/games/bubble_shooter.html',
    monster_bomber: '/games/monster_bomber.html',
    monster_survivor: '/games/monster_survivor.html',
    ember_corridor: '/games/ember_corridor.html',
};

/** 學習項目（id 對應 learningItems）。React 模組透過 dev 專用的 /__cover 預覽頁單獨渲染 */
const LEARNING = {
    word_quest: '/games/word_quest.html',
    idiom: '/games/idiom_game.html',
    othello: '/__cover?id=othello',
};

const START_TEXT = /開始|出擊|出發|START|LAUNCH/i;

/** 通用：按下看得到的「開始」按鈕，再隨便操作幾秒，讓畫面有動作 */
async function startAndPlay(page, { selector, keys = ['ArrowLeft', 'ArrowRight', 'Space'], ms = 3000 } = {}) {
    const btn = selector ? page.locator(selector).first() : page.locator('button:visible, .btn:visible').filter({ hasText: START_TEXT }).first();
    if (await btn.count()) await btn.click({ timeout: 3000 }).catch(() => {});
    await page.mouse.move(400, 300);
    const end = Date.now() + ms;
    let i = 0;
    while (Date.now() < end) {
        await page.keyboard.press(keys[i++ % keys.length]).catch(() => {});
        await page.waitForTimeout(250);
    }
}

/**
 * 直式版面的遊戲：用比較高的視窗打開，再裁出 16:10 的區塊（回傳 clip），避免兩側大片黑邊。
 * 怪獸單字闖關：從標題裁到三張夥伴卡。
 */
const PORTRAIT = {
    word_quest: {
        viewport: { width: 520, height: 900 },
        clip: async (p) => {
            const box = await p.locator('.dialog').first().boundingBox();
            return { x: 0, y: Math.max(0, (box?.y ?? 0) - 15), width: 520, height: 325 };
        },
    },
};

/** 進到遊戲畫面的步驟：page => Promise<void>；沒列的遊戲用 startAndPlay */
const STEPS = {
    shooting: async () => {}, // 一打開就是遊戲畫面
    '2048_cyber': (p) => startAndPlay(p, { keys: ['ArrowLeft', 'ArrowUp', 'ArrowRight', 'ArrowDown'], ms: 2500 }),
    // 左右分散再硬降，疊出幾層方塊
    tetris: (p) =>
        startAndPlay(p, {
            selector: '#main-control-btn-desktop',
            keys: ['ArrowLeft', 'ArrowLeft', 'ArrowLeft', ' ', 'ArrowUp', ' ', 'ArrowRight', 'ArrowRight', ' ', 'ArrowRight', 'ArrowRight', 'ArrowRight', ' ', 'ArrowLeft', ' '],
            ms: 9000,
        }),
    // 一開始會先翻開全部卡片給你記
    memory_matrix: (p) => startAndPlay(p, { keys: ['Shift'], ms: 400 }),
    // 球剛發出去就拍，免得掉球結束
    neon_breaker: (p) => startAndPlay(p, { keys: ['ArrowLeft', 'ArrowRight'], ms: 900 }),
    // 切不到會結束，所以來回揮滑鼠
    neon_slicer: async (p) => {
        await startAndPlay(p, { keys: ['Shift'], ms: 300 });
        const end = Date.now() + 3500;
        let y = 120;
        while (Date.now() < end) {
            await p.mouse.move(60, y);
            await p.mouse.down();
            await p.mouse.move(740, 500 - y, { steps: 12 });
            await p.mouse.up();
            y = y > 380 ? 120 : y + 60;
        }
    },
    parkour: (p) => startAndPlay(p, { selector: '#start-btn', keys: ['Space', 'ArrowRight'], ms: 2500 }),
    ns_shaft: (p) => startAndPlay(p, { selector: '#btn-start', keys: ['ArrowLeft', 'ArrowLeft', 'ArrowRight', 'ArrowRight'], ms: 3000 }),
    monster_bomber: (p) => startAndPlay(p, { selector: '#startBtn', keys: ['ArrowRight', 'ArrowDown'], ms: 1500 }),
    monster_survivor: (p) => startAndPlay(p, { selector: '#goBtn', keys: ['ArrowLeft', 'ArrowUp', 'ArrowRight', 'ArrowDown'], ms: 5000 }),
    ember_corridor: (p) => startAndPlay(p, { selector: '#launch', keys: ['ArrowLeft', 'ArrowRight'], ms: 4000 }),
    // 學習項目：開始畫面本身就很有特色，只有黑白棋要進到棋盤
    idiom: async () => {},
    othello: async (p) => {
        await p.getByRole('button', { name: /開始/ }).first().click({ timeout: 3000 }).catch(() => {});
        await p.waitForTimeout(800);
    },
};

fs.mkdirSync(LEARNING_OUT, { recursive: true });
// 沒裝 Playwright 自帶的 Chromium 時，改用電腦上的 Chrome
const browser = await chromium.launch().catch(() => chromium.launch({ channel: 'chrome' }));
const ctx = await browser.newContext({ viewport: { width: 800, height: 500 }, deviceScaleFactor: 1 });
const targets = [
    ...Object.entries(GAMES).map(([id, url]) => [id, url, OUT]),
    ...Object.entries(LEARNING).map(([id, url]) => [id, url, LEARNING_OUT]),
];
for (const [id, url, dir] of targets) {
    if (only.length && !only.includes(id)) continue;
    const portrait = PORTRAIT[id];
    const page = portrait
        ? await browser.newPage({ viewport: portrait.viewport, deviceScaleFactor: 800 / portrait.viewport.width })
        : await ctx.newPage();
    try {
        await page.goto(BASE + url, { waitUntil: 'load' });
        await page.waitForTimeout(1500);
        if (!portrait) await (STEPS[id] ?? startAndPlay)(page);
        const clip = portrait ? await portrait.clip(page) : undefined;
        await page.screenshot({ path: path.join(dir, `${id}.jpg`), type: 'jpeg', quality: 78, clip });
        console.log('✓', id);
    } catch (e) {
        console.log('✗', id, e.message);
    } finally {
        await page.close();
    }
}
await browser.close();
