import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  formatAdminPushHealth, isPetCareMessagingWorker, validateVapidPublicKey
} from "../src/admin/adminPushHealth.js";
import { nextUnreadOrderNotifications } from "../src/admin/adminLocalNotifications.js";

const file = (path) => readFileSync(new URL("../" + path, import.meta.url), "utf8");

test("Firebase public VAPID key must decode to a 65-byte uncompressed P-256 key", () => {
  const key = Buffer.from([4, ...Array(64).fill(7)]).toString("base64url");
  assert.equal(validateVapidPublicKey(key).valid, true);
  assert.equal(validateVapidPublicKey("  " + key + "\n").valid, true);
  assert.equal(validateVapidPublicKey(undefined).valid, false);
  assert.equal(validateVapidPublicKey("https://example.com").valid, false);
  assert.equal(validateVapidPublicKey(Buffer.from([2, ...Array(64).fill(7)]).toString("base64url")).valid, false);
  assert.equal(validateVapidPublicKey(Buffer.from([4, ...Array(63).fill(7)]).toString("base64url")).valid, false);
});

test("worker repair is restricted to this origin and this messaging worker", () => {
  const origin = "https://petcare-frontend-hamed745.vercel.app";
  assert.equal(isPetCareMessagingWorker(origin + "/firebase-messaging-sw.js?projectId=demo", origin), true);
  assert.equal(isPetCareMessagingWorker(origin + "/service-worker.js", origin), false);
  assert.equal(isPetCareMessagingWorker("https://different.example/firebase-messaging-sw.js", origin), false);
  assert.equal(isPetCareMessagingWorker(undefined, origin), false);
});

test("browser health summary doesn't reveal VAPID keys, token IDs or endpoints", () => {
  const health = {
    secure: true, permission: "granted", pushApi: true, vapidValid: true,
    worker: "activated", subscription: "none",
  };
  const summary = formatAdminPushHealth(health);
  assert.match(summary, /Permission: granted/);
  assert.match(summary, /Worker: active/);
  assert.match(summary, /Push subscription: none/);
  assert.doesNotMatch(summary, /https?:\/\//);
});

test("new-order fallback ignores old orders at initial load, already-seen orders and FCM-pushed orders", () => {
  const incoming = [
    { id: "order-3", unread: true },
    { id: "order-2", unread: true },
    { id: "order-1", unread: false },
  ];
  const first = nextUnreadOrderNotifications(null, incoming);
  assert.deepEqual(first.newOrders, []);
  assert.equal(first.seen.size, 3);
  const second = nextUnreadOrderNotifications(first.seen, [
    { id: "order-4", unread: true },
    ...incoming,
  ]);
  assert.deepEqual(second.newOrders.map((x) => x.id), ["order-4"]);
  const pushed = nextUnreadOrderNotifications(first.seen, [
    { id: "order-4", unread: true }, ...incoming,
  ], new Set(["order-4"]));
  assert.deepEqual(pushed.newOrders, []);
  assert.deepEqual(nextUnreadOrderNotifications(first.seen, [{ id: "old", unread: false }]).newOrders, []);
});

test("push recovery is explicitly user-initiated and local alerts are only for open dashboard", () => {
  const push = file("src/admin/adminPush.js");
  const settings = file("src/admin/AdminPushSettings.jsx");
  const app = file("src/admin/AdminApp.jsx");
  const local = file("src/admin/adminLocalNotifications.js");
  assert.match(push, /registerAdminPush\(\{ repair = false \} = \{\}\)/);
  assert.match(push, /if \(repair\) \{/);
  assert.match(push, /await subscription\.unsubscribe\(\)/);
  assert.match(push, /getToken\(messaging/);
  assert.match(settings, /onClick=\{repair\}/);
  assert.match(settings, /formatAdminPushHealth/);
  assert.match(app, /nextUnreadOrderNotifications\(/);
  assert.match(app, /document\.visibilityState === "hidden"/);
  assert.match(local, /Notification\.permission !== "granted"/);
  assert.match(local, /registration\.showNotification/);
});
