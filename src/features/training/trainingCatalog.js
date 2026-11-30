// Owner-facing dog training data contract.
// Until the trainer workspace and approval API ship, no real trainer is published.
// Sample listings are visible only with an explicit ?preview=1 URL flag.
export const TRAINING_MODES = Object.freeze(["home", "on-site"]);
export const TRAINING_PREVIEW_FLAG = "preview";

export const SAMPLE_TRAINERS = Object.freeze([
  {
    id: "sample-independent",
    kind: "individual",
    name: { en: "Alex — sample trainer", ru: "Алекс — демо-тренер" },
    city: { en: "Moscow", ru: "Москва" },
    description: {
      en: "One-to-one puppy foundations, calm walks, and everyday obedience.",
      ru: "Индивидуальные занятия для щенков, спокойные прогулки и бытовое послушание.",
    },
    location: { en: "Sample training area in Moscow", ru: "Учебная площадка в Москве (демо)" },
    modes: ["home", "on-site"],
    specialties: ["puppy", "obedience", "leash"],
    trainers: [{ id: "sample-alex", name: { en: "Alex", ru: "Алекс" } }],
    plans: [{ id: "single", sessions: 1, durationMinutes: 60, price: 2800 },
      { id: "four", sessions: 4, durationMinutes: 60, price: 10400 }],
  },
  {
    id: "sample-center",
    kind: "center",
    name: { en: "Good Paws — sample center", ru: "Добрые лапы — демо-центр" },
    city: { en: "Moscow", ru: "Москва" },
    description: {
      en: "Personal training with a choice of coaches, in our space or at home.",
      ru: "Индивидуальные занятия с выбором инструктора на площадке или дома.",
    },
    location: { en: "Sample training center in Moscow", ru: "Учебный центр в Москве (демо)" },
    modes: ["home", "on-site"],
    specialties: ["puppy", "obedience", "behavior"],
    trainers: [
      { id: "sample-irina", name: { en: "Irina", ru: "Ирина" } },
      { id: "sample-maxim", name: { en: "Maxim", ru: "Максим" } },
    ],
    plans: [{ id: "single", sessions: 1, durationMinutes: 60, price: 3200 },
      { id: "four", sessions: 4, durationMinutes: 60, price: 12000 },
      { id: "eight", sessions: 8, durationMinutes: 60, price: 22400 }],
  },
]);

export function localized(value, language = "en") {
  if (!value) return "";
  return typeof value === "string" ? value : (value[language] || value.en || "");
}

export function isDog(pet) {
  return String(pet?.type || "").toLowerCase() === "dog";
}

export function publishedTrainingProviders() {
  // Intentionally empty; later replace with an approved-provider read API.
  // Never expose the sample list as verified businesses in production.
  return [];
}

export function availableTrainingProviders(preview = false) {
  return preview ? SAMPLE_TRAINERS : publishedTrainingProviders();
}

export function filterTrainingProviders(providers, { query = "", mode = "", kind = "" } = {}) {
  const needle = query.trim().toLocaleLowerCase();
  return providers.filter((provider) => {
    const searchable = [
      localized(provider.name, "en"), localized(provider.name, "ru"),
      localized(provider.city, "en"), localized(provider.city, "ru"),
      localized(provider.description, "en"), localized(provider.description, "ru"),
      ...(provider.specialties || []),
    ].join(" ").toLocaleLowerCase();
    return (!needle || searchable.includes(needle))
      && (!mode || (TRAINING_MODES.includes(mode) && provider.modes.includes(mode)))
      && (!kind || provider.kind === kind);
  });
}

export function isValidTrainingRequest({ provider, mode, planId, trainerId, pet, date, time, address }) {
  if (!provider || !TRAINING_MODES.includes(mode) || !provider.modes.includes(mode)) return false;
  if (!provider.plans.some((plan) => plan.id === planId)) return false;
  if (trainerId && !provider.trainers.some((trainer) => trainer.id === trainerId)) return false;
  if (!isDog(pet)) return false;
  if (mode === "home" && !String(address || "").trim()) return false;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(date || "")) || !/^\d{2}:\d{2}$/.test(String(time || ""))) return false;
  const chosenDate = new Date(`${date}T${time}:00`);
  return Number.isFinite(chosenDate.getTime()) && chosenDate.getTime() > Date.now();
}

export function createTrainingPreviewRequest({ provider, mode, planId, trainerId, pet, date, time, address, notes }) {
  if (!isValidTrainingRequest({ provider, mode, planId, trainerId, pet, date, time, address })) {
    throw new Error("Invalid training preview request.");
  }
  const plan = provider.plans.find((entry) => entry.id === planId);
  return {
    id: `training-preview-${globalThis.crypto?.randomUUID?.() || Date.now()}`,
    preview: true,
    status: "Preview only",
    providerId: provider.id,
    providerName: provider.name,
    trainerId: trainerId || null,
    mode,
    planId,
    sessions: plan.sessions,
    price: plan.price,
    petId: String(pet.id),
    petName: pet.name,
    date,
    time,
    address: mode === "home" ? String(address || "").trim().slice(0, 240) : null,
    notes: String(notes || "").trim().slice(0, 500),
    createdAt: new Date().toISOString(),
  };
}

export function trainingPreviewStorageKey(uid) {
  return `petcare:dog-training:preview:${uid}`;
}

export function readTrainingPreviewRequests(storage, uid) {
  if (!storage || !uid) return [];
  try {
    const parsed = JSON.parse(storage.getItem(trainingPreviewStorageKey(uid)) || "[]");
    return Array.isArray(parsed) ? parsed.filter((item) => item?.preview === true).slice(0, 25) : [];
  } catch {
    return [];
  }
}

export function saveTrainingPreviewRequest(storage, uid, request) {
  if (!storage || !uid || request?.preview !== true) return false;
  try {
    const existing = readTrainingPreviewRequests(storage, uid);
    storage.setItem(trainingPreviewStorageKey(uid), JSON.stringify([request, ...existing].slice(0, 25)));
    return true;
  } catch {
    return false;
  }
}

export function cancelTrainingPreviewRequest(storage, uid, requestId) {
  if (!storage || !uid) return false;
  const requests = readTrainingPreviewRequests(storage, uid);
  if (!requests.some((request) => request.id === requestId)) return false;
  try {
    storage.setItem(trainingPreviewStorageKey(uid), JSON.stringify(
      requests.map((request) => request.id === requestId ? { ...request, status: "Cancelled preview" } : request),
    ));
    return true;
  } catch {
    return false;
  }
}
