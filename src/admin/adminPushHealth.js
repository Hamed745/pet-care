/**
 * Browser-local push diagnostics. Never expose registration tokens,
 * subscription endpoints, Firebase credentials or the VAPID key itself.
 */
export function validateVapidPublicKey(value) {
  if (typeof value !== "string" || !value.trim()) {
    return { valid: false, reason: "Firebase Web Push VAPID public key is missing." };
  }
  const key = value.trim();
  if (!/^[a-zA-Z0-9_-]{80,100}$/.test(key)) {
    return { valid: false, reason: "Firebase VAPID public key has an invalid base64url format." };
  }
  try {
    const base64 = key.replace(/-/g, "+").replace(/_/g, "/");
    const bytes = atob(base64 + "=".repeat((4 - base64.length % 4) % 4));
    if (bytes.length !== 65 || bytes.charCodeAt(0) !== 4) {
      return { valid: false, reason: "Firebase VAPID public key is not an uncompressed P-256 public key." };
    }
    return { valid: true, reason: "" };
  } catch {
    return { valid: false, reason: "Firebase VAPID public key cannot be decoded." };
  }
}

export const PUSH_WORKER_PATH = "/firebase-messaging-sw.js";

export function isPetCareMessagingWorker(scriptURL, origin) {
  if (!scriptURL || !origin) return false;
  try {
    const url = new URL(scriptURL, origin);
    return url.origin === origin && url.pathname === PUSH_WORKER_PATH;
  } catch { return false; }
}

export async function readAdminPushHealth(vapidKey) {
  const vapid = validateVapidPublicKey(vapidKey);
  const permission = typeof Notification !== "undefined" ? Notification.permission : "unsupported";
  const pushApi = typeof navigator !== "undefined" && "serviceWorker" in navigator &&
    "PushManager" in globalThis;
  const secure = typeof window !== "undefined" && window.isSecureContext === true;
  const result = {
    secure, permission, pushApi, vapidValid: vapid.valid,
    vapidIssue: vapid.reason, worker: "not-registered", subscription: "none",
  };
  if (!pushApi) return result;
  try {
    const worker = await navigator.serviceWorker.getRegistration("/");
    if (!worker) return result;
    const actual = worker.active || worker.waiting || worker.installing;
    result.worker = isPetCareMessagingWorker(actual?.scriptURL, window.location.origin)
      ? actual.state : "different-worker";
    result.subscription = (await worker.pushManager.getSubscription()) ? "present" : "none";
  } catch {
    result.worker = "unavailable";
    result.subscription = "unknown";
  }
  return result;
}

export function formatAdminPushHealth(health) {
  if (!health) return "";
  const label = health.worker === "activated" ? "active" : health.worker;
  return [
    `HTTPS: ${health.secure ? "yes" : "no"}`,
    `Permission: ${health.permission}`,
    `Push API: ${health.pushApi ? "available" : "unavailable"}`,
    `VAPID key format: ${health.vapidValid ? "valid" : "invalid"}`,
    `Worker: ${label}`,
    `Push subscription: ${health.subscription}`,
  ].join(" · ");
}
