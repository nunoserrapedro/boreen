/* eslint-disable no-undef */
// Firebase Cloud Messaging background service worker for Voltinha (voltinha.pt)
importScripts('https://www.gstatic.com/firebasejs/11.10.0/firebase-app-compat.js');
importScripts('https://www.gstatic.com/firebasejs/11.10.0/firebase-messaging-compat.js');

firebase.initializeApp({
  apiKey: 'AIzaSyAudmSJickMqNnPNAYXRkOvdVDMdPKS7yY',
  authDomain: 'terriola-pt-game.firebaseapp.com',
  projectId: 'terriola-pt-game',
  storageBucket: 'terriola-pt-game.firebasestorage.app',
  messagingSenderId: '615665232716',
  appId: '1:615665232716:web:96dfb20ffb23d48ea5bde9',
});

const messaging = firebase.messaging();

messaging.onBackgroundMessage((payload) => {
  const title = payload?.notification?.title || '🧭 Voltinha · Nova jornada disponível!';
  const body =
    payload?.notification?.body ||
    '7 perguntas sobre Portugal, 25 segundos cada. Mantém a tua série viva hoje!';
  const targetUrl = payload?.data?.url || 'https://voltinha.pt/';

  self.registration.showNotification(title, {
    body,
    icon: '/favicon.svg',
    badge: '/favicon.svg',
    data: { url: targetUrl },
  });
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const url = event.notification?.data?.url || 'https://voltinha.pt/';
  event.waitUntil(
    clients.matchAll({ type: 'window', includeUncontrolled: true }).then((windowClients) => {
      for (const client of windowClients) {
        if (client.url.startsWith('https://voltinha.pt') && 'focus' in client) {
          return client.focus();
        }
      }
      if (clients.openWindow) {
        return clients.openWindow(url);
      }
      return undefined;
    })
  );
});
