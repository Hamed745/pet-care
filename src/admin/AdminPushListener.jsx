import { useEffect } from "react";
import { listenForAdminPush } from "./adminPush.js";

export default function AdminPushListener() {
  useEffect(() => {
    let active = true;
    let unsubscribe = () => {};
    listenForAdminPush((payload) => {
      if (active) window.dispatchEvent(new CustomEvent("petcare:push-notification", { detail: payload }));
    }).then((stop) => {
      unsubscribe = stop;
    }).catch(() => {});
    return () => {
      active = false;
      unsubscribe();
    };
  }, []);
  return null;
}
