/**
 * 怪獸單字闖關的「巡邏」和「單字收集獎章」：遊戲單獨打開（只用這台裝置的存檔），不需要登入。
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { expect, test, type Page } from '@playwright/test';

const words = JSON.parse(readFileSync(resolve(import.meta.dirname, '../../public/games/word_quest/words.json'), 'utf8')) as {
    topics: { id: string; words: [string, string, string?][] }[];
};
const wordsOf = (...ids: string[]) => ids.flatMap((id) => words.topics.find((t) => t.id === id)!.words.map((w) => w[0]));
const MEADOW = wordsOf('numbers', 'colors', 'animals');
const LAKE = wordsOf('food', 'body', 'clothes');

function saveWith(known: string[], { meadowCleared = true } = {}) {
    return {
        v: 3, savedAt: 1, partner: 'penguin_knight', lv: 20, xp: 0, potions: 3, dust: 0,
        stages: meadowCleared ? Object.fromEntries([1, 2, 3, 4, 5, 6].map((n) => [`meadow-${n}`, 2])) : { 'meadow-1': 2 },
        known: Object.fromEntries(known.map((w) => [w, 1])), met: {}, wrong: {}, mons: {}, dex: {}, eliteDay: {}, world: 0, sound: false,
    };
}

async function openGame(page: Page, save: object) {
    await page.addInitScript((s) => {
        if (!localStorage.getItem('wq-progress-v1')) localStorage.setItem('wq-progress-v1', JSON.stringify(s));
    }, save);
    await page.goto('/games/word_quest.html');
}
const savedGame = (page: Page) => page.evaluate(() => JSON.parse(localStorage.getItem('wq-progress-v1')!));

test('舊存檔已經會拼很多字：一進來補發收集獎章', async ({ page }) => {
    await openGame(page, saveWith([...MEADOW.slice(0, 10), ...LAKE.slice(0, Math.ceil(LAKE.length * 0.8))]));
    const dialog = page.locator('.dialog');
    await expect(dialog).toContainText('單字收集獎章');
    await expect(dialog).toContainText('泡泡湖銅獎章');
    await expect(dialog).toContainText('泡泡湖銀獎章');
    await expect(dialog).not.toContainText('金獎章');
    const s = await savedGame(page);
    expect(s.medals.lake).toBe(2);
    expect(s.dust).toBe(60 + 120);
    expect(s.potions).toBe(5);
});

test('還沒打倒魔王不能巡邏', async ({ page }) => {
    await openGame(page, saveWith([], { meadowCleared: false }));
    await expect(page.locator('[data-collect]')).toContainText('打倒這個世界的魔王後');
    await expect(page.locator('[data-patrol]')).toHaveCount(0);
});

test('巡邏：先出還不會拼的字，拼對就算學會，到 50% 拿銅獎章', async ({ page }) => {
    const already = MEADOW.slice(0, Math.ceil(MEADOW.length / 2) - 1); // 差 1 個字到 50%
    await openGame(page, saveWith(already));
    await expect(page.locator('[data-collect]')).toContainText(`${already.length}/${MEADOW.length}`);

    await page.locator('[data-patrol]').click();
    await page.locator('[data-o="t3"]').click(); // 勇者：整排鍵盤拼字
    const cards = await page.locator('.wcard').evaluateAll((els) => els.map((e) => [e.querySelector('b')!.textContent!, e.querySelectorAll('span')[1].textContent!] as [string, string]));
    expect(cards).toHaveLength(8);
    for (const [en] of cards) expect(already, `${en} 已經會拼，不該先出`).not.toContain(en);

    const zh2en = new Map(cards.map(([en, zh]) => [zh, en]));
    await page.locator('[data-p="go"]').click();
    await expect(page.getByText(/晨露草原 · 🧭 巡邏/).first()).toBeVisible();
    const won = page.getByRole('heading', { name: /打倒了/ });
    for (let turn = 0; turn < 40 && !(await won.isVisible()); turn++) {
        const atk = page.locator('[data-c="atk"]');
        if (await atk.isVisible()) {
            await atk.click();
            const zh = await page.locator('.prompt .zh').innerText();
            await page.keyboard.type(zh2en.get(zh)!.toLowerCase(), { delay: 10 });
        }
        await page.waitForTimeout(300);
    }
    await expect(won).toBeVisible();
    const dialog = page.locator('.dialog');
    await expect(dialog).toContainText(/新學會拼 \d+ 個字/);
    await expect(dialog).toContainText('晨露草原銅獎章');

    const s = await savedGame(page);
    const learned = MEADOW.filter((w) => s.known[w]).length;
    expect(learned).toBeGreaterThan(already.length);
    expect(s.medals.meadow).toBe(1);

    // 繼續巡邏：換一組，剛學會的字不會再排在前面
    await page.getByRole('button', { name: /繼續巡邏/ }).click();
    const next = await page.locator('.wcard b').allInnerTexts();
    expect(next).toHaveLength(8);
    for (const en of next) expect(s.known[en], `${en} 剛學會，不該又出`).toBeFalsy();
});
