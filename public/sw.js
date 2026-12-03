/**
 * 離線快取（只在正式版註冊，見 src/main.tsx）
 *
 * - 網頁本體（index.html）：先上網抓最新的，沒網路才用快取 → 新版一上線就拿得到
 * - /assets/ 底下的程式檔：檔名含雜湊、內容永遠不變 → 有快取就用快取
 * - 圖片、遊戲等其他靜態檔：先給快取、背景再更新
 * - Supabase、version.json、sw.js：永遠走網路，不快取
 *
 * 快取名稱跟著版本號（註冊時的 ?v=），換版時把舊的快取整個刪掉，不會越存越大。
 */
const VERSION = new URL(self.location.href).searchParams.get('v') || 'dev';
const PAGES = `pages-${VERSION}`;
const ASSETS = `assets-${VERSION}`;
const STATIC = `static-${VERSION}`;
const KEEP = [PAGES, ASSETS, STATIC];

self.addEventListener('install', (event) => {
    event.waitUntil(
        caches.open(PAGES)
            .then((cache) => cache.addAll(['/', '/manifest.json']))
            .catch(() => undefined)
            .then(() => self.skipWaiting()),
    );
});

self.addEventListener('activate', (event) => {
    event.waitUntil(
        caches.keys()
            .then((names) => Promise.all(names.filter((n) => !KEEP.includes(n)).map((n) => caches.delete(n))))
            .then(() => self.clients.claim()),
    );
});

const putInCache = (cacheName, request, response) => {
    if (response && response.status === 200 && response.type === 'basic') {
        const copy = response.clone();
        caches.open(cacheName).then((cache) => cache.put(request, copy));
    }
    return response;
};

self.addEventListener('fetch', (event) => {
    const { request } = event;
    if (request.method !== 'GET') return;
    const url = new URL(request.url);
    if (url.origin !== self.location.origin) return; // Supabase 等外部服務直接走網路
    if (url.pathname === '/version.json' || url.pathname === '/sw.js') return;
    if (request.headers.has('range')) return; // 影音分段下載不快取

    // 網頁本體（App 的路徑，沒有副檔名）：先網路、後快取。
    // 小遊戲（iframe）和法律頁也算導覽，但它們是獨立的 .html，走下面的一般靜態檔
    if (request.mode === 'navigate' && !url.pathname.includes('.')) {
        event.respondWith(
            fetch(request)
                .then((res) => putInCache(PAGES, '/', res))
                .catch(() => caches.match('/').then((cached) => cached || Response.error())),
        );
        return;
    }

    // 打包後的程式檔：有快取就用
    if (url.pathname.startsWith('/assets/')) {
        event.respondWith(
            caches.match(request).then((cached) => cached || fetch(request).then((res) => putInCache(ASSETS, request, res))),
        );
        return;
    }

    // 其他靜態檔：先給快取、背景更新
    event.respondWith(
        caches.match(request).then((cached) => {
            const network = fetch(request)
                .then((res) => putInCache(STATIC, request, res))
                .catch(() => cached || Response.error());
            return cached || network;
        }),
    );
});
