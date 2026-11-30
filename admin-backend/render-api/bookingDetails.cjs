"use strict";

const VACCINATION_STATUSES = new Set(["fully_vaccinated", "partially_vaccinated", "not_vaccinated", "unknown"]);
function safeText(value, limit) {
  return typeof value === "string" ? value.trim().replace(/[\x00-\x1f\x7f]/g, " ").slice(0, limit) : "";
}

// These fields describe this booking only. Never infer full vaccination from a vaccine history.
function validateBookingDetails(value = {}) {
  const out = {};
  if (Object.hasOwn(value, "petAge")) {
    const raw = value.petAge;
    if ((typeof raw !== "number" && typeof raw !== "string") || String(raw).trim() === "" ||
        !Number.isFinite(Number(raw)) || Number(raw) < 0 || Number(raw) > 120) {
      throw new Error("Enter a valid pet age in years.");
    }
    out.petAge = Number(raw);
  }
  if (Object.hasOwn(value, "petBreed")) {
    if (typeof value.petBreed !== "string" || !value.petBreed.trim() || value.petBreed.trim().length > 100 ||
        /[\x00-\x1f\x7f]/.test(value.petBreed)) throw new Error("Enter a valid breed.");
    out.petBreed = value.petBreed.trim();
  }
  if (Object.hasOwn(value, "vaccinationStatus")) {
    if (!VACCINATION_STATUSES.has(value.vaccinationStatus)) throw new Error("Choose a vaccination status.");
    out.vaccinationStatus = value.vaccinationStatus;
  }
  return out;
}

function petBookingSnapshot(pet, details) {
  const age = pet?.age;
  const storedAge = (typeof age === "number" || (typeof age === "string" && age.trim() !== "")) &&
    Number.isFinite(Number(age)) && Number(age) >= 0 && Number(age) <= 120 ? Number(age) : null;
  return {
    petSpecies: safeText(pet?.type || pet?.species, 40),
    petBreed: details.petBreed ?? safeText(pet?.breed, 100),
    petAge: details.petAge ?? storedAge,
    vaccinationStatus: details.vaccinationStatus ?? "unknown",
  };
}

// Always resolve the name from the authenticated booking owner's profile/token,
// never a caller-supplied owner UID/name. No email or medical records are copied.
async function bookingOwnerName(db, uid, fallback = "") {
  if (!uid) return "";
  const profile = await db.collection("adminUserProfiles").doc(uid).get();
  return safeText(profile.data()?.name, 120) || safeText(fallback, 120);
}

// Legacy records predate the snapshot. Resolve only missing names, after the
// caller has scoped the list to their own clinic/center. Other missing fields
// remain unknown. Cache lookups per request; never write historical guesses.
async function withLegacyOwnerNames(db, records) {
  const cache = new Map();
  return Promise.all(records.map(async record => {
    if (record.ownerName || !record.ownerUid) return record;
    if (!cache.has(record.ownerUid)) cache.set(record.ownerUid, bookingOwnerName(db, record.ownerUid));
    return { ...record, ownerName: await cache.get(record.ownerUid) };
  }));
}
module.exports = { validateBookingDetails, petBookingSnapshot, bookingOwnerName, withLegacyOwnerNames };
