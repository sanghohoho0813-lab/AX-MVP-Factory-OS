/*
 * D-906 먼저 알려 주기 — 알림을 띄우고, 누르면 열린 OS 창으로 데려가는 일만 한다.
 * 받아 둔 파일을 꺼내 쓰는 일(fetch 가로채기 · 저장)은 하지 않는다 — 화면은 늘 새로 받는다.
 * 설정 › 내 설정 '먼저 알려 주기' 를 켠 기기에만 올라간다.
 */
self.addEventListener('install', () => {
  self.skipWaiting()
})

self.addEventListener('activate', (event) => {
  event.waitUntil(self.clients.claim())
})

self.addEventListener('notificationclick', (event) => {
  event.notification.close()
  const raw = (event.notification.data && event.notification.data.url) || '/'
  const url = typeof raw === 'string' && raw.startsWith('/') && !raw.startsWith('//') ? raw : '/'
  event.waitUntil(
    (async () => {
      const list = await self.clients.matchAll({ type: 'window', includeUncontrolled: true })
      const mine = list.find((c) => {
        try {
          return new URL(c.url).origin === self.location.origin
        } catch {
          return false
        }
      })
      if (mine) {
        try {
          await mine.focus()
        } catch {
          /* 넘어간다 */
        }
        mine.postMessage({ type: 'axmvp-notify-open', url })
        return
      }
      await self.clients.openWindow(url)
    })(),
  )
})
