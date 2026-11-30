import { auth } from "../firebase.js";

const BASE = (import.meta.env.VITE_ADMIN_API_BASE_URL || "http://localhost:10000").replace(/\/+$/, "");

async function request(path, { method = "GET", body, protectedRoute = false } = {}) {
  const headers = {};
  if (protectedRoute) {
    await auth.authStateReady();
    if (!auth.currentUser) throw new Error("Please sign in to continue.");
    headers.Authorization = `Bearer ${await auth.currentUser.getIdToken()}`;
  }
  if (body !== undefined) headers["Content-Type"] = "application/json";
  let response;
  try {
    response = await fetch(`${BASE}${path}`, {
      method, headers, cache: protectedRoute ? "no-store" : "default",
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
  } catch {
    throw new Error("Unable to reach the training service. Check your connection.");
  }
  let data;
  try { data = await response.json(); }
  catch { throw new Error("The training service returned an invalid response."); }
  if (!response.ok) throw new Error(data.error || `Training service error (${response.status}).`);
  return data;
}

export const trainingCenterApi = {
  roles: () => request("/api/me/provider-roles", { protectedRoute: true }),
  verificationConfig: () => request("/api/training-centers/verification-config"),
  list: () => request("/api/training-centers"),
  details: (id) => request(`/api/training-centers/${encodeURIComponent(id)}`),
  myVisits: () => request("/api/training/visits/mine", { protectedRoute: true }),
  requestVisit: (id, payload) => request(`/api/training-centers/${encodeURIComponent(id)}/visits`, { method: "POST", body: payload, protectedRoute: true }),
  cancelVisit: (id) => request(`/api/training/visits/${encodeURIComponent(id)}/cancel`, { method: "POST", protectedRoute: true }),
  myCenter: () => request("/api/training-centers/mine", { protectedRoute: true }),
  saveDraft: (center) => request("/api/training-centers/mine/draft", { method: "PUT", body: { center }, protectedRoute: true }),
  acceptDocumentConsent: (version) => request("/api/training-centers/mine/document-consent", { method: "POST", body: { accepted: true, version }, protectedRoute: true }),
  ownDocuments: () => request("/api/training-centers/mine/documents", { protectedRoute: true }),
  async uploadDocument(kind, file) {
    await auth.authStateReady();
    if (!auth.currentUser) throw new Error("Please sign in to continue.");
    const form = new FormData();
    form.append("document", file);
    let response;
    try {
      response = await fetch(`${BASE}/api/training-centers/mine/documents/${encodeURIComponent(kind)}`, {
        method: "POST", headers: { Authorization: `Bearer ${await auth.currentUser.getIdToken()}` }, body: form,
      });
    } catch { throw new Error("Unable to reach the private training document service."); }
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data.error || "Private document upload failed.");
    return data;
  },
  apply: (center) => request("/api/training-centers/mine", { method: "POST", body: { center }, protectedRoute: true }),
  updateCenter: (center) => request("/api/training-centers/mine", { method: "PUT", body: { center }, protectedRoute: true }),
  centerVisits: () => request("/api/training-centers/mine/visits", { protectedRoute: true }),
  decideVisit: (id, status, note = "") => request(`/api/training-centers/mine/visits/${encodeURIComponent(id)}/decision`, { method: "POST", body: { status, note }, protectedRoute: true }),
  adminCenters: () => request("/api/admin/training-centers", { protectedRoute: true }),
  adminDocuments: (id) => request(`/api/admin/training-centers/${encodeURIComponent(id)}/documents`, { protectedRoute: true }),
  async adminDownloadDocument(id, kind) {
    await auth.authStateReady();
    if (!auth.currentUser) throw new Error("Please sign in first.");
    const response = await fetch(`${BASE}/api/admin/training-centers/${encodeURIComponent(id)}/documents/${encodeURIComponent(kind)}`, {
      headers: { Authorization: `Bearer ${await auth.currentUser.getIdToken()}` }, cache: "no-store",
    });
    if (!response.ok) throw new Error((await response.json().catch(() => ({}))).error || "Unable to retrieve verification document.");
    return response.blob();
  },
  reviewCenter: (id, status, reason = "") => request(`/api/admin/training-centers/${encodeURIComponent(id)}/decision`, { method: "POST", body: { status, reason }, protectedRoute: true }),
};
