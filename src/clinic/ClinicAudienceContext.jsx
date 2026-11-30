import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { useApp } from "../store.jsx";
import { trainingCenterApi } from "../services/trainingCenterApi.js";

// Browser intent only selects a signup/workspace journey. It NEVER grants backend
// privileges: every center and clinic action remains scoped by Firebase Auth.
const CLINIC_PREFIX = "petcare-clinic-signup-intent-v1:";
const TRAINING_PREFIX = "petcare-training-signup-intent-v1:";
const WORKSPACE_PREFIX = "petcare-provider-workspace-v1:";
function safeGet(key) { try { return localStorage.getItem(key); } catch { return null; } }
function safeSet(key, value) { try { localStorage.setItem(key, value); } catch { /* storage disabled */ } }
export function hasClinicIntent(uid) { return Boolean(uid && safeGet(CLINIC_PREFIX + uid) === "clinic"); }
export function rememberClinicIntent(uid) { if (uid) { safeSet(CLINIC_PREFIX + uid, "clinic"); safeSet(WORKSPACE_PREFIX + uid, "clinic"); } }
export function hasTrainingIntent(uid) { return Boolean(uid && safeGet(TRAINING_PREFIX + uid) === "training"); }
export function rememberTrainingIntent(uid) { if (uid) { safeSet(TRAINING_PREFIX + uid, "training"); safeSet(WORKSPACE_PREFIX + uid, "training"); } }

function resolveWorkspace(uid, hasClinic, hasTraining) {
  const preferred = safeGet(WORKSPACE_PREFIX + uid);
  if (preferred === "training" && hasTraining) return "training";
  if (preferred === "clinic" && hasClinic) return "clinic";
  if (preferred === "owner") return "owner";
  return hasClinic ? "clinic" : hasTraining ? "training" : "owner";
}

const Context = createContext(null);
export function ClinicAudienceProvider({ children }) {
  const { user } = useApp();
  const uid = user?.uid || null;
  const requestId = useRef(0);
  const [state, setState] = useState({
    uid: null, checking: false, role: "owner", hasClinic: false, hasTrainingCenter: false,
    clinic: null, center: null, error: "",
  });

  const refresh = useCallback(async () => {
    const id = ++requestId.current;
    if (!uid) {
      setState({ uid: null, checking: false, role: "owner", hasClinic: false, hasTrainingCenter: false, clinic: null, center: null, error: "" });
      return;
    }
    const intentClinic = hasClinicIntent(uid);
    const intentTraining = hasTrainingIntent(uid);
    setState((current) => ({
      uid, checking: true,
      role: current.uid === uid ? current.role : resolveWorkspace(uid, intentClinic, intentTraining),
      hasClinic: current.uid === uid ? current.hasClinic : intentClinic,
      hasTrainingCenter: current.uid === uid ? current.hasTrainingCenter : intentTraining,
      clinic: current.uid === uid ? current.clinic : null,
      center: current.uid === uid ? current.center : null,
      error: "",
    }));
    try {
      const result = await trainingCenterApi.roles();
      if (requestId.current !== id) return;
      const clinic = result.clinic || null;
      const center = result.center || null;
      const hasClinic = Boolean(clinic || hasClinicIntent(uid));
      const hasTraining = Boolean(center || hasTrainingIntent(uid));
      if (clinic) safeSet(CLINIC_PREFIX + uid, "clinic");
      if (center) safeSet(TRAINING_PREFIX + uid, "training");
      setState({
        uid, checking: false, role: resolveWorkspace(uid, hasClinic, hasTraining),
        hasClinic, hasTrainingCenter: hasTraining, clinic, center, error: "",
      });
    } catch (error) {
      if (requestId.current !== id) return;
      // Preserve fail-closed account resolution. Do not guess a provider role
      // if the API is unreachable or responds with invalid auth.
      setState((current) => ({
        ...current, uid, checking: false,
        error: error.message || "Unable to verify account type.",
      }));
    }
  }, [uid]);

  useEffect(() => {
    refresh();
    return () => { requestId.current += 1; };
  }, [refresh]);

  const switchWorkspace = useCallback((nextRole) => {
    if (!uid || !["owner", "clinic", "training"].includes(nextRole)) return;
    if (nextRole === "clinic") rememberClinicIntent(uid);
    if (nextRole === "training") rememberTrainingIntent(uid);
    if (nextRole === "owner") safeSet(WORKSPACE_PREFIX + uid, "owner");
    setState((current) => ({
      ...current, uid, checking: false, role: nextRole, error: "",
      hasClinic: current.hasClinic || nextRole === "clinic",
      hasTrainingCenter: current.hasTrainingCenter || nextRole === "training",
    }));
  }, [uid]);

  const markClinic = useCallback((clinic = null) => {
    if (!uid) return;
    switchWorkspace("clinic");
    if (clinic) setState((current) => ({ ...current, clinic }));
  }, [uid, switchWorkspace]);
  const markTrainingCenter = useCallback((center = null) => {
    if (!uid) return;
    switchWorkspace("training");
    if (center) setState((current) => ({ ...current, center }));
  }, [uid, switchWorkspace]);

  const checking = Boolean(uid && (state.uid !== uid || state.checking));
  const value = useMemo(() => ({
    isClinic: Boolean(uid && state.uid === uid && state.role === "clinic"),
    isTrainingCenter: Boolean(uid && state.uid === uid && state.role === "training"),
    hasClinic: Boolean(uid && state.uid === uid && state.hasClinic),
    hasTrainingCenter: Boolean(uid && state.uid === uid && state.hasTrainingCenter),
    checking,
    error: uid && state.uid === uid ? state.error : "",
    clinic: uid && state.uid === uid ? state.clinic : null,
    center: uid && state.uid === uid ? state.center : null,
    refresh, markClinic, markTrainingCenter, switchWorkspace,
  }), [uid, state, checking, refresh, markClinic, markTrainingCenter, switchWorkspace]);

  return <Context.Provider value={value}>{children}</Context.Provider>;
}
export function useClinicAudience() {
  const value = useContext(Context);
  if (!value) throw new Error("ClinicAudienceProvider missing.");
  return value;
}
