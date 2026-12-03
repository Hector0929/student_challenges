/**
 * 小遊戲（public/games/*.html）用的 Tailwind 設定：和 Tailwind CDN 的預設一樣，
 * 只掃描原本載入 CDN 的遊戲，產出 public/vendor/tailwind/games.css。
 * 新增用 Tailwind 的小遊戲時，把檔案加到 content 再跑 npm run vendor。
 */
module.exports = {
    content: [
        'public/games/2048_cyber.html',
        'public/games/akila_plus_test.html',
        'public/games/division_test.html',
        'public/games/idiom_game.html',
        'public/games/multiplication_test.html',
        'public/games/parkour_game_v2.html',
        'public/games/pronunciation_game.html',
        'public/games/sentence_game.html',
        'public/games/snake_game.html',
        'public/games/spelling_game.html',
        'public/games/subtraction_test.html',
    ],
    theme: { extend: {} },
    plugins: [],
};
