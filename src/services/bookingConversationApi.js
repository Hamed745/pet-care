import { auth } from "../firebase.js";

const BASE = (import.meta.env.VITE_ADMIN_API_BASE_URL || "http://localhost:10000").replace(/\/+$/, "");
const VALID_KIND = new Set(["clinic", "training"]);

async function conversationRequest(kind, id, { method = "GET", text, readSequence } = {}) {
  if (!VALID_KIND.has(kind) || typeof id !== "string" || !/^[A-Za-z0-9_-]{1,128}$/.test(id)) {
    throw new Error("Invalid booking conversation.");
  }
  await auth.authStateReady();
  if (!auth.currentUser) throw new Error("Sign in to access booking messages.");
  const headers = { Authorization: `Bearer ${await auth.currentUser.getIdToken()}` };
  if (method === "POST") headers["Content-Type"] = "application/json";
  let response;
  try {
    response = await fetch(`${BASE}/api/booking-conversations/${kind}/${encodeURIComponent(id)}${readSequence !== undefined ? "/read" : ""}`, {
      method, headers, cache: "no-store",
      ...(method === "POST" ? { body: JSON.stringify(readSequence !== undefined ? { sequence: readSequence } : { text }) } : {}),
    });
  } catch {
    throw new Error("Unable to reach the booking conversation service.");
  }
  const result = await response.json().catch(() => ({}));
  if (!response.ok) {
    if (response.status === 404 && result.error === "Endpoint not found.") {
      throw new Error("Booking messaging is unavailable on this server version. Please try again after the API is updated.");
    }
    throw new Error(result.error || "Unable to load booking conversation.");
  }
  return result;
}

export const bookingConversationApi = {
  list: (kind, id) => conversationRequest(kind, id),
  send: (kind, id, text) => conversationRequest(kind, id, { method: "POST", text }),
  markRead: (kind, id, sequence) => conversationRequest(kind, id, { method: "POST", readSequence: sequence }),
};
