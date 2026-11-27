/* عامل خدمة إشعارات الخلفية لمنصة نبراس المعرفة (جاهز للرفع مباشرة) */
importScripts("https://www.gstatic.com/firebasejs/10.13.1/firebase-app-compat.js");
importScripts("https://www.gstatic.com/firebasejs/10.13.1/firebase-messaging-compat.js");

firebase.initializeApp({
  apiKey: "AIzaSyBvexPuxWYXDfqOpgOBt1Oue1y994NcPyI",
  authDomain: "alkouda-portal.firebaseapp.com",
  projectId: "alkouda-portal",
  storageBucket: "alkouda-portal.firebasestorage.app",
  messagingSenderId: "620324501176",
  appId: "1:620324501176:web:49b58ff7035b578ff0a64d",
  measurementId: "G-23NHZDDDQ2"
});

const messaging = firebase.messaging();

self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (event) => event.waitUntil(self.clients.claim()));

messaging.onBackgroundMessage((payload) => {
  // إذا احتوى الإشعار على حقل notification فالمتصفح يعرضه تلقائياً، نعرضه يدوياً فقط للرسائل البيانية الصرفة
  if (payload.notification) return;

  const title = payload.data?.title || "🔔 إشعار جديد - نبراس المعرفة";
  const body = payload.data?.body || "لديك رسالة جديدة في المنصة";
  const studentId = payload.data?.studentId || "";
  const url = payload.data?.url || "/";

  self.registration.showNotification(title, {
    body,
    icon: "./icon-192.png",
    badge: "./icon-192.png",
    tag: studentId ? `nibras-chat-${studentId}` : "nibras-general",
    renotify: true,
    requireInteraction: true,
    data: { url, studentId }
  });
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const studentId = event.notification.data?.studentId || "";
  const targetUrl = event.notification.data?.url || "/";

  event.waitUntil(
    clients.matchAll({ type: "window", includeUncontrolled: true }).then((windowClients) => {
      for (const client of windowClients) {
        if ("focus" in client) {
          client.postMessage({ type: "OPEN_CHAT_FROM_PUSH", studentId });
          return client.focus();
        }
      }
      if (clients.openWindow) {
        return clients.openWindow(targetUrl);
      }
    })
  );
});
