// Shows break calls and alerts from Firebase Cloud Messaging while the app is closed or the phone is locked.
importScripts("https://www.gstatic.com/firebasejs/12.6.0/firebase-app-compat.js");
importScripts("https://www.gstatic.com/firebasejs/12.6.0/firebase-messaging-compat.js");

const config = JSON.parse(new URL(self.location.href).searchParams.get("config") || "{}");
firebase.initializeApp(config);
const messaging = firebase.messaging();

// Messages with a notification part show by themselves; this covers data-only ones.
messaging.onBackgroundMessage((payload) => {
  if (payload.notification) return;
  const d = payload.data || {};
  self.registration.showNotification(d.title || "Chai, Sutta & Chit Chat", {
    body: d.body || "",
    icon: "/icon-192.png",
    tag: d.breakId || d.planId,
    requireInteraction: d.ring === "1",
    vibrate: d.ring === "1" ? [400, 200, 400, 200, 400] : [150],
  });
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  event.waitUntil(
    self.clients.matchAll({ type: "window" }).then((windows) => {
      const open = windows.find((w) => "focus" in w);
      return open ? open.focus() : self.clients.openWindow("/");
    }),
  );
});
