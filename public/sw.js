// Service worker: avisos (push) da equipe — novo agendamento, cancelamento e remarcação.
self.addEventListener('install', () => self.skipWaiting())
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()))

self.addEventListener('push', (event) => {
  let d = {}
  try { d = event.data ? event.data.json() : {} } catch { d = { titulo: 'Agenda', corpo: event.data ? event.data.text() : '' } }
  const url = d.url || '/'
  const negocio = url.split('/')[1]
  event.waitUntil(
    self.registration.showNotification(d.titulo || 'Agenda', {
      body: d.corpo || '',
      tag: d.tag,
      data: { url },
      icon: negocio ? `/${negocio}/app-icon?s=192` : undefined,
    })
  )
})

self.addEventListener('notificationclick', (event) => {
  event.notification.close()
  const destino = new URL(event.notification.data?.url || '/', self.location.origin).href
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((janelas) => {
      for (const j of janelas) {
        if (new URL(j.url).pathname.includes('/admin') && 'navigate' in j) {
          return j.focus().then(() => j.navigate(destino))
        }
      }
      return self.clients.openWindow(destino)
    })
  )
})
