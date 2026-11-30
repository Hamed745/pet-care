import { useCallback, useEffect, useState } from "react";
import { AlertCircle, BellRing, BellOff, CheckCircle2, LoaderCircle, Volume2 } from "lucide-react";
import { adminApi } from "./adminApi.js";
import { getAdminPushHealth, isAdminPushSupported, registerAdminPush, repairAdminPush, sendAdminPushTest, unregisterAdminPush } from "./adminPush.js";
import { formatAdminPushHealth } from "./adminPushHealth.js";
import { showAdminLocalTestNotification } from "./adminLocalNotifications.js";

export default function AdminPushSettings() {
  const [supported, setSupported] = useState(null);
  const [permission, setPermission] = useState(() => "Notification" in window ? Notification.permission : "unsupported");
  const [enabled, setEnabled] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [messageIsError, setMessageIsError] = useState(false);
  const [health, setHealth] = useState(null);
  const [localTestResult, setLocalTestResult] = useState("");
  const refreshHealth = useCallback(() => getAdminPushHealth().then(setHealth).catch(() => {}), []);

  useEffect(() => {
    const handlePush = () => setMessage("A new PetCare notification has arrived.");
    window.addEventListener("petcare:push-notification", handlePush);
    return () => window.removeEventListener("petcare:push-notification", handlePush);
  }, []);

  const enable = useCallback(async () => {
    setBusy(true);
    setMessage("");
    setMessageIsError(false);
    try {
      await registerAdminPush();
      localStorage.setItem("petcare-admin-push-disabled", "false");
      setEnabled(true);
      setPermission(Notification.permission);
      setMessage("Push notifications are enabled on this device.");
      await refreshHealth();
    } catch (error) {
      setEnabled(false);
      setPermission(Notification.permission);
      setMessageIsError(true);
      setMessage(error?.message || "Could not enable push notifications.");
      await refreshHealth();
    } finally {
      setBusy(false);
    }
  }, [refreshHealth]);

  const repair = useCallback(async () => {
    setBusy(true);
    setMessage("");
    setMessageIsError(false);
    try {
      await repairAdminPush();
      localStorage.setItem("petcare-admin-push-disabled", "false");
      setEnabled(true);
      setPermission(Notification.permission);
      setMessage("Browser push subscription repaired and registered.");
    } catch (error) {
      setEnabled(false);
      setMessageIsError(true);
      setMessage(error?.message || "Push service is still unavailable. Try another Chrome profile or network.");
    } finally {
      await refreshHealth();
      setBusy(false);
    }
  }, [refreshHealth]);

  const testLocal = useCallback(async () => {
    const success = await showAdminLocalTestNotification();
    setLocalTestResult(success
      ? "Local desktop notification displayed. This works while the admin dashboard is open, even without browser push."
      : "Local desktop notification was blocked by the browser or operating system.");
  }, []);

  const disable = useCallback(async () => {
    setBusy(true);
    setMessage("");
    setMessageIsError(false);
    try {
      await unregisterAdminPush();
      localStorage.setItem("petcare-admin-push-disabled", "true");
      setEnabled(false);
      setMessage("Push notifications were disabled on this device.");
    } catch (error) {
      setMessageIsError(true);
      setMessage(error?.message || "Could not disable push notifications.");
    } finally {
      setBusy(false);
    }
  }, []);

  const test = useCallback(async () => {
    setBusy(true);
    setMessage("");
    setMessageIsError(false);
    try {
      await sendAdminPushTest();
      setMessage("Test notification sent. Check your browser or system notifications.");
    } catch (error) {
      setMessageIsError(true);
      setMessage(error?.message || "Test notification could not be sent.");
    } finally {
      setBusy(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    refreshHealth();
    isAdminPushSupported().then((value) => {
      if (!active) return;
      setSupported(value);
      if (value && Notification.permission === "granted" && localStorage.getItem("petcare-admin-push-disabled") !== "true") {
        registerAdminPush().then(() => {
          localStorage.setItem("petcare-admin-push-disabled", "false");
          if (active) setEnabled(true);
        }).catch((error) => {
          if (active) {setMessageIsError(true);setMessage(error?.message || "Browser push registration failed.");refreshHealth();}
        });
      }
    });
    return () => {
      active = false;
    };
  }, [refreshHealth]);

  return (
    <section className="pa-card mb-5" aria-labelledby="pa-push-title">
      <div className="pa-card-heading">
        <h2 id="pa-push-title"><BellRing size={19}/> Browser push notifications</h2>
        <span className={enabled ? "pa-pill pa-active" : "pa-pill pa-pending"}>{enabled ? "Enabled" : "Not enabled"}</span>
      </div>
      <p className="pa-card-caption">Receive new-order alerts even when the PetCare admin dashboard is not open. Your browser and operating system control the notification sound.</p>
      {supported === false && <div className="pa-info-banner">Push is unavailable. Check browser support, HTTPS, and the Firebase VAPID key configuration.</div>}
      {permission === "denied" && <div className="pa-info-banner">Notifications are blocked in browser settings. Allow notifications for this site, then reload this page.</div>}
      <div className="mt-4 flex flex-wrap items-center gap-2">
        {!enabled ? (
          <button type="button" className="pa-primary-button" disabled={busy || supported === false} onClick={enable}>
            {busy ? <LoaderCircle size={16} className="animate-spin"/> : <BellRing size={16}/>} {messageIsError ? "Retry notifications" : "Enable notifications"}
          </button>
        ) : (
          <>
            <button type="button" className="pa-outline-button" disabled={busy} onClick={test}>
              {busy ? <LoaderCircle size={16} className="animate-spin"/> : <Volume2 size={16}/>} Test notification
            </button>
            <button type="button" className="pa-outline-button" disabled={busy} onClick={disable}>
              <BellOff size={16}/> Disable on this device
            </button>
          </>
        )}
      </div>
      {permission === "granted" && !enabled && <div className="mt-3">
        <button type="button" className="pa-outline-button" onClick={testLocal} disabled={busy}>
          <BellRing size={16}/> Test local desktop alert
        </button>
        {localTestResult && <p role="status" className="mt-2 text-xs leading-5 text-ink-600">{localTestResult}</p>}
      </div>}
      {message && <p className={`mt-3 rounded-lg p-3 text-sm ${messageIsError ? "bg-amber-50 text-amber-900" : "bg-green-50 text-green-800"}`}
        role={messageIsError ? "alert" : "status"}>
        {messageIsError ? <AlertCircle size={15} className="mr-1 inline"/> : <CheckCircle2 size={15} className="mr-1 inline"/>}
        {message}
      </p>}
      {messageIsError && <div className="mt-3 space-y-3">
        <p className="text-xs leading-5 text-ink-600">Permission can be granted while Chrome's remote push service is unavailable. Try repairing an old browser subscription; if it still fails, test in a clean Chrome/Edge profile or a different network. This cannot be fixed by changing PetCare backend permissions.</p>
        <button type="button" className="pa-outline-button" disabled={busy} onClick={repair}>
          {busy ? <LoaderCircle size={16} className="animate-spin"/> : <BellRing size={16}/>}
          Repair browser subscription
        </button>
        <p role="status" className="rounded-lg bg-stone-50 p-3 text-xs leading-6 text-ink-600">
          Browser diagnostics: {formatAdminPushHealth(health) || "Checking…"}
        </p>
      </div>}
      {permission === "granted" && !enabled && <p className="mt-2 text-xs leading-5 text-ink-600">
        While the admin dashboard stays open, PetCare will also show local desktop notifications for new orders found by polling. Background notifications when all admin tabs are closed still require working browser push service.
      </p>}
      <p className="mt-2 text-xs text-ink-500">Permission: {permission}. Enable this separately on each browser or device.</p>
    </section>
  );
}
