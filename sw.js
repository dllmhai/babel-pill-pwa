/**
 * Project BabelPill Service Worker (v0.5.0-pwa-export)
 * - 安装阶段预缓存本地完整应用外壳（App Shell）
 * - 运行阶段采用 Stale-While-Revalidate + 离线回退策略，同时自动缓存 Bootstrap / Fuse CDN 资源，确保二次访问可 100% 离线运行
 */

const CACHE_NAME = 'babelpill-cache-v0.5.1';

const APP_SHELL_ASSETS = [
  './',
  './index.html',
  './manifest.json',
  './assets/icons/icon.svg',
  './styles/main.css',
  './styles/ambient.css',
  './styles/capsules.css',
  './src/app.js',
  './src/config/constants.js',
  './src/core/auditLogger.js',
  './src/core/entitlement.js',
  './src/core/search.js',
  './src/core/clipboard.js',
  './src/core/db.js',
  './src/core/audio.js',
  './src/core/exporter.js',
  './src/ui/ambientBg.js',
  './src/ui/viewport.js',
  './src/ui/toast.js',
  './src/ui/capsuleCloud.js',
  './src/ui/phraseModal.js',
  './src/ui/audioControls.js',
  './src/ui/exportModal.js'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) => cache.addAll(APP_SHELL_ASSETS))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => key !== CACHE_NAME)
            .map((oldKey) => caches.delete(oldKey))
        )
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  if (url.protocol !== 'http:' && url.protocol !== 'https:') return;

  // 页面导航请求：网络优先，断网自动回退本地缓存 index.html
  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request)
        .then((res) => {
          const clone = res.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put('./index.html', clone));
          return res;
        })
        .catch(() => caches.match('./index.html'))
    );
    return;
  }

  // 静态资源与 CDN 依赖：缓存优先并后台静默刷新（Stale-While-Revalidate）
  event.respondWith(
    caches.match(request).then((cached) => {
      const networkFetch = fetch(request)
        .then((response) => {
          if (response && (response.status === 200 || response.type === 'opaque')) {
            const copy = response.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(request, copy));
          }
          return response;
        })
        .catch(() => cached);

      return cached || networkFetch;
    })
  );
});