/**
 * When Chrome's remote Push service refuses registration, OS notifications
 * can still be raised for new orders while the admin dashboard is OPEN.
 * This cannot deliver notifications after every admin tab is closed.
 */
export function nextUnreadOrderNotifications(previousIds, incoming, alreadyPushed = new Set()) {
  const items = Array.isArray(incoming) ? incoming : [];
  if (!(previousIds instanceof Set)) {
    return { seen: new Set(items.map((item) => String(item.id))), newOrders: [] };
  }
  const seen = new Set(items.map((item) => String(item.id)));
  const newOrders = items.filter((item) => (
    item?.id != null && item.unread === true &&
    !previousIds.has(String(item.id)) && !alreadyPushed.has(String(item.id))
  )).slice(0, 3);
  return { seen, newOrders };
}

async function showLocalNotification(title, body, tag) {
  if (typeof Notification === "undefined" || Notification.permission !== "granted") return false;
  const options = {
    body, icon: "/favicon.ico", tag,
    data: { url: "/admin?section=notifications" },
  };
  try {
    // Local notifications don't require a remote PushManager subscription.
    const registration = await navigator.serviceWorker?.getRegistration?.("/");
    if (registration?.active && typeof registration.showNotification === "function") {
      await registration.showNotification(title, options);
      return true;
    }
  } catch { /* fall back to the desktop Notification API */ }
  try {
    const notification = new Notification(title, options);
    notification.onclick = () => {
      window.focus();
      window.location.assign("/admin?section=notifications");
    };
    return true;
  } catch { return false; }
}

export async function showAdminLocalOrderNotification(orderNotice) {
  if (!orderNotice?.id) return false;
  const id = String(orderNotice.id);
  return showLocalNotification("New PetCare order", `Order #${id} needs attention.`, `petcare-new-order-${id}`);
}

export function showAdminLocalTestNotification() {
  return showLocalNotification("PetCare notification test", "Local desktop alerts work while this admin dashboard is open.", "petcare-local-test");
}
