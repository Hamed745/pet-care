import { deleteToken, getMessaging, getToken, isSupported, onMessage } from "firebase/messaging";
import { app } from "../firebase.js";
import { adminApi } from "./adminApi.js";
import { explainAdminPushError } from "./adminPushErrors.js";
import { isPetCareMessagingWorker, readAdminPushHealth, validateVapidPublicKey } from "./adminPushHealth.js";

const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID,
  appId: import.meta.env.VITE_FIREBASE_APP_ID,
};

const vapidKey = String(import.meta.env.VITE_FIREBASE_VAPID_KEY || "").trim();

// Public key only. Validate locally before contacting the browser push service.
export function getAdminPushHealth() { return readAdminPushHealth(vapidKey); }

async function waitForActiveWorker(registration) {
  if (registration.active?.state === "activated") return;
  // navigator.serviceWorker.ready may point to an older registration; wait
  // for THIS Firebase worker rather than asking PushManager to subscribe early.
  const worker = registration.installing || registration.waiting || registration.active;
  if (!worker) throw new Error("Firebase notification service worker is missing.");
  await new Promise((resolve, reject) => {
    const timeout = window.setTimeout(() => {
      worker.removeEventListener("statechange", onChange);
      reject(new Error("Firebase notification service worker activation timed out."));
    }, 12000);
    function onChange() {
      if (worker.state === "activated" || worker.state === "redundant") {
        worker.removeEventListener("statechange", onChange);
        window.clearTimeout(timeout);
        worker.state === "activated" ? resolve() : reject(new Error("Firebase service worker became redundant."));
      }
    }
    worker.addEventListener("statechange", onChange);
    onChange();
  });
}

const serviceWorkerUrl = () => {
  const url = new URL("/firebase-messaging-sw.js", window.location.origin);
  Object.entries(firebaseConfig).forEach(([key, value]) => {
    if (value) url.searchParams.set(key, value);
  });
  return url.toString();
};

export async function isAdminPushSupported() {
  return Boolean(
    typeof window !== "undefined" &&
    "Notification" in window &&
    "serviceWorker" in navigator &&
    validateVapidPublicKey(vapidKey).valid &&
    await isSupported().catch(() => false)
  );
}

export async function registerAdminPush({ repair = false } = {}) {
  const validation = validateVapidPublicKey(vapidKey);
  if (!validation.valid) throw new Error(validation.reason);
  if (!(await isAdminPushSupported())) {
    throw new Error("Web Push is unavailable here. Use HTTPS, check browser support and enable notifications.");
  }
  if (Notification.permission === "denied") {
    throw new Error("Notifications are blocked by this browser. Enable them in site settings, then try again.");
  }

  const permission = Notification.permission === "granted"
    ? "granted"
    : await Notification.requestPermission();
  if (permission !== "granted") throw new Error("Notification permission was not granted.");

  let registration;
  try {
    // Explicit user action: repair an old FCM subscription without touching other
    // service workers on the origin. Do not perform destructive recovery at startup.
    if (repair) {
      const previous = await navigator.serviceWorker.getRegistration("/");
      const activeWorker = previous?.active || previous?.waiting || previous?.installing;
      if (previous && isPetCareMessagingWorker(activeWorker?.scriptURL, window.location.origin)) {
        const subscription = await previous.pushManager.getSubscription();
        if (subscription) {
          await deleteToken(getMessaging(app)).catch(() => false);
          await subscription.unsubscribe();
        }
      }
    }
    registration = await navigator.serviceWorker.register(serviceWorkerUrl(), {
      scope: "/",
      updateViaCache: "none",
    });
    await waitForActiveWorker(registration);
  } catch (error) {
    throw explainAdminPushError(error, "Service worker activation");
  }

  let token;
  try {
    const messaging = getMessaging(app);
    token = await getToken(messaging, {
      vapidKey,
      serviceWorkerRegistration: registration,
    });
    if (!token) throw new Error("Firebase did not return a browser push token.");
  } catch (error) {
    throw explainAdminPushError(error, "Browser/Firebase token subscription");
  }

  try {
    await adminApi.registerPushToken(token);
  } catch (error) {
    throw explainAdminPushError(error, "PetCare admin token registration");
  }
  return { token, registration };
}

export async function repairAdminPush() {
  return registerAdminPush({ repair: true });
}

export async function unregisterAdminPush() {
  if (!(await isAdminPushSupported())) return;
  const registration = await navigator.serviceWorker.getRegistration("/");
  if (!registration) return;

  const messaging = getMessaging(app);
  const token = await getToken(messaging, {
    vapidKey,
    serviceWorkerRegistration: registration,
  }).catch(() => "");
  if (token) {
    await adminApi.unregisterPushToken(token);
    await deleteToken(messaging).catch(() => false);
  }
}

export async function sendAdminPushTest() {
  return adminApi.testPushNotification();
}

export async function listenForAdminPush(onNotification) {
  if (!(await isAdminPushSupported())) return () => {};
  const messaging = getMessaging(app);
  return onMessage(messaging, (payload) => {
    const data = payload?.data || {};
    const title = data.title || "PetCare";
    const options = {
      body: data.body || "You have a new notification.",
      icon: "/favicon.ico",
      tag: data.tag || "petcare-admin-notification",
      data: { url: data.url || "/admin" },
    };
    navigator.serviceWorker.ready
      .then((registration) => registration.showNotification(title, options))
      .catch(() => {
        if (Notification.permission === "granted") new Notification(title, options);
      });
    onNotification?.(data);
  });
}
